"""req/shell/account/settings-apart: the user's settings are saved whatever the study's store answers, and saving a study's
files writes none of them, in headless Chromium against a stand-in Google (settings_apart_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_the_users_settings_and_the_studys_files_are_saved_apart(answers, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('settings_apart_driver.mjs', answers[0], answers[1], str(root))
