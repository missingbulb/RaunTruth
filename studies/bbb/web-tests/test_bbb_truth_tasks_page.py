"""req/bbb/truth/tasks, req/bbb/truth/add, req/bbb/truth/keys, req/bbb/truth/summary: the BBB Leakage study's
ground-truth tasks in the left bar, one fragment at a time, area by area, answered by click or key, a missed vessel added
by a click or the right-click menu, the summary's endpoints and the run's maps, all drawn by the study's code in the
sandbox. Drives web/ in headless Chromium against a stand-in worker whose run gives four fragments over a drawn image
(truth_tasks_page_driver.mjs)."""
import base64
import json
import os
import sys

import numpy as np
import pytest
from drivers import run_driver
from PIL import Image

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..')
W, H = 240, 160
# the fragments the stand-in gives: (x, y, small); the second, in the first area, small
FRAGMENTS = [(40, 30, False), (90, 60, True), (200, 40, False), (180, 120, False)]
# what the stand-in measured: the outside empty, so its numbers are missing with their flag
METRICS = {'primary': {'igg_positive_pct_inside': 49.446, 'igg_positive_pct_outside': None, 'igg_mean_inside': 286.08, 'igg_mean_outside': None},
           'secondary': {'cd31_pct': 3.5, 'vascular_pct': 3.6, 'leakage_burden_pct': None, 'outside_inside_ratio': None},
           'compartments': {'vascular': {'voxels': 1000, 'volume_um3': None}, 'extravascular': {'voxels': 0, 'volume_um3': None}},
           'qc': ['z-step unknown: volumes are not given; fractions and means are', 'extravascular: empty compartment']}


def drawn(path):
    """A small flat image standing in for a stack's projection: a CD31 ring (the PNG's green) at each fragment, IgG (its
    blue, the third channel) faint everywhere, DAPI (its red, hidden) faint."""
    rng = np.random.default_rng(3)
    a = (rng.random((H, W, 3)) * 30).astype(np.uint8)
    yy, xx = np.mgrid[:H, :W]
    for x, y, _ in FRAGMENTS:
        a[..., 1] = np.maximum(a[..., 1], (np.abs(np.hypot(xx - x, yy - y) - 5) < 1.2) * 200).astype(np.uint8)
    Image.fromarray(a).save(path)
    return path


def maps():
    """The run's four maps, each the image's size, one after the other: V a square by the first fragment, IgG positive in
    one column inside it and one outside."""
    v, inside, outside = (np.zeros((H, W), np.uint8) for _ in range(3))
    v[20:41, 20:41] = 1
    inside[30, 30] = 2
    outside[100, 200] = 3
    return {'w': W, 'h': H, 'bytes': base64.b64encode(b''.join(a.tobytes() for a in (v, v, inside, outside))).decode()}


def test_truth_tasks_page(tmp_path):
    sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
    import build
    studies = tmp_path / 'studies.json'
    studies.write_text(json.dumps(build.studies(ROOT)))
    png = drawn(str(tmp_path / 'drawn.png'))
    written = tmp_path / 'maps.json'
    written.write_text(json.dumps(maps()))
    fragments = [{'id': f'f{k + 1}', 'x': x, 'y': y, 'z': 3, 'box': [x - 5, y - 5, 0, x + 6, y + 6, 6], 'voxels': 300, 'small': u}
                 for k, (x, y, u) in enumerate(FRAGMENTS)]
    run_driver(os.path.join(HERE, 'truth_tasks_page_driver.mjs'), str(studies), png, json.dumps(fragments), json.dumps(METRICS), str(written))
