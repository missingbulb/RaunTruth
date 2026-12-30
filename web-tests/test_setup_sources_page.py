"""req/setup/sources, req/shell/data/folders: Study Setup's Sources where the store fails its reads and saves or another change meets them, in
headless Chromium against a stand-in Google (setup_sources_driver.mjs)."""
import pytest

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_sources_meets_a_store_that_fails_or_changed(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('setup_sources_driver.mjs', answers[0], answers[1], str(root))
