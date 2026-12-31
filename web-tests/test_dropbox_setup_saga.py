"""req/shell/dropbox, req/shell/dropbox/checksums, req/shell/dropbox/pictures: the saga of a Dropbox study's Study Setup, in headless
Chromium against the fakes of Google and Dropbox (dropbox_setup_saga_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: a study's owner over the whole of its Study Setup, then a second device's visit to what the first one wrote
def test_the_setup_of_a_study_kept_in_dropbox(answers):
    run('dropbox_setup_saga_driver.mjs', answers[0], answers[1])
