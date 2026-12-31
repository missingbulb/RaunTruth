"""req/shell/extractions/save, req/shell/extractions/save-safe, req/shell/extractions/lock, req/shell/extractions/marks-shown,
req/shell/ground-truth/shared, req/shell/analysis/others-model, req/shell/annotate/choice, req/shell/data/drive-access: the saga of one
image's model, in headless Chromium against a stand-in Google (model_to_lock_saga_driver.mjs). Its owner opens the image, runs the
algorithm, fixes the model, saves it and locks it; a colleague's edit is refused while it is locked and saved once it is not, the owner
then asked before saving over it; and locked again, someone signed out looks at it and the study's second manager unlocks and updates it."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: four people at one model, one after another, each finding what the one before did, are the case itself
def test_a_model_from_its_run_to_its_lock(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('model_to_lock_saga_driver.mjs', answers[0], answers[1], str(root), png)
