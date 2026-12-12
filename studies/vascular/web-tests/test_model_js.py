"""The vessel model's edits and ids, how it is drawn, the review's coverage tube and the Summary's numbers, in the page's own JavaScript (web/model/model.js,
web/model/drawing.js, web/summary-box/summary.js, web/model-view-layer/coverage.js): test_vessel_model_edits.mjs, test_model_shares.mjs, test_model_equivalence.mjs, test_vessel_drawing.mjs, test_microviewer_coverage.mjs, test_vessel_summary.mjs, test_vessel_networks.mjs, test_gt_actions.mjs and, for the colour of Edit History's ring, test_ring_colour.mjs, run under Node; and how long the Summary's numbers take, test_vessel_speed.mjs, alone."""
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.mark.parametrize('script', ['test_vessel_model_edits.mjs', 'test_model_shares.mjs', 'test_model_equivalence.mjs', 'test_vessel_drawing.mjs', 'test_microviewer_coverage.mjs', 'test_vessel_summary.mjs', 'test_vessel_networks.mjs', 'test_gt_actions.mjs', 'test_ring_colour.mjs'])
def test_model_js(script):
    r = run_driver(os.path.join(HERE, script), timeout=300, check=False)
    assert r.returncode == 0, r.stdout + r.stderr


@pytest.mark.alone
def test_the_summarys_numbers_take_no_longer_than_their_bounds():
    r = run_driver(os.path.join(HERE, 'test_vessel_speed.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
