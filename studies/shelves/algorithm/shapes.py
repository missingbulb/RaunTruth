"""The Bookshelf Reader's plane geometry: a box's area, one polygon clipped by another, the area two boxes share."""
import numpy as np


def area(c):
    x, y = np.asarray(c, float).T
    return abs(float(x @ np.roll(y, -1) - y @ np.roll(x, -1))) / 2


def clip(c, by):
    """The part of polygon c inside convex polygon by, either way round: Sutherland and Hodgman's clipping."""
    x, y = np.asarray(by, float).T
    sign = 1 if float(x @ np.roll(y, -1) - y @ np.roll(x, -1)) > 0 else -1
    out = [tuple(p) for p in c]
    for (ax, ay), (bx, by_) in zip(by, list(by[1:]) + [by[0]]):
        side = lambda p: sign * ((bx - ax) * (p[1] - ay) - (by_ - ay) * (p[0] - ax))
        pts, out = out, []
        for p, q in zip(pts, pts[1:] + pts[:1]):
            sp, sq = side(p), side(q)
            if sp >= 0:
                out.append(p)
            if sp * sq < 0:
                f = sp / (sp - sq)
                out.append((p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])))
        if not out:
            return []
    return out


def overlap(a, b):
    """The area two boxes share."""
    if (max(p[0] for p in a) < min(p[0] for p in b) or max(p[0] for p in b) < min(p[0] for p in a)
            or max(p[1] for p in a) < min(p[1] for p in b) or max(p[1] for p in b) < min(p[1] for p in a)):
        return 0.0
    both = clip(a, b)
    return area(both) if len(both) >= 3 else 0.0
