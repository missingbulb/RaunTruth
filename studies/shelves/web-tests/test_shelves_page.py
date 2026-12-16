"""req/shelves/books/find, req/shelves/read/readers, req/shelves/matcher/export, req/shelves/summary, req/shell/summary/mask, req/shelves/truth/task, req/shelves/truth/keys, req/shelves/truth/corner-preview and req/shell/ground-truth/old-stores: the page in
headless Chromium against a stand-in worker and a stand-in Tesseract (shelves_page_driver.mjs)."""
import json
import os
import sys

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..')


# the driver's two halves, run side by side
@pytest.mark.parametrize('half', [1, 2])
def test_shelves_page(tmp_path, half):
    sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
    import build
    studies = tmp_path / 'studies.json'
    studies.write_text(json.dumps(build.studies(ROOT)))
    run_driver(os.path.join(HERE, 'shelves_page_driver.mjs'), str(studies), str(half), timeout=180)
