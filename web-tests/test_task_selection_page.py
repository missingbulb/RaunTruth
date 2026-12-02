"""req/shell/ground-truth/selection: while the user annotates, what is selected on the image is the open task's item, on the
fixture study in headless Chromium against a stand-in Google (task_selection_driver.mjs)."""
import pytest

from test_gt_drive_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_pick_on_the_image_is_the_open_tasks_item(answers, png, tmp_path):
    root = tmp_path / 'drive'
    folder(root, png)
    run('task_selection_driver.mjs', answers[0], answers[1], str(root))
