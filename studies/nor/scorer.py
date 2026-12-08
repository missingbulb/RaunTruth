"""The NoR Finder's scorer (req/shell/study/scorer): one model's NoRs paired one-to-one with a ground-truth model's,
each pair credited by how well it is placed and, where the truth carries lengths, how well it is measured; both models
of the study's schema (model.schema.json), and how it scores, in words.

    read(doc) -> model                                     any file the study has saved, as a model of the schema
    score(model, truth, damaged=()) -> {tp, fp, fn, ...}   SCORING: the same, as the page shows it

A NoR of the truth is a person's when it is checked; one not checked is undecided. Neither reads the shell's fields.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'algorithm'))
from truth import (FORMATS, HIT, MEASURE_SHARE, REACH, SLACK, _in_any, agreement,  # noqa: E402  (found once its folder is on the path)
                   closeness, model_element)

FORMAT = 'nor-model/1'

SCORING = f"""- A NoR of either is a NoR its model lists; one the ground truth leaves unchecked is undecided, and scored neither \
way. Where a NoR came from is not read
- Each has a place: its own point, and the middle of its red line; the nearer of the two tells how far apart two \
are
- Two are **close** by 1 up to {SLACK:g} of the truth NoR's red length apart, falling evenly to 0 at {REACH:g} red \
length (a truth with no lines: the answer's median red length)
- Pair them one-to-one, the closest first
- A pair's **quality** is its closeness; where the ground truth carries lengths, half of it is how well the three \
lengths agree (smaller over larger, less what unrelated NoRs reach by chance)
- tp: the sum of the pairs' qualities
- fn: the rest of each paired truth NoR, and 1 for each unpaired one
- fp: the rest of each paired answer NoR, and 1 for each unpaired one
- Only ground truth with every tagging task done is scored; what the tasks marked (areas checked, verdicts) is not \
read"""


def read(doc):
    """A saved file as a model of the schema. A file before it (norfinder-ground-truth/4, /3) listed the finder's
    candidates beside the NoRs a person added: an approved one is a checked NoR, a finalist with no verdict an
    unchecked one, and a candidate that failed the filters no NoR. /2 and the lab's labels: a label 1 is a checked
    NoR, an undecided one unchecked, and a 0, a person's no, no NoR."""
    if doc.get('format') == FORMAT:
        return doc
    nors = []
    if doc.get('format') in FORMATS[1:]:
        for e in (doc.get('candidates') or []) + (doc.get('added') or []):
            if e.get('fail') is not None and not e.get('approved'):
                continue
            lines = dict(e.get('lines') or {}, **(e.get('edited') or {})) or None
            nors.append(_drop_none(id=e.get('id'), x=e.get('x'), y=e.get('y'), lines=lines, checked=bool(e.get('approved'))))
        areas = [list(b) for b in doc.get('checked') or [] if len(b) == 4]
    else:
        for L in doc.get('labels') or []:
            if L.get('label') == 0:
                continue
            nors.append(_drop_none(id=L.get('id'), x=L['x'], y=L['y'], lines=L.get('lines'), length=L.get('length_px'),
                                   red=L.get('red_length_px'), width=L.get('width_px'), checked=L.get('label') == 1))
        areas = []
    return dict(format=FORMAT, nors=nors, checked_areas=areas)


def _drop_none(**kv):
    return {k: v for k, v in kv.items() if v is not None}


def score(model, truth, damaged=()):
    """{tp, fp, fn}, soft counts of NoRs, the elements of either side whose centre lies in a damaged area left out. Beside them, not part of the score: `pairs`, the pairs made; `found`, the
    sum of their closeness (what tp would be were lengths not scored); `measured`, the pairs whose truth carries lengths, and `length_err` and `red_err`,
    the sums of how far the answer's are from them (pixels); `items`, every checked NoR of the truth as
    {id, x, y, label, hit, tp}; `answers`, every NoR of the model as {id, x, y, pair, tp, fp}."""
    elements = [model_element(n, 'nor' if n.get('checked') else 'undecided') for n in read(truth)['nors']]
    mine = [model_element(n, 'nor') for n in read(model)['nors']]
    if damaged:
        damaged = [[list(q) for q in p] for p in damaged]
        elements = [e for e in elements if not _in_any(damaged, e['x'], e['y'])]
        mine = [e for e in mine if not _in_any(damaged, e['x'], e['y'])]
    passes = mine
    reds = [e['red'] for e in passes if e['red']] or [e['red'] for e in elements if e['red']]
    typical = float(np.median(reds)) if reds else None
    by = {s: [e for e in elements if e['state'] == s] for s in ('nor', 'undecided')}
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
