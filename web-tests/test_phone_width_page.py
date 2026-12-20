"""req/shell/browsers/supported: a phone's width is not supported; what the page does there today, on TestStudy in
headless Chromium with a stand-in worker (phone_width_driver.mjs)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


@pytest.mark.unsupported(issue=1717, why="on a phone 390 px wide the empty viewer's tips and the status bar reach past the screen's edge")
def test_on_a_phone_the_tips_and_status_bar_reach_past_the_edge(answers):
    run('phone_width_driver.mjs', answers[0], answers[1])
