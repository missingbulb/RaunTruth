"""req/checks/render-cost: every study's page, the tests' own study's too, held to the counts of what its actions redraw, at
the usual size and ten times it (its render_cost.mjs, render_cost.py), against its render_counts.json."""
import pytest
from every_study import STUDIES
from render_cost import holds

pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


# over 3 s: every scenario played on a page of each size, each action let end before the next, and the counts are
# of those plays as they are; fewer or shorter plays would be other counts (render_cost.py)
@pytest.mark.parametrize('i', [*STUDIES, 'teststudy'])
def test_an_action_redraws_what_it_changes(i, tmp_path):
    holds(i, tmp_path)
