"""req/checks/render-cost: TestStudy's page held to the counts of what its actions redraw, at the usual size and ten
times it (teststudy_render_cost.mjs, render_cost.py), against teststudy_render_counts.json."""
import pytest
from render_cost import holds

pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


def test_teststudy_render_counts(tmp_path):
    holds('teststudy', tmp_path)
