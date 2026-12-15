"""req/shell/extractions/lock: a lock set after a page read the study file, in headless Chromium against a stand-in Google
(model_lock_stale_driver.mjs): an upload reads the study file afresh, one download, and takes the stage from it; the owner's
lock records the model's SHA-256; and a page opened before a lock, pressed by the owner or one of before with no SHA-256,
uploads nothing over the locked model."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_lock_set_after_the_page_read_the_study_file_refuses_its_upload(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('model_lock_stale_driver.mjs', answers[0], answers[1], str(root), png, timeout=300)
