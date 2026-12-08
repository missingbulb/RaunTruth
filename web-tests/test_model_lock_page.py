"""req/shell/extractions/lock: the study's owner locks an image's model beside Update Common Model, in headless Chromium against a
stand-in Google (model_lock_driver.mjs): the study file's marks naming the model and the owner, Update Common Model disabled while
it is locked, someone else seeing the lock disabled only where the model is locked and Load Common Model's badge showing it, and a GT
or official mark of before locking nothing."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_the_owner_locks_and_unlocks_an_images_model(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('model_lock_driver.mjs', answers[0], answers[1], str(root), png, timeout=300)
