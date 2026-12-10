"""req/setup/algorithm, req/setup/algorithm/history, req/setup/github-facts: Study Setup's Algorithm sub-tab reads the history, the
metrics, the algorithm list and the model format only when first chosen, and shows the scores, the pseudocode and the timeline, in headless
Chromium against a stand-in Google and the GitHub fake (setup_algorithm_driver.mjs)."""
import pytest

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_the_algorithm_sub_tab_shows_scores_pseudocode_and_history(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('setup_algorithm_driver.mjs', answers[0], answers[1], str(root), timeout=240)
