"""req/shell/data/drive-access, req/shell/data/areas-file: a study's second manager marks an area in the areas file the first's page
made, through Google's picker, in headless Chromium against a stand-in Google (shared_writes_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_second_manager_adds_to_the_areas_file_the_first_made(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('shared_writes_driver.mjs', answers[0], answers[1], str(root), png)
