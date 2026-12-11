"""req/nor/candidates/derived-not-mirrored, req/nor/truth/order: what the page lists and draws of a model, and the walk through
it (web/model/candidates.js, web/model/walk.js), computed from the model alone and equal to what the page kept beside it
before, run under Node."""
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.mark.parametrize('script', ['test_candidates.mjs', 'test_walk.mjs', 'test_mirrors_equal.mjs'])
def test_model(script):
    r = run_driver(os.path.join(HERE, script), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
