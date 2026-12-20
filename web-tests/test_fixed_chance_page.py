"""req/checks/fixed-chance: the page's chance is fixed in a page test, on TestStudy in headless Chromium with a stand-in
worker (fixed_chance_driver.mjs)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


def test_what_the_page_picks_at_random_is_the_same_on_every_fresh_device(answers):
    run('fixed_chance_driver.mjs', answers[0], answers[1])
