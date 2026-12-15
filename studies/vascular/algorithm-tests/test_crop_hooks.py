"""req/lab/screen — the hooks a crop needs: a crop starts from what the whole stack gives (its flattened signal, masks
and ridge map) and its model comes back in the whole stack's pixels.

Run: python3 -m pytest studies/vascular/algorithm-tests/test_crop_hooks.py
"""
import os
import sys

import importlib

import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm'))
import vascular as S
import vessel_model as vm
from test_extraction_score import UM, drawn


def image():
    """Three slices of four vessels in noise, a faint one on the right."""
    H, L = 120, 240
    plane = drawn([(10, 30, 230, 30, lambda t: 3.0), (10, 90, 120, 90, lambda t: 2.5), (60, 10, 60, 110, lambda t: 2.0),
                   (180, 50, 180, 115, lambda t: 1.5)], L, H)
    rng = np.random.default_rng(3)
    vol = np.stack([plane * s + rng.normal(10, 1.5, (H, L)) for s in (0.6, 1.0, 0.7)]).clip(0, None).astype(np.uint16)
    return dict(cd31=vol, um=UM, spacing=1.0, name='drawn.tif')


def test_a_crop_runs_on_the_seeds_it_carries():
    img = image()
    seeds = S.seeds(img)
    assert {k[0] for k in seeds} == {'flatten', 'masks', 'ridge'}
    sub = S.crop(img, (40, 20, 200, 100), seeds)
    with vm.shared(sub['cd31'], sub['seeds']):
        flat, _, _ = vm.flatten(sub['cd31'], UM)
    assert np.array_equal(flat, seeds[('flatten', UM)][0][20:100, 40:200])


def test_a_seeded_crop_of_the_whole_stack_is_the_whole_stack_s_model():
    img = image()
    full = S.model(S.VERSIONS['v6'](img))['model']
    whole = (0, 0) + S.size(img)
    crop = S.uncrop(S.model(S.VERSIONS['v6'](S.crop(img, whole, S.seeds(img))))['model'], whole, img)
    assert crop['nodes'] == full['nodes'] and crop['links'] == full['links']


def test_a_crop_s_model_comes_back_in_the_whole_stack_s_pixels():
    img = image()
    box = (40, 20, 200, 100)
    m = S.uncrop(S.model(S.VERSIONS['v6'](S.crop(img, box, S.seeds(img))))['model'], box, img)
    assert m['nodes'] and all(40 <= n[1] <= 200 and 20 <= n[2] <= 100 for n in m['nodes'])
    assert m['image']['size'] == [240, 120, 3]


def test_the_boxes_are_the_truth_s_tiles_in_pixels():
    assert S.boxes({'tiles': [{'box_um': [5, 10, 50, 500]}]}, image()) == [(10, 20, 100, 120)]
    assert S.boxes({'nodes': []}, image()) == []


def constants(mod):
    m = importlib.import_module(mod)
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    return [f'{mod}.{k}' for k, v in vars(m).items()
            if k.isupper() and (num(v) or (isinstance(v, tuple) and v and all(num(x) for x in v)))]


@pytest.mark.parametrize('const', [c for mod in ('vessel_model', 'v3_geodesic_bridges') for c in constants(mod)])
def test_seeds_change_with_no_constant_but_those_named_as_feeding_them(const, monkeypatch):
    img = image()
    base = S.seeds(img)
    mod, name = const.rsplit('.', 1)
    v = getattr(importlib.import_module(mod), name)
    monkeypatch.setattr(importlib.import_module(mod), name, tuple(x * 1.5 for x in v) if isinstance(v, tuple) else v * 1.5 + 1)
    try:
        now = S.seeds(img)
    except Exception:
        now = None
    same = now is not None and base.keys() == now.keys() and all(
        all(np.array_equal(a, b) for a, b in zip(*(x if isinstance(x, tuple) else (x,) for x in (base[k], now[k]))))
        for k in base)
    assert same or const in S.SEEDED_BY
