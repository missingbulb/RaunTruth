"""req/shell/study/settings, req/shell/study/directory, req/shell/study/members, req/shell/study/stage, req/shell/study/article,
req/shell/study/reads, req/shell/channels/rows: a study's settings file in Drive decides what both pages show of the study, and the
Study Directory decides what the switcher lists, in headless Chromium against the Drive fake (study_settings_driver.mjs)."""
import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def folder(path):
    """A study's root holding one small image: what the drivers assert reads the settings file and the directory, not the images."""
    path.mkdir()
    Image.fromarray(np.zeros((20, 20, 3), np.uint8)).save(path / 'c.png')


def test_the_pages_read_a_studys_settings_from_its_file_and_the_switcher_reads_the_directory(answers, png, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('study_settings_driver.mjs', answers[0], str(root), png)


@pytest.mark.unsupported(issue=1422, why="a study renamed elsewhere keeps the name a device last read in its switcher until one of the directory's reads")
def test_a_device_shows_a_study_by_the_name_it_last_read(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('study_list_lag_driver.mjs', answers[0], str(root))
