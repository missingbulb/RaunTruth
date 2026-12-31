"""The vessel model's edits and ids, how it is drawn, the review's coverage tube and the Summary's numbers, in the page's own JavaScript (web/model/model.js,
web/model/drawing.js, web/summary-box/summary.js, web/model/coverage.js): test_vessel_model_edits.mjs, test_model_shares.mjs, test_vessel_drawing.mjs, test_microviewer_coverage.mjs, test_vessel_summary.mjs, test_vessel_networks.mjs, test_gt_actions.mjs run under Node; how much of the model the Summary's numbers read, test_summary_work.mjs; what the right-click menu lists, test_vessel_menu.mjs; the walk through the tasks, test_vessel_walk.mjs; and what the gestures over the vessels come to, test_vessel_drags.mjs."""
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.mark.parametrize('script', ['test_vessel_model_edits.mjs', 'test_model_shares.mjs', 'test_vessel_drawing.mjs', 'test_microviewer_coverage.mjs', 'test_vessel_summary.mjs', 'test_vessel_networks.mjs', 'test_gt_actions.mjs', 'test_summary_work.mjs', 'test_vessel_menu.mjs', 'test_vessel_walk.mjs', 'test_vessel_drags.mjs'])
def test_model_js(script):
    r = run_driver(os.path.join(HERE, script), check=False)
    assert r.returncode == 0, r.stdout + r.stderr

