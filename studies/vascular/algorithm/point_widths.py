"""A vessel's width along an edge of a vessel model, read the one way the scorer and the extraction both read it
(req/vascular/model/point-widths): widths live on the points. A curve point, a tip and a node where only two edges
meet carry one; a junction, where three or more meet, carries none. Between two width points the radius runs
straight; from a junction to the nearest width point it is that point's."""
import numpy as np

# a person's word on a width, a diameter in µm, where how says it was given one
SAID = ('walls', 'nudge', 'measured')


def said_radius(p):
    """The radius (µm) a person gave a point, or None."""
    w = p.get('width') or {}
    return w['um'] / 2 if w.get('how') in SAID and (w.get('um') or 0) > 0 else None


def degrees(edges):
    """How many of the edges end at each node, a loop counted at both its ends."""
    deg = {}
    for e in edges:
        for n in (e['a'], e['b']):
            deg[n] = deg.get(n, 0) + 1
    return deg


def control_radii(e, nodes, degree=None):
    """Radius (µm) at each control point of edge e (node a, its via points, node b), NaN where the edge gives none.
    degree: how many edges meet at each node; without it no end is read as a junction."""
    pts = [nodes[e['a']]] + list(e.get('via') or []) + [nodes[e['b']]]
    num = lambda v: np.nan if v is None else float(v)
    r = np.array([num(p.get('r')) for p in pts], float)
    P = np.array([[p['x'], p['y']] for p in pts], float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    own = np.array([num(said_radius(p)) for p in pts], float)
    r = np.where(np.isfinite(own), own, r)
    junction = [(degree or {}).get(e[k], 0) >= 3 for k in 'ab']
    widths = r.copy()
    if junction[0]:
        widths[0] = np.nan
    if junction[1]:
        widths[-1] = np.nan
    ok = np.isfinite(widths) & (widths > 0)
    if not ok.any():
        # a vessel between two junctions with no point between: the junctions' own size, as the page draws it
        return r
    return np.interp(s, s[ok], widths[ok])
