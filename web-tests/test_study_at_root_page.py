"""req/shell/study/key-and-address, req/shell/study/code-entry: a second root running a shipped study's code, on the study page and
on Study Setup, in headless Chromium against the fakes of Google and Drive (study_at_root_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: each address is a page load of its own, as what an address opens is the case
def test_a_second_root_runs_a_shipped_studys_code(answers):
    run('study_at_root_driver.mjs', answers[0], answers[1])
