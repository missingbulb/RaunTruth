"""The BBB Leakage study's scorer (req/shell/study/scorer): one model's vessels paired one-to-one with a ground-truth
model's, by how near their centres lie; both models of the study's schema (model.schema.json), and how it scores, in
words.

    read(doc) -> model                                     any file the study has saved, as a model of the schema
    score(model, truth, damaged=()) -> {tp, fp, fn, ...}   SCORING: the same, as the page shows it

A vessel of either model is a fragment it says is one (`vessel`) or one a person added; every fragment of the truth
counts by its `vessel`, and the whole image is the area. Neither reads the shell's fields, the history among them.
"""
import numpy as np

FORMAT = 'bbb-model/2'
# how near two centres must lie to be one vessel: across, in µm, and deep, in planes
REACH_UM = 2.0
REACH_PLANES = 2.0
# [scale] the µm per pixel where neither model gives its stack's (`um`): the study's stacks' 0.1746 (60×, docs/BRIEF.md)
FALLBACK_UM = 0.1746

SCORING = """- A vessel of either model is a fragment it says is a vessel, or one a person added
- Two are the same when their centres lie within 2 µm across and 2 planes deep (across alone where either gives no \
plane)
- Pair them one-to-one, the nearest first
- tp: the truth's vessels paired; fn: those left unpaired; fp: the answer's vessels paired with no truth fragment, \
or with one the truth says is not a vessel
- Centres in the stack's damaged areas are left out, on both sides"""


def read(doc):
    """A saved file as a model of the schema."""
    return doc


def _um(*docs):
    for d in docs:
        if (d or {}).get('um'):
            return float(d['um'])
    return FALLBACK_UM


def _inside(poly, x, y):
    """Whether (x, y) lies inside the polygon [[x, y], ...] (even-odd)."""
    n, hit = len(poly), False
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % n]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            hit = not hit
    return hit


def _kept(items, damaged):
    return [c for c in items if not any(_inside(d, c['x'], c['y']) for d in damaged)]


def _truth_items(t):
    """The truth's fragments and added vessels, each with its label: 1 a vessel, 0 not one."""
    out = [dict(f, label=1 if f.get('vessel') else 0) for f in t.get('fragments') or ()]
    return out + [dict(a, label=1) for a in t.get('added') or ()]


def _answer_vessels(m):
    return [f for f in m.get('fragments') or () if f.get('vessel')] + list(m.get('added') or ())


def score(model, truth, damaged=()):
    """{tp, fp, fn} counts of vessels, and beside them `items`, every vessel of the truth as {id, x, y, label, hit,
    tp}, and `answers`, every vessel of the model as {id, x, y, pair, tp, fp}."""
    t, m = read(truth), read(model)
    um = _um(t, m)
    damaged = [[list(q) for q in p] for p in damaged or ()]
    theirs = _kept(_truth_items(t), damaged)
    mine = _kept(_answer_vessels(m), damaged)
    pairs = []
    for i, a in enumerate(mine):
        for j, c in enumerate(theirs):
            d = float(np.hypot(a['x'] - c['x'], a['y'] - c['y'])) * um
            dz = abs(a['z'] - c['z']) if a.get('z') is not None and c.get('z') is not None else 0.0
            if d <= REACH_UM and dz <= REACH_PLANES:
                # the nearest first; ties by place, so the order of either list changes nothing
                pairs.append((d, dz, c['x'], c['y'], a['x'], a['y'], i, j))
    pair, back = {}, {}
    for *_, i, j in sorted(pairs):
        if i not in pair and j not in back:
            pair[i], back[j] = j, i
    tp = fp = fn = 0
    answers, items = [], []
    for i, a in enumerate(mine):
        j = pair.get(i)
        label = None if j is None else theirs[j]['label']
        real, wrong = label == 1, j is None or label == 0
        tp += real
        fp += wrong
        answers.append(dict(id=a.get('id'), x=a['x'], y=a['y'], pair=None if j is None else theirs[j].get('id'),
                            tp=int(real), fp=int(wrong)))
    for j, c in enumerate(theirs):
        if c['label'] != 1:
            continue
        hit = j in back
        fn += not hit
        items.append(dict(id=c.get('id'), x=c['x'], y=c['y'], label=1, hit=hit, tp=int(hit)))
    return dict(tp=int(tp), fp=int(fp), fn=int(fn), um=um, items=items, answers=answers)
