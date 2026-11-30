"""req/vascular/truth/menu: the tasks' own answers on the view's right-click menu in edit mode, none in view mode (vessel_menu_driver.mjs,
in headless Chromium with a stand-in worker that answers Execute with a model fixture)."""
import json
import os
import sys

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_vessel_menu_page(tmp_path):
    # the build's list of studies, which the switcher reads: made here, not left by another test's build
    sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'dev', 'tools', 'build'))
    import build
    studies = tmp_path / 'studies.json'
    studies.write_text(json.dumps(build.studies(os.path.join(HERE, '..', '..', '..'))))
    run_driver(os.path.join(HERE, 'vessel_menu_driver.mjs'), str(studies), timeout=180)
