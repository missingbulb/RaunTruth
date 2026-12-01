"""req/shell/help: the page explains a control only through its own help box - hovered, rested on, closed by Escape,
shown by a tap, and read to a screen reader as the control's description - on the fixture study in headless Chromium
with a stand-in worker (help_driver.mjs)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


def test_the_page_explains_a_control_only_through_its_help(png, answers):
    run('help_driver.mjs', answers[0], png, answers[1])
