"""req/microglia/truth/tasks, req/microglia/truth/add, req/microglia/truth/keys: the Microglia Finder's ground-truth tasks
in the left bar, one candidate cell at a time, area by area, answered by click or key, a missed cell added by a click,
and the model the walk leaves. Drives web/ in headless Chromium against a stand-in worker whose run finds four of the
drawn image's five somata (truth_tasks_page_driver.mjs)."""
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
# the somata drawn: the four the stand-in finder finds, then the one it misses (in the bottom-left quarter)
FOUND = [(40, 30), (90, 60), (200, 40), (180, 120)]
MISSED = (60, 120)


def drawn(path):
    """A small section: Iba1 somata (the PNG's green) over dim noise, a CD68 punctum (its blue) in two of them, the
    first channel (DAPI, hidden) faint everywhere."""
    rng = np.random.default_rng(3)
    a = (rng.random((H, W, 3)) * 30).astype(np.uint8)
    yy, xx = np.mgrid[:H, :W]
    for x, y in [*FOUND, MISSED]:
        a[..., 1] = np.maximum(a[..., 1], (220 * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * 4.0 ** 2))).astype(np.uint8))
    for x, y in FOUND[:2]:
        a[y - 1:y + 2, x - 1:x + 2, 2] = 200
    Image.fromarray(a).save(path)
    return path


def test_truth_tasks_page(tmp_path):
    sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
    import build
    studies = tmp_path / 'studies.json'
    studies.write_text(json.dumps(build.studies(ROOT)))
    png = drawn(str(tmp_path / 'section.png'))
    cells = [{'id': f'c{k + 1}', 'x': x, 'y': y, 'r': 5, 'checked': False} for k, (x, y) in enumerate(FOUND)]
    run_driver(os.path.join(HERE, 'truth_tasks_page_driver.mjs'), str(studies), png, json.dumps(cells), json.dumps(MISSED), timeout=180)
