"""req/shell/load/from, req/shell/load/selector, req/shell/drive/dialog: each study loads from one place; a study loading
from Google Drive picks its image in the Image box's top line; and the Open Image dialog keeps the study's index, listing
from it offline (image_line_driver.mjs, in headless Chromium)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


def test_the_image_line(answers):
    run('image_line_driver.mjs', answers[0], answers[1])
