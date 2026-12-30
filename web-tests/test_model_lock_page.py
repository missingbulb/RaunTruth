"""req/shell/extractions/lock, req/shell/drive/outcomes: a lock whose write fails, in headless Chromium against a stand-in Google
(model_lock_driver.mjs): the study file renamed elsewhere, the network or the sign-in gone, the lock stays and the status says why;
and another visit draws the lock this device kept with the recents."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_lock_whose_write_fails_stays_and_another_visit_shows_it(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('model_lock_driver.mjs', answers[0], answers[1], str(root), png)
