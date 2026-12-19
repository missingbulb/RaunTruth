"""req/setup/settings/looks: a study's declared colours and widths over the image, and those its settings file changes, are the study
page's CSS properties, in headless Chromium against the Drive fake (study_looks_driver.mjs)."""
import pytest

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_the_study_page_draws_each_look_as_declared_or_as_the_settings_file_changes_it(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('study_looks_driver.mjs', answers[0], str(root))
