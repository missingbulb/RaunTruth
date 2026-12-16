"""req/vascular/model/view and req/shell/study/model-schema: what a run's probability does on the page
(vessel_hints_driver.mjs, in headless Chromium with a stand-in worker that answers Execute with a run of the model
fixture): in Edit Mode it dashes the vessels waiting in the open area and changes nothing outside it, a verdict ending it;
a stored file opened in view mode is drawn the same with or without its history, inflates none of its snapshots, hands
its viewer no probability and no work, and is final by the areas its history checked (req/shell/ground-truth/final)."""
import json
import os
import sys

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_vessel_hints_page(tmp_path):
    # the build's list of studies, which the switcher reads: made here, not left by another test's build
    sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'dev', 'tools', 'build'))
    import build
    studies = tmp_path / 'studies.json'
    studies.write_text(json.dumps(build.studies(os.path.join(HERE, '..', '..', '..'))))
    run_driver(os.path.join(HERE, 'vessel_hints_driver.mjs'), str(studies), timeout=300)
