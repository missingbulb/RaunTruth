"""req/bbb/algorithm/compartments: each 3D version finds the CD31 wall as fragments, none removed, the vascular
compartment with its lumens, and IgG measured inside it and outside it; on a drawn stack (synthetic_bbb.py), which says
nothing of the algorithm's quality on the study's stacks."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'algorithm')]
import bbb  # noqa: E402  (found once its folder is on the path)
import synthetic_bbb as S  # noqa: E402  (found once its folder is on the path)


@pytest.fixture(scope='module', params=['v1', 'v2'])
def answer(request):
    return bbb.VERSIONS[request.param](S.stack())


def near(f, x, y, reach=6):
    return abs(f['x'] - x) <= reach and abs(f['y'] - y) <= reach


def test_every_vessel_and_the_speck_is_a_fragment_the_speck_noted_as_small(answer):
    run = bbb.model(answer)
    fr, hints = run['model']['fragments'], run['hints']
    up = [f for f in fr if near(f, *S.UPRIGHT[:2])]
    across = [f for f in fr if abs(f['y'] - S.ACROSS[0]) <= 4 and f['box'][3] - f['box'][0] > 60]
    speck = [f for f in fr if near(f, *S.SPECK[:2], reach=3)]
    assert len(up) == 1 and up[0]['id'] not in hints, fr
    assert len(across) == 1 and across[0]['id'] not in hints, fr
    assert len(speck) == 1 and hints[speck[0]['id']] == {'reason': 'small'}, 'no minimum size: the speck is kept, its hint small'


def test_igg_in_the_lumen_is_inside_and_the_blob_outside(answer):
    p = answer['metrics']['primary']
    assert p['igg_positive_pct_inside'] > 5 * p['igg_positive_pct_outside'] > 0, p
    assert p['igg_mean_inside'] > p['igg_mean_outside'], p
    cx, cy, _ = S.UPRIGHT
    lx, ly, _ = S.LEAK
    assert answer['g_inside'][cy, cx] > 0 and answer['v_planes'][cy, cx] > 0, 'the upright vessel\'s lumen is in V'
    assert answer['g_outside'][ly, lx] > 0 and answer['g_inside'][ly, lx] == 0, 'the blob is outside V'


def test_the_maps_and_the_model_travel(answer):
    for k in ('e_planes', 'v_planes', 'g_inside', 'g_outside'):
        assert answer[k].shape == (S.H, S.W) and answer[k].dtype.name == 'uint8', k
    run = bbb.model(answer)
    m = run['model']
    assert m['format'] == 'bbb-model/2' and m['um'] == S.UM and m['added'] == [] and 'checked_areas' not in m
    assert all(f['vessel'] is True and not {'checked', 'uncertain', 'small', 'strength'} & set(f) for f in m['fragments'])
    assert set(run['hints']) <= set(bbb.ids(m)) and all(h == {'reason': 'small'} for h in run['hints'].values())


def test_a_volume_is_missing_with_its_flag_while_the_z_step_is_unknown():
    image = dict(S.stack(), spacing=None)
    a = bbb.VERSIONS['v1'](image)
    c = a['metrics']['compartments']['vascular']
    assert c['volume_um3'] is None and c['positive_pct'] is not None
    assert any(q.startswith('z-step unknown') for q in a['metrics']['qc'])


def test_the_2d_baseline_runs_on_the_projection():
    a = bbb.VERSIONS['mip'](S.stack())
    assert a['fragments'] and a['metrics']['primary']['igg_positive_pct_outside'] is not None
    assert a['metrics']['qc'][0].startswith('2D projection')
