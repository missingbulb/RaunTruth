"""A node as a model says it, a ground-truth file of before read as its elements, whether a file's tagging tasks are
done, and how close two NoRs are: what the study's scorer (scorer.py) pairs NoRs by, and what the lab grades an answer's
items on.

A node of a model (model.schema.json) is [id, x1, y1, x2, y2, rx1, ry1, rx2, ry2]: its whole-length line and two
opposite corners of its red rectangle, which lies along that line; pixels, to the nearest tenth.

A file is the page's (norfinder-ground-truth/4: the nodes that remain, the NoRs added and the boxes checked for
missed NoRs; /3: the same with the areas checked of its `grid`; /2: its `labels`) or the lab's own
(its `labels`, as /2 has them).

A ground-truth element is read for its own state only: a NoR, not a NoR, or undecided; where it came from (a finder's
spot, a mark somebody added) changes nothing.
"""
import math

import numpy as np

FORMATS = ('norfinder-ground-truth/2', 'norfinder-ground-truth/3', 'norfinder-ground-truth/4')
GRID = 10  # a /3 file's areas each way, when it does not say (its `grid`)

# Two marks of one NoR agree fully while they are this fraction of the node's (red) length apart: the spread of two
# descriptions of one node (on the reference slide, of the nearest NoRs two finders give within one red length, 88%
# lie within it). The same slack, a quarter of the object's size, as Acerbis et al. 2025 use for nuclei.
SLACK = 0.25
# ...and not at all from one whole node length apart: both marks cannot then be on the node. Credit falls linearly
# between the two, so there is no distance at which a pairing starts or stops.
REACH = 1.0
# A paired NoR is half found and half measured, where the truth carries lengths to measure it against (the owner's
# call: 0 scores finding alone).
MEASURE_SHARE = 0.5
# The agreement (smaller over larger) two unrelated NoRs' lengths reach by chance: the mean over every pair of
# passing spots of the five finders on the reference slide (docs/scoring.md). An agreement at this
# level earns nothing.
CHANCE = dict(length=0.83, red=0.73, width=0.78)
LINES = ('length', 'red', 'width')

def _len(seg):
    (a, b), (c, d) = seg
    return math.hypot(c - a, d - b)


def _mid(seg):
    (a, b), (c, d) = seg
    return (a + c) / 2, (b + d) / 2


def tenth(v):
    """v to the nearest tenth, a half upward, as the page rounds what a model keeps."""
    return math.floor(v * 10 + .5) / 10 + 0.0


def _axes(x1, y1, x2, y2):
    d = math.hypot(x2 - x1, y2 - y1)
    u = ((x2 - x1) / d, (y2 - y1) / d) if d > 0 else (1.0, 0.0)
    return u, (-u[1], u[0])


def to_shape(lines):
    """Three lines as a node's shape, [x1, y1, x2, y2, rx1, ry1, rx2, ry2]: the length line, and the rectangle along it
    centred on the red line's middle, as long as the red line and as wide as the width line."""
    (x1, y1), (x2, y2) = [[tenth(v) for v in p] for p in lines['length']]
    u, v = _axes(x1, y1, x2, y2)
    mx, my = _mid(lines['red'])
    h, w = _len(lines['red']) / 2, _len(lines['width']) / 2
    corner = lambda s: [tenth(mx + s * (h * u[0] + w * v[0])), tenth(my + s * (h * u[1] + w * v[1]))]
    return [x1, y1, x2, y2] + corner(-1) + corner(1)


def point_shape(x, y):
    """A place alone, with no lines: a line of no length there."""
    return [tenth(x), tenth(y)] * 4


def node_element(node, state='nor'):
    """One node of a model as an element: at the middle of its red rectangle, its length the line's, its red length the
    rectangle's extent along the line and its width the extent across; a place alone carries no lengths."""
    eid, x1, y1, x2, y2, rx1, ry1, rx2, ry2 = node[:9]
    u, v = _axes(x1, y1, x2, y2)
    dx, dy = rx2 - rx1, ry2 - ry1
    sizes = dict(length=math.hypot(x2 - x1, y2 - y1), red=abs(dx * u[0] + dy * u[1]), width=abs(dx * v[0] + dy * v[1]))
    x, y = (rx1 + rx2) / 2, (ry1 + ry2) / 2
    return dict(id=eid, state=state, x=float(x), y=float(y), own=True, rx=None, ry=None, **{k: sizes[k] or None for k in LINES})


def _element(state, eid=None, x=None, y=None, lines=None, sizes=None):
    """One element: its state, its place and its lengths in pixels. Its place is told two ways, by whichever the
    element carries: its own point (x, y) and the middle of its red line (rx, ry); x, y fall back on the latter."""
    sizes = dict(sizes or {})
    rx = ry = None
    if lines and all(k in lines for k in LINES):
        rx, ry = _mid(lines['red'])
        sizes = {k: _len(lines[k]) for k in LINES}
    if x is None or y is None:
        x, y, own = rx, ry, False
    else:
        own = True
    return dict(id=eid, state=state, x=float(x), y=float(y), own=own, rx=rx, ry=ry, **{k: sizes.get(k) for k in LINES})


def truth_of(doc):
    """Every element of a ground-truth file as {id, state, x, y, length, red, width}, state one of 'nor', 'not' and
    'undecided'. /3 and /4: an element marked approved is a NoR, one the file lists unapproved is undecided; the file's
    history is never read. /2 and the lab's files: a label 1 is a NoR, 0 not one, null undecided."""
    if doc.get('format') not in FORMATS[1:]:
        out = []
        for L in doc.get('labels') or []:
            sizes = dict(length=L.get('length_px'), red=L.get('red_length_px'), width=L.get('width_px'))
            state = {1: 'nor', 0: 'not'}.get(L.get('label'), 'undecided')
            out.append(_element(state, L.get('id'), L['x'], L['y'], L.get('lines'), sizes))
        return out
    out = []
    for e in (doc.get('candidates') or []) + (doc.get('added') or []):  # word-ban waived: the key of the old norfinder-ground-truth/3 and /4 files
        lines = dict(e.get('lines') or {}, **(e.get('edited') or {})) or None
        out.append(_element('nor' if e.get('approved') else 'undecided', e.get('id'), e.get('x'), e.get('y'), lines))
    return out


def _covered(boxes, W, H):
    """Whether the boxes [x0, y0, x1, y1] (x1, y1 not included) cover every pixel of a W x H image."""
    xs = sorted({0, W, *(min(max(v, 0), W) for b in boxes for v in (b[0], b[2]))})
    ys = sorted({0, H, *(min(max(v, 0), H) for b in boxes for v in (b[1], b[3]))})
    for xa, xb in zip(xs, xs[1:]):
        for ya, yb in zip(ys, ys[1:]):
            if not any(b[0] <= xa and xb <= b[2] and b[1] <= ya and yb <= b[3] for b in boxes):
                return False
    return True


def _take_out(boxes, b):
    """The boxes with box b's pixels taken out of them."""
    out = []
    for x0, y0, x1, y1 in boxes:
        if not (x0 < b[2] and b[0] < x1 and y0 < b[3] and b[1] < y1):
            out.append([x0, y0, x1, y1])
            continue
        cx0, cx1, cy0, cy1 = max(x0, b[0]), min(x1, b[2]), max(y0, b[1]), min(y1, b[3])
        out += [p for p in ([x0, y0, x1, cy0], [x0, cy1, x1, y1], [x0, cy0, cx0, cy1], [cx1, cy0, x1, cy1]) if p[2] > p[0] and p[3] > p[1]]
    return out


def undone(doc, work=()):
    """The tagging task a ground-truth file left undone, in words, or None when every one is done: each node has a
    verdict, and the whole image is checked for missed NoRs. Only a file with none undone is scored (the owner's call,
    2026-11-26). A model's file says none of it: `work` is what its history says a person did, in order, each
    {'type': 'approve' | 'unapprove', 'id'} or {'type': 'checked' | 'unchecked', 'kind', 'box'}. A file of before held
    its verdicts and checks itself; a /2 file and the lab's labels never had the check."""
    if 'nodes' in doc:
        approved, boxes = set(), []
        for a in work or ():
            if a['type'] in ('approve', 'unapprove'):
                for i in a['id'] if isinstance(a['id'], list) else [a['id']]:
                    (approved.add if a['type'] == 'approve' else approved.discard)(i)
            elif a.get('kind') == 'missed' and len(a.get('box') or ()) == 4:
                boxes = boxes + [list(a['box'])] if a['type'] == 'checked' else _take_out(boxes, a['box'])
        if any(n[0] not in approved for n in doc['nodes']):
            return 'a node has no verdict'
        image = doc.get('image') or {}
        W, H = image.get('width'), image.get('height')
        if not (W and H):
            return 'the image has no size to check it against'
        return None if _covered(boxes, W, H) else 'part of the image is not checked for missed NoRs'
    if doc.get('format') not in FORMATS[1:]:
        return 'its labels were never checked for missed NoRs'
    if any(not c.get('approved') and c.get('fail') is None for c in doc.get('candidates') or []):  # word-ban waived: the key of the old norfinder-ground-truth/3 and /4 files
        return 'a finalist has no verdict'
    if any(not a.get('approved') for a in doc.get('added') or []):
        return 'an added NoR has no verdict'
    image = doc.get('image') or {}
    W, H = image.get('width'), image.get('height')
    if not (W and H):
        return 'the image has no size to check it against'
    if doc.get('format') == FORMATS[2]:
        boxes = [b for b in doc.get('checked') or [] if len(b) == 4]
        return None if _covered(boxes, W, H) else 'part of the image is not checked for missed NoRs'
    grid = doc.get('grid') or GRID
    return None if set(range(grid * grid)) <= set(doc.get('areas') or []) else 'an area is not checked for missed NoRs'


def answer_of(spots):
    """The answer's spots as elements: state 'nor' for a pass, 'failed' for the rest."""
    out = []
    for c in spots:
        m = c.get('m') or {}
        sizes = dict(length=m.get('length'), red=m.get('red_length'), width=m.get('width'))
        out.append(_element('nor' if c.get('fail') is None else 'failed', c.get('i'), c['cx'], c['cy'], c.get('lines'), sizes))
    return out


def closeness(a, t, typical):
    """How close each of the answer's elements a is to each of the truth's t, 0 to 1, and the distances. The scale
    is the truth element's own red length; for one that carries none, `typical`, the answer's typical red length
    (not the answering NoR's own: a long invented blob would then reach its neighbours)."""
    if not len(a) or not len(t):
        return np.zeros((len(a), len(t))), np.zeros((len(a), len(t)))
    nan = float('nan')

    def apart(kx, ky, have):
        return np.hypot(np.subtract.outer([e[kx] if have(e) else nan for e in a], [e[kx] if have(e) else nan for e in t]),
                        np.subtract.outer([e[ky] if have(e) else nan for e in a], [e[ky] if have(e) else nan for e in t]))
    # by the points both carry and by the red lines both carry, whichever says nearer; else point against line
    d = np.fmin(apart('x', 'y', lambda e: e['own']), apart('rx', 'ry', lambda e: e['rx'] is not None))
    d = np.where(np.isnan(d), apart('x', 'y', lambda e: True), d)
    s = np.array([e['red'] or typical or nan for e in t], float)[None, :] + 0 * d
    with np.errstate(invalid='ignore', divide='ignore'):
        c = np.clip((REACH - d / s) / (REACH - SLACK), 0, 1)
    # no scale anywhere: only the same place is the same NoR
    return np.where(np.isnan(s), (d == 0).astype(float), c), d


def agreement(a, t):
    """How well a's lengths agree with t's, 0 to 1, over the lengths t carries; None when it carries none. A length
    the answer lacks agrees by 0."""
    got = []
    for k in LINES:
        if not t[k]:
            continue
        r = min(a[k], t[k]) / max(a[k], t[k]) if a[k] else 0.0
        got.append(max(0.0, (r - CHANCE[k]) / (1 - CHANCE[k])))
    return sum(got) / len(got) if got else None


# a graded item counts as kept (its `hit`) from this much: more right than wrong
HIT = 0.5


def _in_any(polys, x, y):
    """Whether x, y lies inside any of the polygons [[x, y], ...]: a ray from it crosses a border an odd number of times."""
    if x is None or y is None:
        return False
    for poly in polys:
        k = False
        for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
            if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
                k = not k
        if k:
            return True
    return False


def refused_items(model, doc, damaged=()):
    """The elements a file marks not a NoR (the lab's labels and /2 files; a model holds no such mark) as graded items
    {id, x, y, label 0, hit, tp 0}: hit where a NoR of the model lies on one, as the scorer pairs them."""
    damaged = [[list(q) for q in p] for p in damaged or ()]
    nots = [e for e in truth_of(doc) if e['state'] == 'not' and not _in_any(damaged, e['x'], e['y'])]
    mine = [node_element(n) for n in model['nodes']]
    mine = [e for e in mine if not _in_any(damaged, e['x'], e['y'])]
    reds = [e['red'] for e in mine if e['red']] or [e['red'] for e in truth_of(doc) if e['red']]
    N = closeness(mine, nots, float(np.median(reds)) if reds else None)[0]
    return [dict(id=t['id'], x=t['x'], y=t['y'], label=0, hit=float(N[:, j].max(initial=0.0)) >= HIT if len(mine) else False, tp=0.0)
            for j, t in enumerate(nots)]


def proposed(spots, doc, items, damaged=()):
    """How many true NoRs left unpaired a filtered-out spot of the answer lies on, by closeness: the NoRs a finder
    proposed and its filters then lost. items: the scorer's graded items of the answer's model on doc, whose tp is 0
    on an unpaired NoR."""
    damaged = [[list(q) for q in p] for p in damaged or ()]
    failed = [e for e in answer_of(spots) if e['state'] == 'failed' and not _in_any(damaged, e['x'], e['y'])]
    if not failed:
        return 0.0
    unpaired = {it['id'] for it in items if it['label'] == 1 and it['tp'] == 0}
    nors = [e for e in truth_of(doc) if e['state'] == 'nor' and e['id'] in unpaired]
    reds = [e['red'] for e in failed if e['red']] or [e['red'] for e in truth_of(doc) if e['red']]
    return round(float(closeness(failed, nors, float(np.median(reds)) if reds else None)[0].max(axis=0, initial=0.0).sum()), 6)
