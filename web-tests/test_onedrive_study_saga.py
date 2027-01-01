"""req/shell/onedrive, req/shell/onedrive/sign-in: the saga of a study kept in OneDrive, in headless Chromium against the fakes of
Google and Microsoft (onedrive_study_saga_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: a study in OneDrive from signing in to the end of its day, each step standing on the ones before it
def test_a_study_kept_in_onedrive(answers, png):
    run('onedrive_study_saga_driver.mjs', answers[0], answers[1], png)
