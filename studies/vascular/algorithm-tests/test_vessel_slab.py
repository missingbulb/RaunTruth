"""req/vascular/model/vessel-slab: the depths beyond the slices that carry the vessels give the model nothing."""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import vascular
import vessel_model as vm
import v7_vessel_slab as v7
from test_extraction_score import drawn

UM = 0.5
LIVE = 8   # the slices that carry the vessels; below them, quieter noise and a faint blur
DEAD = 12


def stack():
    rng = np.random.default_rng(1)
    H = L = 240
    live = drawn([(20, 60, 220, 60, lambda t: 3), (20, 180, 220, 180, lambda t: 3),
                  (60, 20, 60, 220, lambda t: 3), (180, 20, 180, 220, lambda t: 3)], L=L, H=H) / 20
    blur = drawn([(30, 120, 210, 120, lambda t: 3)], L=L, H=H) / 20
    vol = [100 + 40 * live + rng.normal(0, 3, (H, L)) for _ in range(LIVE)]
    vol += [100 + 2 * blur + rng.normal(0, 0.6, (H, L)) for _ in range(DEAD)]
    return dict(cd31=np.clip(vol, 0, 65535).astype(np.uint16), um=UM, spacing=1.0, name='drawn')


def test_the_slab_is_the_slices_that_carry_the_vessels():
    assert v7.slab(stack()['cd31'], UM) == (0, LIVE - 1)


def test_no_point_of_the_model_lies_beyond_the_slab_by_more_than_a_vessel_s_own_depth():
    m = vascular.model(vascular.VERSIONS['v7'](stack()))['model']
    deepest = max(p[3] for p in m['nodes'])
    assert m['nodes'] and deepest <= LIVE - 1 + vm.AXIAL_HALF_SLICES, deepest
    assert m['image']['size'][2] == LIVE + DEAD


def test_a_stack_whose_every_slice_carries_vessels_is_its_own_slab():
    vol = stack()['cd31'][:LIVE]
    assert v7.slab(vol, UM) == (0, LIVE - 1)
