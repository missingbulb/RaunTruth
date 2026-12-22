"""req/nor/nodes/remembered: the study's GT actions (web/model/gt_actions.js) on a small hand-built run, under Node."""
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.mark.parametrize('script', ['test_gt_actions.mjs'])
def test_gt_actions(script):
    r = run_driver(os.path.join(HERE, script), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
