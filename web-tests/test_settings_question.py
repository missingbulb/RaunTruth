"""req/shell/account/settings-carried, req/shell/dropbox/sign-in: one person's settings carried between a Google and a Dropbox account, a
wrong answer spread and undone, in headless Chromium against both fakes (settings_question_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: one wrong answer followed across two computers, each step standing on the ones before it
def test_whose_settings_is_asked_and_a_wrong_answer_undone(answers, png):
    run('settings_question_driver.mjs', answers[0], answers[1])
