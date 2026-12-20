"""req/shell/ground-truth/areas: the shell's walk through a study's areas (web/study/analysis/gt_areas.js), for every count its Areas menu
offers, under Node (gt_areas_cases.mjs). No page is involved."""
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


def test_the_walk_through_the_areas():
    r = run_driver(os.path.join(HERE, 'gt_areas_cases.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr

