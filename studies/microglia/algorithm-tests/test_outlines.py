"""req/microglia/algorithm/outlines: each version outlines every drawn cell, its soma, nucleus and processes, no two
cells sharing a pixel; a soma with no DAPI nucleus at its centre is no cell; the outline travels in the model as runs,
read back pixel for pixel. On drawn cells only: nothing here measures the outlines' quality on the sections."""
import json
import os
import sys

import jsonschema
import numpy as np
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import masks  # noqa: E402  (found once its folder is on the path)
import microglia_finder as mf  # noqa: E402  (found once its folder is on the path)
from synthetic_microglia import SMALL_UM, PROCESSES, UM, cells, planes  # noqa: E402  (found once its folder is on the path)

SCHEMA = json.load(open(os.path.join(HERE, '..', 'model.schema.json')))
SIDE = 150.0


def image(at, side=SIDE, **kw):
    dapi, iba1, cd68 = planes(at, side_um=side, **kw)
    return dict(dapi=dapi, iba1=iba1, cd68=cd68, um=UM, name='drawn')


def label_of(answer, shape):
    lab = np.zeros(shape, np.int32)
    seen = np.zeros(shape, np.int32)
    for k, c in enumerate(answer['cells']):
        (x0, y0, x1, y1), m = masks.decode(c['mask'])
        lab[y0:y1, x0:x1][m] = k + 1
        seen[y0:y1, x0:x1] += m
    return lab, seen


@pytest.mark.parametrize('seed', [0, 1])
def test_each_cell_is_outlined_with_its_soma_nucleus_and_processes(seed):
    at = cells(side_um=SIDE, n=12, seed=seed)
    im = image(at, seed=seed)
    a = mf.VERSIONS['blobs'](im)
    lab, seen = label_of(a, im['iba1'].shape)
    assert seen.max() == 1, 'two cells share a pixel'
    assert len(a['cells']) == len(at)
    for c in a['cells']:
        k = a['cells'].index(c) + 1
        (x0, y0, x1, y1), m = masks.decode(c['mask'])
        assert lab[int(round(c['y'])), int(round(c['x']))] == k
        nx, ny = c['nucleus']
        assert lab[ny, nx] == k
        # the processes reach out of the soma: the cell spans well beyond a soma's 7 µm
        assert max(x1 - x0, y1 - y0) * UM > 14, (c['id'], x1 - x0, y1 - y0)
    # a neighbour's process that ends beside one of the cell's own may add a piece where the shells begin
    primary = [c['shape']['primary'] for c in a['cells']]
    assert np.median(primary) == PROCESSES and min(primary) >= PROCESSES - 1, primary


def test_a_soma_with_no_nucleus_is_no_cell():
    at = cells(side_um=SMALL_UM, n=1)
    assert mf.VERSIONS['blobs'](image(at, side=SMALL_UM, nuclei=False))['cells'] == []


def test_the_outline_reads_back_pixel_for_pixel():
    rng = np.random.default_rng(3)
    for _ in range(100):
        h, w = rng.integers(1, 12, 2)
        m = rng.random((h, w)) < rng.random()
        box, back = masks.decode(masks.encode([5, 7, 5 + w, 7 + h], m))
        assert box == (5, 7, 5 + w, 7 + h) and (back == m).all()


def test_the_model_keeps_each_outline_and_nucleus_and_is_one_of_the_study():
    a = mf.VERSIONS['blobs'](image(cells(side_um=SMALL_UM, n=2), side=SMALL_UM))
    m = mf.model(a)['model']
    jsonschema.validate(m, SCHEMA)
    assert all(c['mask']['runs'] and c['nucleus'] for c in m['cells'])
    assert all('shape' not in c for c in m['cells'])


def test_the_measure_stage_measures_a_hand_outline():
    at = cells(side_um=SMALL_UM, n=1)
    im = image(at, side=SMALL_UM)
    a = mf.VERSIONS['blobs'](im)
    c = dict(a['cells'][0])
    (x0, y0, x1, y1), m = masks.decode(c['mask'])
    # a hand outline: the finder's, with everything right of the soma's centre erased
    cut = m.copy()
    cut[:, int(c['x']) - x0 + 6:] = False
    got = mf.STAGES['measure'](im, a, cells=[dict(c, mask=masks.encode([x0, y0, x1, y1], cut))])['cells']
    assert [g['id'] for g in got] == [c['id']]
    assert got[0]['shape']['area'] < c['shape']['area']
