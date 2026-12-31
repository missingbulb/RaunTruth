"""A study's panels in frames of their own, on the study page (panel_frames_driver.mjs; req/shell/study/sandbox/panels):
each as tall as its content, in the page's theme, under the page's keys, its help and menus the page's to draw, and the
tasks' panel under the open task's row, never loaded again."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# over 3 s: one page walked through every way a panel meets it, and a second for a study that asks what it may not
def test_a_panel_is_a_frame_of_the_page(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('panel_frames_driver.mjs', answers[0], answers[1], str(root), png)
