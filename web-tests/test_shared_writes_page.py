"""req/shell/data/drive-access: two managers of one study each change what the other's page made, in headless Chromium against a
stand-in Google (shared_writes_driver.mjs): the second unlocks the model the first locked, in the study file the first's page made,
and updates the image's model the first's page saved."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: two people's visits, each signing in, opening the image and writing Drive, are the case itself
def test_a_second_manager_changes_the_files_the_first_made(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('shared_writes_driver.mjs', answers[0], answers[1], str(root), png, timeout=300)
