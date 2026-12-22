"""req/shell/memory/no-growth: using the page does not grow its memory, the shell's part of it on TestStudy, each layer on
its own so the whole runs in seconds rather than driving the full page through Pyodide:

  the bridge            web/study/bridge.js in Pyodide under Node, with a stand-in study (memory_bridge_driver.mjs)
  the page              web/ in headless Chromium, with a stand-in worker answering what TestStudy's Python answers:
                        an image opened and run on, and the study left and come back to (memory_page_driver.mjs)

What a study's own Python holds over repeats is the study's own tests'."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_bridge_releases_what_it_hands_out():
    run('memory_bridge_driver.mjs')


@pytest.mark.chromium_only
def test_page_holds_no_more_after_repeats(answers, png):  # noqa: F811  (pytest passes the imported fixtures by their names)
    run('memory_page_driver.mjs', answers[0], png, answers[1])
