"""req/shell/account/sign-in: the settings the page writes by itself (the version last seen, the images opened lately) wait
for the user's next save, in headless Chromium against a stand-in Google (settings_noted_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_settings_the_page_writes_by_itself_wait_for_the_users_next_save(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('settings_noted_driver.mjs', answers[0], answers[1], str(root), png)
