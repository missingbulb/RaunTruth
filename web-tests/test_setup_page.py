"""setup/page, setup/open-reads: Study Setup, the site page /app/setup, in headless Chromium against a stand-in Google (setup_driver.mjs): its
item in the avatar's menu for those Drive lets write the study's root, the page itself, online only, and the study's own
page keeping nothing of Data Management."""
import pytest

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_study_setup_is_a_page_for_those_who_write_the_root(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('setup_driver.mjs', answers[0], answers[1], str(root))


def test_study_setup_reads_the_studys_files_once_as_it_opens(answers, tmp_path):
    """req/setup/open-reads: a returning manager's open reads the root's listing, the settings file and the index file once, shared by
    the page's mount, the sharing check and the index's own check, asks Drive nothing twice and writes nothing."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_open_driver.mjs', answers[0], answers[1], str(root))
