"""The vessel model's edits and ids, how it is drawn, the review's coverage tube and the Summary's numbers, in the page's own JavaScript (web/model/model.js,
web/model/drawing.js, web/summary-box/summary.js, web/model-view-layer/coverage.js): test_vessel_model_edits.mjs, test_model_shares.mjs, test_model_equivalence.mjs (in parts), test_vessel_drawing.mjs, test_microviewer_coverage.mjs, test_vessel_summary.mjs, test_vessel_networks.mjs, test_gt_actions.mjs and, for the colours of Edit History's ring and of a vessel not yet approved, test_ring_colour.mjs and test_unverified_colour.mjs, run under Node; and how long the Summary's numbers take, test_vessel_speed.mjs, alone."""
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.mark.parametrize('script', ['test_vessel_model_edits.mjs', 'test_model_shares.mjs', 'test_vessel_drawing.mjs', 'test_microviewer_coverage.mjs', 'test_vessel_summary.mjs', 'test_vessel_networks.mjs', 'test_gt_actions.mjs', 'test_ring_colour.mjs', 'test_unverified_colour.mjs'])
def test_model_js(script):
    r = run_driver(os.path.join(HERE, script), timeout=300, check=False)
    assert r.returncode == 0, r.stdout + r.stderr


# the edits' equivalence over 2000 seeded runs, the proof that the model sharing what it does not change gives what it
# gave before; each part plays an eighth of the runs, still past 3 s, as the proof is the runs' number: split so that
# the workers play them side by side and none holds all of them
PARTS = 8


@pytest.mark.parametrize('part', range(PARTS))
def test_model_equivalence(part):
    r = run_driver(os.path.join(HERE, 'test_model_equivalence.mjs'), 2000, f'{part}/{PARTS}', timeout=300, check=False)
    assert r.returncode == 0, r.stdout + r.stderr


@pytest.mark.alone
def test_the_summarys_numbers_take_no_longer_than_their_bounds():
    r = run_driver(os.path.join(HERE, 'test_vessel_speed.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
