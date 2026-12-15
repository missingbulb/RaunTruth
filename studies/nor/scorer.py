"""The NoR Finder's scorer (req/shell/study/scorer): one model's NoRs paired one-to-one with a ground-truth model's,
each pair credited by how well it is placed and, where the truth carries lengths, how well it is measured; both models
of the study's schema (model.schema.json), and how it scores, in words.

    read(doc) -> model                                     any file the study has saved, as a model of the schema
    score(model, truth, damaged=()) -> {tp, fp, fn, ...}   SCORING: the same, as the page shows it

Every node a model lists is a NoR of it: what a person approved or checked on it is its history's, and is read only to
say whether the tagging was finished (`undone`), never by the score.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'algorithm'))
from truth import (FORMATS, HIT, MEASURE_SHARE, REACH, SLACK, _in_any, agreement,  # noqa: E402  (found once its folder is on the path)
                   closeness, node_element, point_shape, to_shape)

# the model's file of before the nodes
OLD_FORMAT = 'nor-model/1'

SCORING = f"""- A NoR of either is a node its model lists; whether a person approved it, and where it came from, is not read
- Each has a place: the middle of its red rectangle
- Two are **close** by 1 up to {SLACK:g} of the truth NoR's red length apart, falling evenly to 0 at {REACH:g} red \
length (a truth with no lengths: the answer's median red length)
- Pair them one-to-one, the closest first
- A pair's **quality** is its closeness; where the ground truth carries lengths, half of it is how well the three \
lengths agree (smaller over larger, less what unrelated NoRs reach by chance): the line's length, and the \
rectangle's extent along it and across
- tp: the sum of the pairs' qualities
- fn: the rest of each paired truth NoR, and 1 for each unpaired one
- fp: the rest of each paired answer NoR, and 1 for each unpaired one
- Of the lab's own ground truth only a file with every tagging task done is scored; what the tasks marked (areas \
checked, verdicts) is not read"""


def _node(eid, x, y, lines):
    return [eid] + (to_shape(lines) if lines and all(k in lines for k in ('length', 'red', 'width')) else point_shape(x, y))


def read(doc):
    """A saved file as a model of the schema: its nodes. A file of the model's first version listed each NoR as a
    point and three lines. One before it (norfinder-ground-truth/4, /3) listed the finder's spots beside the NoRs a
    person added: a spot the filters failed and nobody approved is no NoR, the rest are. /2 and the lab's
    labels: a label 1 is a NoR; a 0, a person's no, and one left undecided are none. A NoR of such a file with no lines
    is a place alone."""
    if 'nodes' in doc:
        return doc
    nodes = []
    if doc.get('format') == OLD_FORMAT:
        for n in doc.get('nors') or []:
            lines = n.get('lines')
            x, y = (n['x'], n['y']) if n.get('x') is not None and n.get('y') is not None else (None, None)
            nodes.append(_node(n.get('id'), x, y, lines))
    elif doc.get('format') in FORMATS[1:]:
        for e in (doc.get('candidates') or []) + (doc.get('added') or []):  # word-ban waived: the key of the old norfinder-ground-truth/3 and /4 files
            if e.get('fail') is not None and not e.get('approved'):
                continue
            lines = dict(e.get('lines') or {}, **(e.get('edited') or {})) or None
            nodes.append(_node(e.get('id'), e.get('x'), e.get('y'), lines))
    else:
        for L in doc.get('labels') or []:
            if L.get('label') == 1:
                nodes.append(_node(L.get('id'), L['x'], L['y'], L.get('lines')))
    return dict({'image': doc['image']} if 'image' in doc else {}, nodes=nodes)


def score(model, truth, damaged=()):
    """{tp, fp, fn}, soft counts of NoRs, the elements of either side whose centre lies in a damaged area left out. Beside them, not part of the score: `pairs`, the pairs made; `found`, the
    sum of their closeness (what tp would be were lengths not scored); `measured`, the pairs whose truth carries lengths, and `length_err` and `red_err`,
    the sums of how far the answer's are from them (pixels); `items`, every NoR of the truth as
    {id, x, y, label, hit, tp}; `answers`, every NoR of the model as {id, x, y, pair, tp, fp}."""
    elements = [node_element(n) for n in read(truth)['nodes']]
    mine = [node_element(n) for n in read(model)['nodes']]
    if damaged:
        damaged = [[list(q) for q in p] for p in damaged]
        elements = [e for e in elements if not _in_any(damaged, e['x'], e['y'])]
        mine = [e for e in mine if not _in_any(damaged, e['x'], e['y'])]
    passes = mine
    reds = [e['red'] for e in passes if e['red']] or [e['red'] for e in elements if e['red']]
    typical = float(np.median(reds)) if reds else None
    by = dict(nor=elements)
    C, D = closeness(passes, by['nor'], typical)
    G = {(i, j): agreement(passes[i], by['nor'][j]) for i, j in zip(*np.nonzero(C))}

    # the closest first, then the better measured; ties by place, so the order of either list changes nothing
    order = sorted(G, key=lambda p: (-C[p], -(G[p] or 0), D[p], by['nor'][p[1]]['x'], by['nor'][p[1]]['y'],
                                     passes[p[0]]['x'], passes[p[0]]['y']))
    pair, back = {}, {}
    for i, j in order:
        if i not in pair and j not in back:
            pair[i], back[j] = j, i

    tp = fp = fn = found = length_err = red_err = 0.0
    measured, quality, answers = 0, {}, []
    for i, a in enumerate(passes):
        j, q = pair.get(i), 0.0
        if j is not None:
            t, g = by['nor'][j], G[i, j]
            q = float(C[i, j]) * (1.0 if g is None else 1 - MEASURE_SHARE + MEASURE_SHARE * g)
            quality[j] = q
            found += float(C[i, j])
            if g is not None:
                measured += 1
                length_err += abs((a['length'] or 0) - t['length']) if t['length'] else 0.0
                red_err += abs((a['red'] or 0) - t['red']) if t['red'] else 0.0
        wrong = 1 - q
        tp += q
        fp += wrong
        answers.append(dict(id=a['id'], x=a['x'], y=a['y'], pair=None if j is None else by['nor'][j]['id'], tp=q, fp=wrong))
    items = []
    for j, t in enumerate(by['nor']):
        q = quality.get(j, 0.0)
        fn += 1 - q
        items.append(dict(id=t['id'], x=t['x'], y=t['y'], label=1, hit=q >= HIT, tp=q))
    r = lambda v: round(v, 6)
    return dict(tp=r(tp), fp=r(fp), fn=r(fn), pairs=len(pair), found=r(found), measured=measured,
                length_err=r(length_err), red_err=r(red_err), items=items, answers=answers)
