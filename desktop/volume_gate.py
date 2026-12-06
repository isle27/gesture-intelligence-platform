"""Independent geometry evidence for borderline canned thumbs classifications."""
from math import hypot

from advanced import angle


def corroborates_thumb(points, aspect, label):
    if len(points) != 21 or label not in ("Thumb_Up", "Thumb_Down"):
        return False
    def distance(a, b):
        return hypot((points[a].x-points[b].x)*aspect, points[a].y-points[b].y)
    palm = (distance(0, 9)+distance(5, 17))/2
    if palm < .025:
        return False
    dy = points[4].y-points[2].y
    dx = (points[4].x-points[2].x)*aspect
    folded = sum(angle(points[mcp], points[pip], points[tip], aspect)<2.3
                 for mcp,pip,tip in ((5,6,8),(9,10,12),(13,14,16),(17,18,20)))
    return (abs(dy) >= .52*palm and abs(dy) >= 1.3*abs(dx)
            and (dy<0) == (label=="Thumb_Up")
            and angle(points[2],points[3],points[4],aspect) >= 2.5 and folded >= 3)
