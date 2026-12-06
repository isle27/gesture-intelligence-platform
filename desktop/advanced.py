"""Experimental observations and web-profile-compatible feature extraction."""
from collections import deque
from dataclasses import dataclass
from math import acos, hypot, isfinite, sqrt


@dataclass(frozen=True)
class Gesture:
    id: str
    label: str
    method: str
    hands: int
    activation: str
    release: str
    validation: str


PRETRAINED = {label: Gesture(label, label.replace("_", " "), "MediaPipe", 1, "0.72 score and 170 ms hold",
                     "120 ms unmapped visible pose", "Model vocabulary; physical acceptance pending")
              for label in ("Open_Palm", "Closed_Fist", "Pointing_Up", "Thumb_Up", "Thumb_Down", "Victory", "ILoveYou")}
EXPERIMENTAL = (
    Gesture("finger_count", "Finger extension count", "Geometry", 1, "PIP/IP flexion and radial tip distance",
            "Indeterminate joint geometry", "Diagnostic only"),
    Gesture("swipe", "Directional swipe", "Motion", 1, "Open palm, palm-scale speed and straightness",
            "Tracking loss or end of rolling window", "Diagnostic only"),
    Gesture("spread", "Two-hand spread/contraction", "Motion", 2, "Open palms, stable scale and changing separation",
            "Occlusion or end of rolling window", "Diagnostic only"),
)


def angle(a, b, d, aspect):
    u = ((a.x - b.x) * aspect, a.y - b.y, (a.z - b.z) * aspect)
    v = ((d.x - b.x) * aspect, d.y - b.y, (d.z - b.z) * aspect)
    den = hypot(*u) * hypot(*v)
    return acos(max(-1., min(1., sum(x*y for x, y in zip(u, v)) / den))) if den > 1e-6 else 0.


def extension(points, aspect):
    return tuple(angle(points[a], points[b], points[d], aspect) > 2.6
                 for a, b, d in ((2, 3, 4), (5, 6, 8), (9, 10, 12), (13, 14, 16), (17, 18, 20)))


def feature(points, aspect, side):
    wrist, palm = points[0], points[9]
    dx, dy = (palm.x - wrist.x) * aspect, palm.y - wrist.y
    scale = hypot(dx, dy)
    if scale < .015 or not isfinite(scale):
        return None
    out = []
    for point in points:
        x, y = (point.x - wrist.x) * aspect, point.y - wrist.y
        out.extend([(x * dy - y * dx) / scale**2 * (-1 if side == "Left" else 1),
                    (x * dx + y * dy) / scale**2, (point.z - wrist.z) * aspect / scale])
    return out if all(isfinite(x) for x in out) else None


def predict(rows, target, neighbors):
    distances = sorted((sqrt(sum((a-b)**2 for a, b in zip(row["feature"], target)) / 63), row["label"]) for row in rows)
    if len(distances) < neighbors or distances[0][0] > .3:
        return "None"
    distance, label = distances[0]
    count = sum(candidate == label for _, candidate in distances[:neighbors])
    other = next((d for d, candidate in distances if candidate != label), None)
    if count <= neighbors / 2 or other is not None and distance > .82 * other:
        return "None"
    return label


def profile_data(data):
    if not isinstance(data, dict) or data.get("version") != 1 or data.get("method") not in (1, 3):
        raise ValueError("Unsupported gesture profile format.")
    rows, holdout = data.get("examples"), data.get("holdout")
    if not isinstance(rows, list) or not 2 <= len(rows) <= 2000 or not isinstance(holdout, str) or not holdout:
        raise ValueError("A profile needs samples and a holdout session.")
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("label"), str) or not 1 <= len(row["label"]) <= 32 or not isinstance(row.get("session"), str):
            raise ValueError("Invalid gesture label or session.")
        vector = row.get("feature")
        if not isinstance(vector, list) or len(vector) != 63 or not all(isinstance(v, (float, int)) and isfinite(v) and abs(v) < 100 for v in vector):
            raise ValueError("Invalid landmark feature vector.")
    train = [row for row in rows if row["session"] != holdout]
    test = [row for row in rows if row["session"] == holdout]
    if len(train) < data["method"] or not test:
        raise ValueError("Separate training and evaluation samples are required.")
    return train, test, data["method"]


class Motion:
    def __init__(self):
        self.samples = deque(maxlen=40)

    def observe(self, frame, label):
        hands = frame.result.hand_landmarks
        if len(hands) not in (1, 2):
            self.samples.clear()
            return None
        centers = [(h[9].x * frame.aspect, h[9].y) for h in hands]
        scales = [hypot((h[9].x - h[0].x) * frame.aspect, h[9].y - h[0].y) for h in hands]
        scale = sum(scales) / len(scales)
        if scale <= .02:
            self.samples.clear()
            return None
        labels = [row[0].category_name for row in frame.result.gestures if row]
        if (len(hands) == 1 and label != "Open_Palm") or (len(hands) == 2 and labels != ["Open_Palm", "Open_Palm"]):
            self.samples.clear()
            return None
        value = centers[0] if len(hands) == 1 else (hypot(centers[0][0] - centers[1][0], centers[0][1] - centers[1][1]), 0.)
        if self.samples and (len(hands) != self.samples[-1][3] or frame.time - self.samples[-1][0] > .14):
            self.samples.clear()
        self.samples.append((frame.time, value, scale, len(hands)))
        while self.samples and frame.time - self.samples[0][0] > .45:
            self.samples.popleft()
        if len(self.samples) < 4:
            return None
        start, initial, initial_scale, _ = self.samples[0]
        duration = frame.time - start
        if duration < .12 or any(abs(sample[2] / initial_scale - 1) > .25 for sample in self.samples):
            return None
        x, y = value[0] - initial[0], value[1] - initial[1]
        travel = hypot(x, y)
        sequence = list(self.samples)
        path = sum(hypot(a[1][0] - b[1][0], a[1][1] - b[1][1]) for a, b in zip(sequence, sequence[1:]))
        if travel < 1.2 * scale or travel / duration < 3.5 * scale or travel < .8 * path:
            return None
        if len(hands) == 2:
            return "Spread" if x > 0 else "Contraction"
        if abs(x) >= 2 * abs(y):
            return "Swipe left" if x > 0 else "Swipe right"
        if abs(y) >= 2 * abs(x):
            return "Swipe down" if y > 0 else "Swipe up"
        return "Diagonal swipe"
