"""The Microglia Finder's scorer (req/shell/study/scorer): one model's cells paired one-to-one with a ground-truth
model's, by how near their soma centres lie; both models of the study's schema (model.schema.json), and how it
scores, in words.

    read(doc) -> model                                     any file the study has saved, as a model of the schema
    score(model, truth, damaged=()) -> {tp, fp, fn, ...}   SCORING: the same, as the page shows it

A cell of the truth is a person's when it is checked; one not checked is undecided. Neither reads the shell's fields.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'algorithm'))
from somata import inside  # noqa: E402  (found once its folder is on the path)
import masks  # noqa: E402  (found once its folder is on the path)

FORMAT = 'microglia-model/1'
# [scale] how near two cells must lie to be one, where neither model measured a soma radius: 3.4 µm, a median soma's
# radius (docs/DATA-REVIEW.md), at the study's 0.338 µm per pixel
FALLBACK_REACH = 10.0

SCORING = """- A cell of either is a soma centre its model lists; one the ground truth leaves unchecked is undecided, and \
scored neither way
- Two cells are the same cell when their centres lie within one soma radius: the truth cell's own, else the median \
radius either model measured
- Pair them one-to-one, the nearest first
- tp: the truth's checked cells paired; fn: those left unpaired; fp: the answer's cells paired with no truth cell
- An answer cell paired with an undecided one counts neither way
- Where the ground truth lists checked areas, only cells inside them count, on both sides; elsewhere a missing cell \
is not annotated, not absent
- Cells in the image's damaged areas are left out, on both sides
- Outlines: for each pair whose cells both carry one, the pixels both hold over the pixels either holds (IoU); \
`outline_iou` is their mean, the overlap of the outlines alone, which precision and recall do not count"""


def read(doc):
    """A saved file as a model of the schema."""
    return doc


def _reach(truth_cells, mine):
    rs = [c['r'] for c in truth_cells + mine if c.get('r')]
    return float(np.median(rs)) if rs else FALLBACK_REACH


def _counted(cells, areas, damaged):
    def kept(c):
        if areas and not any(x0 <= c['x'] <= x1 and y0 <= c['y'] <= y1 for x0, y0, x1, y1 in areas):
            return False
        return not any(inside(d, c['x'], c['y']) for d in damaged)
    return [c for c in cells if kept(c)]


def iou(a, b):
    """The pixels two outlines both hold over those either holds."""
    (ax0, ay0, ax1, ay1), ma = masks.decode(a)
    (bx0, by0, bx1, by1), mb = masks.decode(b)
    x0, y0, x1, y1 = min(ax0, bx0), min(ay0, by0), max(ax1, bx1), max(ay1, by1)
    A = np.zeros((y1 - y0, x1 - x0), bool)
    B = np.zeros_like(A)
    A[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0] = ma
    B[by0 - y0:by1 - y0, bx0 - x0:bx1 - x0] = mb
    either = np.count_nonzero(A | B)
    return float(np.count_nonzero(A & B) / either) if either else 0.0


def score(model, truth, damaged=()):
    """{tp, fp, fn} counts of cells, `outline_iou` the mean overlap of the paired cells' outlines (None where no pair
    carries two), and beside them `items`, every checked cell of the truth as {id, x, y, label, hit, tp, iou}, and
    `answers`, every cell of the model as {id, x, y, pair, tp, fp}."""
    t, m = read(truth), read(model)
    areas, damaged = t.get('checked_areas') or [], [[list(q) for q in p] for p in damaged or ()]
    theirs = _counted(t['cells'], areas, damaged)
    mine = _counted(m['cells'], areas, damaged)
    typical = _reach(theirs, mine)
    pairs = []
    for i, a in enumerate(mine):
        for j, c in enumerate(theirs):
            d = float(np.hypot(a['x'] - c['x'], a['y'] - c['y']))
            if d <= (c.get('r') or typical):
                # the nearest first; ties by place, so the order of either list changes nothing
                pairs.append((d, c['x'], c['y'], a['x'], a['y'], i, j))
    pair, back = {}, {}
    for *_, i, j in sorted(pairs):
        if i not in pair and j not in back:
            pair[i], back[j] = j, i
    tp = fp = fn = 0
    answers, items = [], []
    for i, a in enumerate(mine):
        j = pair.get(i)
        real = j is not None and theirs[j].get('checked')
        wrong = j is None
        tp += real
        fp += wrong
        answers.append(dict(id=a.get('id'), x=a['x'], y=a['y'], pair=None if j is None else theirs[j].get('id'),
                            tp=int(real), fp=int(wrong)))
    overlaps = []
    for j, c in enumerate(theirs):
        if not c.get('checked'):
            continue
        hit = j in back
        fn += not hit
        o = iou(mine[back[j]]['mask'], c['mask']) if hit and c.get('mask') and mine[back[j]].get('mask') else None
        if o is not None:
            overlaps.append(o)
        items.append(dict(id=c.get('id'), x=c['x'], y=c['y'], label=1, hit=hit, tp=int(hit), iou=o))
    return dict(tp=int(tp), fp=int(fp), fn=int(fn), reach=round(typical, 6),
                outline_iou=round(float(np.mean(overlaps)), 4) if overlaps else None, items=items, answers=answers)
