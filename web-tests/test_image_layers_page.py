"""req/shell/image/layers, req/shell/image/model-key: the image's layers by kind, their order and which of them show, key 1
included, on the fixture study in headless Chromium against a stand-in Google (image_layers_driver.mjs)."""
import pytest

from test_gt_drive_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_layers_have_kinds_the_shell_shows(answers, png, tmp_path):
    root = tmp_path / 'drive'
    folder(root, png)
    run('image_layers_driver.mjs', answers[0], answers[1], str(root), timeout=180)
