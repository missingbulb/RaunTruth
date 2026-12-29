"""req/shell/waiting/slow-computers: the page is kind to slow computers: a button whose action takes a while is held until it is
done, and a popup on a computer low on memory asks to close other tabs; on TestStudy in headless Chromium, with a stand-in
worker answering when the test lets it (slow_computer_driver.mjs)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


# about 4 s: the memory a computer reports, what it kept and a study still coming in are each read once, as a page opens
def test_slow_buttons_are_held_and_low_memory_is_flagged(png, answers):
    run('slow_computer_driver.mjs', answers[0], png, answers[1])
