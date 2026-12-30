"""req/shell/dropbox, req/shell/dropbox/connection: the saga of a study kept in Dropbox, in headless Chromium against the fakes of
Google and Dropbox (dropbox_study_saga_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: a study in Dropbox from connecting to disconnecting, each step standing on the ones before it
def test_a_study_kept_in_dropbox(answers, png):
    run('dropbox_study_saga_driver.mjs', answers[0], answers[1], png)
