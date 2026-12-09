"""req/shell/study/request-form, req/setup/add-study: Add my Study, from Study Setup's top bar and the switcher's Submit New Study Request,
walked to the root's study file and the email, in headless Chromium against a stand-in Google (study_request_driver.mjs)."""
import pytest

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_add_my_study_walks_to_the_study_file_and_the_email(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('study_request_driver.mjs', answers[0], answers[1], str(root), timeout=240)
