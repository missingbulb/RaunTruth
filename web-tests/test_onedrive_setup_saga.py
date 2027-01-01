"""req/shell/onedrive, req/shell/onedrive/sharing, req/shell/onedrive/pictures: the saga of a OneDrive study's Study Setup and of asking for a
new one, in headless Chromium against the fakes of Google and Microsoft (onedrive_setup_saga_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: Study Setup of a study in OneDrive through its stages, each step standing on the ones before it
def test_the_setup_of_a_study_kept_in_onedrive(answers):
    run('onedrive_setup_saga_driver.mjs', answers[0], answers[1])
