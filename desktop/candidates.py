"""Advanced gesture candidates. Diagnostics never authorize Windows actions."""
from collections import deque
from dataclasses import dataclass
from math import atan2, hypot, pi

from advanced import extension
from gestures import Pinch, pinch_ratio


@dataclass(frozen=True)
class Candidate:
    id: str
    label: str
    method: str
    activation: str
    validation: str = "Experimental / mapping locked"
    pinch: int | None = None
    shape: tuple | None = None


# Canned fist, palm, pointing, victory, thumbs and ILY take precedence.
SHAPES = {
    (0,0,0,0,1): "Little finger only",
    (0,0,0,1,0): "Ring finger only",
    (0,0,1,0,0): "Middle finger only",
    (0,1,0,0,1): "Rock horns",
    (1,0,0,0,1): "Shaka",
    (0,1,1,1,0): "Three central fingers",
    (0,1,1,1,1): "Four fingers",
    (1,1,0,0,0): "Thumb and index",
    (1,1,1,0,0): "Thumb and two fingers",
}
FINGERS = dict(zip((8,12,16,20), ("Index pinch","Middle pinch","Ring pinch","Little pinch")))
DIRECTIONS = ("Right","Down-right","Down","Down-left","Left","Up-left","Up","Up-right")
MOTION = tuple(f"Swipe {name.lower()}" for name in DIRECTIONS) + (
    "Clockwise circle","Counterclockwise circle","Two-hand spread","Two-hand contraction",
    "Two-hand pan left","Two-hand pan right","Two-hand pan up","Two-hand pan down",
)
SEQUENCES = ("Double index pinch","Palm then fist","Fist then palm")
CATALOG = (
    *(Candidate(name,name,"Joint geometry","Hold extended fingers steady",shape=shape) for shape,name in SHAPES.items()),
    *(Candidate(name,name,"Palm-normalized pinch","Close thumb and finger after release",pinch=i) for i,name in enumerate(FINGERS.values(),1)),
    *(Candidate(name,name,"Trajectory","Move deliberately across several frames") for name in MOTION),
    *(Candidate(name,name,"Timed sequence","Complete both phases with a release between") for name in SEQUENCES),
)


def trajectory(samples, scale):
    if len(samples) < 5 or samples[-1][0]-samples[0][0] < .18 or scale <= .02:
        return None
    points = [(x,y) for _,x,y in samples]
    dx,dy = points[-1][0]-points[0][0],points[-1][1]-points[0][1]
    path = sum(hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(points,points[1:]))
    distance = hypot(dx,dy)
    if distance > 1.15*scale and distance >= .84*path:
        bearing = round(atan2(dy,dx)/(pi/4)) % 8
        return "Swipe " + DIRECTIONS[bearing].lower()
    if len(points) < 10 or path < 2.3*scale or distance > .24*path:
        return None
    cx,cy = (sum(p[i] for p in points)/len(points) for i in (0,1))
    angles = [atan2(y-cy,x-cx) for x,y in points]
    deltas = [atan2(__import__("math").sin(b-a),__import__("math").cos(b-a)) for a,b in zip(angles,angles[1:])]
    turn = sum(deltas)
    if abs(turn) >= 1.6*pi and abs(turn) >= .82*sum(map(abs,deltas)):
        return "Clockwise circle" if turn > 0 else "Counterclockwise circle"
    return None


class Observe:
    def __init__(self):
        self.reset()

    def reset(self):
        self.points = deque(maxlen=70)
        self.last_time = None
        self.pinches = {tip: Pinch() for tip in FINGERS}
        self.index_at = None
        self.pose = None
        self.pose_at = None
        self.prior = None
        self.count = None

    def update(self, result, time, aspect, raw):
        hands = result.hand_landmarks
        if not hands or len(hands)>2:
            self.reset()
            return ()
        if (self.last_time is not None and time-self.last_time > .24) or self.count != len(hands):
            self.reset()
        self.count = len(hands)
        self.last_time = time
        centers = [(1-p[9].x,p[9].y) for p in hands]
        scale = sum(hypot((p[9].x-p[0].x)*aspect,p[9].y-p[0].y) for p in hands)/len(hands)
        if len(hands)==2:
            labels = [item[0].category_name for item in result.gestures if item]
            if labels != ["Open_Palm","Open_Palm"]:
                self.points.clear()
                return ()
            x,y = (sum(p[i] for p in centers)/2 for i in (0,1))
            separation = hypot((centers[0][0]-centers[1][0])*aspect,centers[0][1]-centers[1][1])
            self.points.append((time,x*aspect,y,separation))
            while self.points and time-self.points[0][0]>.65:
                self.points.popleft()
            if len(self.points)<5 or time-self.points[0][0]<.18:
                return ()
            _,old_x,old_y,old_s = self.points[0]
            change = separation-old_s
            if abs(change) > scale*.92:
                return ("Two-hand spread" if change>0 else "Two-hand contraction",)
            moved = trajectory([(t,px,py) for t,px,py,_ in self.points],scale)
            if moved in ("Swipe left","Swipe right","Swipe up","Swipe down") and abs(change)<scale*.4:
                return (moved.replace("Swipe","Two-hand pan"),)
            return ()
        outcomes = []
        hand = hands[0]
        shape = tuple(int(value) for value in extension(hand,aspect))
        name = SHAPES.get(shape) if raw == "None" else None
        best_tip = min(FINGERS,key=lambda tip: pinch_ratio(hand,aspect,tip))
        for tip, name_pinch in FINGERS.items():
            state = self.pinches[tip]
            previous = state.closed
            if state.update(pinch_ratio(hand,aspect,tip) if tip==best_tip else 1,time):
                outcomes.append(name_pinch)
                if tip==8 and not previous:
                    if self.index_at is not None and .16 <= time-self.index_at <= .65:
                        outcomes.append("Double index pinch")
                        self.index_at = None
                    else:
                        self.index_at = time
        candidate = raw if raw in ("Open_Palm","Closed_Fist") else name
        if candidate != self.pose:
            self.pose,self.pose_at = candidate,time
        if candidate and time-self.pose_at >= .18:
            if candidate==name:
                outcomes.append(candidate)
            if candidate in ("Open_Palm","Closed_Fist") and (not self.prior or self.prior[0]!=candidate):
                if self.prior and time-self.prior[1]<=1.25:
                    outcomes.append("Palm then fist" if candidate=="Closed_Fist" else "Fist then palm")
                self.prior = (candidate,time)
        if raw not in ("Open_Palm","Pointing_Up"):
            self.points.clear()
            return tuple(outcomes)
        point = hand[8] if raw=="Pointing_Up" else hand[9]
        origin = (1-point.x)*aspect,point.y
        self.points.append((time,*origin))
        while self.points and time-self.points[0][0]>1.2:
            self.points.popleft()
        motion = trajectory(list(self.points),scale)
        if motion:
            outcomes.append(motion)
        return tuple(outcomes)
