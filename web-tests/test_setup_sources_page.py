"""req/setup/sources, req/setup/github-facts, req/shell/data/folders: Study Setup's Sources sub-tab lists where the study's things live in
a Google Drive section and a GitHub section, and adds folders to the study and takes them out, in headless Chromium against a stand-in
Google and the GitHub fake (setup_sources_driver.mjs)."""
import pytest

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_the_sources_sub_tab_lists_where_the_study_lives_and_changes_its_folders(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('setup_sources_driver.mjs', answers[0], answers[1], str(root), timeout=240)
