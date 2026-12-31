"""req/shell/study/request-form, req/shell/dropbox/sharing: Add my Study for a study kept in Dropbox, in headless Chromium against the
fakes of Google and Dropbox (study_request_dropbox_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: the whole form walked once, its connection, its Fix and its email on the way
def test_a_study_in_dropbox_is_asked_for_by_its_link(answers):
    run('study_request_dropbox_driver.mjs', answers[0], answers[1])
