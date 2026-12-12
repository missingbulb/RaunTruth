"""req/checks/render-cost: TestStudy's page held to the counts of what its actions redraw, at the usual size and ten
times it (teststudy_render_cost.mjs, render_cost.py), against teststudy_render_counts.json."""
import pytest
from render_cost import holds

pytestmark = [pytest.mark.full, pytest.mark.chromium_only, pytest.mark.reached]


# over 3 s: every scenario played on a page of each size, each action let end before the next, and the counts are
# of those plays as they are; fewer or shorter plays would be other counts (render_cost.py)
def test_teststudy_render_counts(tmp_path):
    holds('teststudy', tmp_path)
