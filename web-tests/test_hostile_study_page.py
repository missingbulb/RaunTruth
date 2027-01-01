"""What a hostile study's panels can ask of the page by messages, sent from the real sandbox (hostile_study_driver.mjs;
req/shell/study/sandbox/messages): nothing of the page it did not watch, no button of the page's pressed, no row or file
the page would not name so, and the page never kept busy by a picture or by what it asks for."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# over 3 s: one page, for every message a panel can turn against it
def test_a_hostile_panel_gets_nothing_of_the_page(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('hostile_study_driver.mjs', answers[0], answers[1], str(root), png)
