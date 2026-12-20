"""req/microglia/algorithm/finds-somata: each version finds every drawn cell once, at its soma, with its soma's radius,
whatever the image's pixel size or orientation, and none on its processes; the model it gives is one of the study's.
On drawn cells only: nothing here measures the finder's quality on the sections."""
import json
import os
import sys

import jsonschema
import numpy as np
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import microglia_finder as mf  # noqa: E402  (found once its folder is on the path)
from synthetic_microglia import SMALL_UM, SOMA_UM, UM, cells, planes  # noqa: E402  (found once its folder is on the path)

SCHEMA = json.load(open(os.path.join(HERE, '..', 'model.schema.json')))
SIDE = 150.0
# how near a found soma centre lies to the drawn one: half a soma radius, its processes pulling it a little their way
NEAR = 0.5 * SOMA_UM * np.sqrt(2 * np.log(2))


def image(at, um=UM, seed=0, side=SIDE, **kw):
    dapi, iba1, cd68 = planes(at, side_um=side, um=um, seed=seed, **kw)
    return dict(dapi=dapi, iba1=iba1, cd68=cd68, um=um, name='drawn')


def turned(im, f):
    return {k: (np.ascontiguousarray(f(v)) if k in ('dapi', 'iba1', 'cd68') else v) for k, v in im.items()}


def found_um(answer, um):
    return np.array([[c['x'] * um, c['y'] * um] for c in answer['cells']]).reshape(-1, 2)


def matched(got, want, reach):
    """Each drawn cell's nearest found cell's distance, and how many found cells lie near no drawn one."""
    d = np.hypot(*(got[:, None, :] - want[None, :, :]).transpose(2, 0, 1))
    return d.min(axis=0), int((d.min(axis=1) > reach).sum())


@pytest.mark.parametrize('version', list(mf.VERSIONS))
@pytest.mark.parametrize('seed', [0, 1, 2])
def test_every_drawn_soma_is_found_once_and_nothing_else(version, seed):
    at = cells(side_um=SIDE, n=14, seed=seed)
    a = mf.VERSIONS[version](image(at, seed=seed))
    got = found_um(a, UM) + 0.5 * UM
    nearest, extra = matched(got, at, SOMA_UM)
    assert len(a['cells']) == len(at), (version, len(a['cells']))
    assert nearest.max() < NEAR and extra == 0, (nearest.max(), extra)


def test_the_soma_radius_is_its_half_maximum_radius():
    at = cells(side_um=SIDE, n=14)
    a = mf.VERSIONS['blobs'](image(at))
    r = np.array([c['r'] for c in a['cells']]) * UM
    # a Gaussian's half-maximum radius, a little wider where the processes and noise join it
    assert np.median(r) == pytest.approx(SOMA_UM * np.sqrt(2 * np.log(2)), rel=0.15)


def test_the_same_cells_are_found_at_another_pixel_size():
    at = cells(side_um=SIDE, n=14)
    fine = found_um(mf.VERSIONS['blobs'](image(at, um=UM)), UM)
    coarse_um = UM * 1.6
    coarse = found_um(mf.VERSIONS['blobs'](image(at, um=coarse_um)), coarse_um)
    assert len(fine) == len(coarse) == len(at)
    nearest, _ = matched(coarse + 0.5 * coarse_um, at, SOMA_UM)
    assert nearest.max() < NEAR


@pytest.mark.parametrize('turn', ['rot90', 'flip', 'transpose'])
def test_a_turned_image_gives_the_same_cells_turned(turn):
    at = cells(side_um=SIDE, n=14)
    im = image(at)
    n = im['iba1'].shape[0]
    a = found_um(mf.VERSIONS['blobs'](im), 1.0)
    f = {'rot90': np.rot90, 'flip': np.fliplr, 'transpose': np.transpose}[turn]
    b = found_um(mf.VERSIONS['blobs'](turned(im, f)), 1.0)
    # each found place mapped back: rot90 sends (x, y) to (y, n-1-x); fliplr (x, y) to (n-1-x, y); transpose swaps
    back = {'rot90': lambda p: np.column_stack([n - 1 - p[:, 1], p[:, 0]]),
            'flip': lambda p: np.column_stack([n - 1 - p[:, 0], p[:, 1]]),
            'transpose': lambda p: p[:, ::-1]}[turn](b)
    nearest, extra = matched(back, a, 0.5)
    assert len(a) == len(b) and nearest.max() < 0.05 and extra == 0


def test_a_cell_in_a_damaged_area_is_left_out():
    at = cells(side_um=SMALL_UM, n=2)
    im = image(at, side=SMALL_UM)
    x, y = at[0] / UM
    box = [[x - 20, y - 20], [x + 20, y - 20], [x + 20, y + 20], [x - 20, y + 20]]
    whole = mf.VERSIONS['blobs'](im)
    left = mf.VERSIONS['blobs'](im, damaged=[box])
    assert len(left['cells']) == len(whole['cells']) - 1
    assert all(np.hypot(c['x'] - x, c['y'] - y) > 20 for c in left['cells'])


def test_the_bright_version_keeps_a_subset_of_the_blobs():
    at = cells(side_um=SIDE, n=14)
    im = image(at)
    dim = dict(im, iba1=(im['iba1'].astype(float) * 0.25 + 700).astype(np.uint16))
    blobs, bright = (found_um(mf.VERSIONS[k](dim), 1.0) for k in ('blobs', 'bright'))
    assert len(bright) <= len(blobs)
    assert all(np.hypot(*(blobs - p).T).min() < 0.01 for p in bright)


def test_an_image_with_no_pixel_size_says_why_it_cannot_run():
    with pytest.raises(ValueError, match='pixel size'):
        mf.VERSIONS['blobs'](dict(image(cells(side_um=SMALL_UM, n=1), side=SMALL_UM), um=None))


def test_a_flat_image_has_no_cells():
    flat = np.full((200, 200), 900, np.uint16)
    assert mf.VERSIONS['blobs'](dict(dapi=flat, iba1=flat, cd68=flat, um=UM, name='flat'))['cells'] == []


def test_the_answer_is_saved_as_a_model_of_the_study():
    a = mf.VERSIONS['blobs'](image(cells(side_um=SMALL_UM, n=2), side=SMALL_UM))
    run = mf.model(a)
    m = run['model']
    jsonschema.validate(m, SCHEMA)
    assert [c['id'] for c in m['cells']] == [f'c{i + 1}' for i in range(len(a['cells']))] == list(mf.ids(m))
    assert all(not {'checked', 'strength'} & set(c) for c in m['cells']) and 'checked_areas' not in m
    assert run['hints'] == {}, 'the finder measures no probability: its strength is in sigmas'

