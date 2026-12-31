"""What a study in the sandbox draws over the image, on the study page in a real browser, its logic in its own worker
(drawings_driver.mjs; req/shell/study/sandbox/drawings, /drawings/svg, /drawings/mask, /looks, /menu, /picking, /view-changes)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_study_draws_and_the_page_picks_marks_and_refuses(answers, png):
    run('drawings_driver.mjs', answers[0], png, answers[1])
