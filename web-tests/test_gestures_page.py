"""req/shell/study/sandbox/gestures: a study's gestures over the image, followed by the page and answered by the study's
logic in the sandbox, in a real browser against a stand-in Google (gestures_driver.mjs)."""
import pytest

from test_gt_drive_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_the_page_follows_a_studys_gestures(answers, png, tmp_path):
    root = tmp_path / 'drive'
    folder(root, png)
    run('gestures_driver.mjs', answers[0], answers[1], str(root))


def test_a_studys_gestures_over_a_stack_in_3d():
    run('gestures3d_driver.mjs')
