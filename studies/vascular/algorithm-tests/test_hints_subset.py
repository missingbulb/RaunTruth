"""req/vascular/model/graph — a run is {model, hints}: every vessel the version drew is in the model, and its
probability, the share of its centerline inside the confident mask, is a hint beside it. Taking the faint vessels
out of the model leaves the model the version's confident vessels make alone.

Run: python3 -m pytest studies/vascular/algorithm-tests/test_hints_subset.py
"""
import copy
import os
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm'))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'lab'))
import hints
import vascular as S
import vessel_model as vm
from test_extraction_score import UM, drawn

ANSWERS = {}


def image():
    """Three slices of three clear vessels and, across them, one too faint for the confident mask."""
    H, L = 160, 400
    plane = np.maximum(drawn([(10, 30, 390, 30, lambda t: 3.0), (10, 130, 200, 130, lambda t: 2.5),
                              (60, 10, 60, 150, lambda t: 2.0)], L, H),
                       .22 * drawn([(60, 80, 390, 80, lambda t: 2.5)], L, H))
    rng = np.random.default_rng(5)
    vol = np.stack([plane * s + rng.normal(10, 1.5, (H, L)) for s in (0.6, 1.0, 0.7)]).clip(0, None).astype(np.uint16)
    return dict(cd31=vol, um=UM, spacing=1.0, name='drawn.tif')


def answer(v):
    if v not in ANSWERS:
        ANSWERS[v] = S.VERSIONS[v](image())
    return copy.deepcopy(ANSWERS[v])


def at(m):
    """The model's links as pairs of points by where they are, so two models compare whatever ids they gave."""
    xyz = {n[0]: tuple(n[1:4]) for n in m['nodes']}
    return sorted(tuple(sorted((xyz[l[0]], xyz[l[1]]))) for l in m['links'])


@pytest.mark.parametrize('v', list(S.VERSIONS))
def test_every_drawn_vessel_is_in_the_model_with_its_probability_beside_it(v):
    a = answer(v)
    out = S.model(a)
    assert hints.problems(out, S.ids(out['model'])) == []
    links = {f'{min(l[:2])}-{max(l[:2])}' for l in out['model']['links']}
    assert all(len(l) == 2 for l in out['model']['links'])
    assert set(out['hints']) <= links
    faint = [e for e in a['edges'] if e.get('faint')]
    assert faint, 'the drawn stack has a faint vessel'
    p = [h['probability'] for h in out['hints'].values()]
    assert min(p) < vm.FAINT_BELOW and max(p) == 1


@pytest.mark.parametrize('v', list(S.VERSIONS))
def test_the_model_without_its_faint_vessels_is_the_confident_vessels_model(v):
    a = answer(v)
    out = S.model(a)
    sure = dict(a, edges=[e for e in a['edges'] if not e.get('faint')])
    alone = S.model(sure)['model']
    doubt = {k for k, h in out['hints'].items() if h['probability'] < vm.FAINT_BELOW}
    kept = dict(out['model'], links=[l for l in out['model']['links'] if f'{min(l)}-{max(l)}' not in doubt])
    assert at(kept) == at(alone)
    assert len(kept['links']) < len(out['model']['links'])


def test_an_old_run_s_unconfirmed_edges_stay_out_of_its_model():
    """A run written before, its edges with a state, keeps the meaning it was written with."""
    a = answer('v6')
    old = dict(a, edges=[{k: x for k, x in dict(e, state='candidate' if e.get('faint') else 'vessel').items()  # word-ban waived: the old format's word
                          if k not in ('faint', 'probability')} for e in a['edges']])
    sure = dict(a, edges=[e for e in a['edges'] if not e.get('faint')])
    assert at(S.model(old)['model']) == at(S.model(sure)['model'])
