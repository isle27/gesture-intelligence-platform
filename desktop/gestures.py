"""Deterministic, platform-independent gesture properties."""
from dataclasses import dataclass
from math import exp, hypot


def pinch_ratio(points, aspect: float, finger: int = 8) -> float:
    def distance(a, b):
        return hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y)
    scale = (distance(0, 9) + distance(5, 17)) / 2
    return distance(4, finger) / scale if scale > 1e-6 else float("inf")


@dataclass
class Pinch:
    closed: bool = False
    ready: bool = False
    candidate: float | None = None

    def update(self, ratio: float, time: float) -> bool:
        if ratio > .37:
            self.closed, self.ready, self.candidate = False, True, None
        elif not self.closed and self.ready:
            if ratio >= .26:
                self.candidate = None
            elif self.candidate is None:
                self.candidate = time
            elif time - self.candidate >= .085:
                self.closed, self.ready, self.candidate = True, False, None
        return self.closed


class Discrete:
    def __init__(self):
        self.reset()
        self.last = float("-inf")

    def reset(self):
        self.neutral_since = self.candidate_since = None
        self.candidate = None
        self.ready = False
        self.reason = "Show a neutral hand before the next command."

    def pulse(self, label, mappings, time, cooldown=.45):
        if not self.ready or label not in mappings or time-self.last < cooldown:
            return None
        self.last = time
        self.ready = False
        self.neutral_since = None
        return mappings[label]

    def update(self, raw, score, mappings, time, hold=.17, cooldown=.45, threshold=.72):
        if raw not in mappings:
            self.candidate_since = self.candidate = None
            if self.neutral_since is None:
                self.neutral_since = time
            self.ready |= time - self.neutral_since >= .12
            self.reason = "Ready for a mapped gesture." if self.ready else "Hold a neutral hand briefly."
            return None
        self.neutral_since = None
        if score < threshold:
            self.candidate = self.candidate_since = None
            self.reason = f"Confidence {score:.0%} is below {threshold:.0%}."
            return None
        if self.candidate != raw:
            self.candidate = raw
            self.candidate_since = time
        if not self.ready:
            self.reason = "Show a neutral hand first. A held gesture cannot repeat."
            return None
        remaining = max(hold - (time - self.candidate_since), cooldown - (time - self.last))
        if remaining > 0:
            gate = "Hold gesture" if time - self.candidate_since < hold else "Cooldown"
            self.reason = f"{gate}: {remaining:.2f} s remaining."
            return None
        self.last = time
        self.ready = False
        self.reason = "Confirmed: " + mappings[raw]
        return mappings[raw]


def pointer(previous, current, elapsed):
    alpha = 1 - exp(-max(0, elapsed) / .045)
    return tuple(a + alpha * (b - a) for a, b in zip(previous, current))
