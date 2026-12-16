"""setup/page, setup/aspects, setup/batch: Study Setup, the site page /app/setup, in headless Chromium against a stand-in Google (setup_driver.mjs): its
item in the avatar's menu for those Drive lets write the study's root, the page itself, online only, and the study's own
page keeping nothing of Data Management."""
import numpy as np
import pytest
from PIL import Image

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_study_setup_is_a_page_for_those_who_write_the_root(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('setup_driver.mjs', answers[0], answers[1], str(root))


def test_study_setup_has_a_layout_of_its_own_and_shows_what_it_loads(answers, tmp_path):
    """req/setup/aspects, req/setup/image, req/setup/loading, req/shell/status-bar/calls, req/shell/channels/rows: the stages, the rail of
    four tabs with Study Settings' six sub-tabs nested in it, one column on a narrow window and no viewer; a place emptied while the store is
    read and a late answer dropped; the store's and GitHub's calls in the status bar; the channel rows laid out in any host."""
    root = tmp_path / 'drive'
    folder(root)
    run('setup_layout_driver.mjs', answers[0], answers[1], str(root), timeout=240)


def test_study_setup_lists_the_studys_papers_against_the_repos_summaries(answers, tmp_path):
    """req/setup/literature: the Literature folder listed once when its aspect is chosen, each paper paired with a summary or not, and the
    summaries with no paper."""
    root = tmp_path / 'drive'
    folder(root)
    run('setup_literature_driver.mjs', answers[0], answers[1], str(root), timeout=240)


@pytest.fixture
def three(tmp_path):
    """Three grey images the size of the one the stand-in worker answers for, each with a SHA-256 of its own."""
    root = tmp_path / 'drive'
    root.mkdir()
    for i in range(3):
        a = np.zeros((60, 80), np.uint8)
        a[10:20, 10:20] = 200
        a[30:45, 50:70] = 250
        a[i * 5:i * 5 + 3, 0:3] = 90 + i
        Image.fromarray(a).save(root / f'img{i + 1}.png')
    return root


def test_the_selected_images_are_hidden(answers, three):
    """setup/batch: cards selected as a file list selects them (a click alone, Ctrl, Shift across a folder's heading, checkboxes, a
    folder's checkbox, Select all by the chip), kept across a chip and a rail folder, and Hide and Request a model writing for them."""
    run('setup_batch_driver.mjs', answers[0], answers[1], str(three), timeout=240)


def test_the_owner_promotes_freezes_and_moves_back(answers, three):
    """setup/promote: the stage written into the study file, no image's extractions listed for it, Freeze closing locking and data, a
    move back reopening them, and the main app's Save after the freeze labelled."""
    run('setup_stage_driver.mjs', answers[0], answers[1], str(three), timeout=300)


def test_the_results_are_read_on_a_press_alone_and_listed_one_row_per_image(answers, three):
    """req/setup/results: locked models seeded on two images; before the press nothing of theirs is read; after it, two rows and the totals, the
    CSV the same rows; an image with no locked model, or only the GT and official marks of before, has no row."""
    run('setup_results_driver.mjs', answers[0], answers[1], str(three), timeout=240)


def test_study_setup_reads_the_studys_files_once_as_it_opens(answers, tmp_path):
    """req/setup/open-reads: a returning manager's open reads the root's listing, the settings file and the index file once, shared by
    the page's mount, the sharing check and the index's own check, asks Drive nothing twice and writes nothing."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_open_driver.mjs', answers[0], answers[1], str(root), timeout=240)
