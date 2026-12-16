"""req/shell/rendering/no-rebuild: the study switcher, opened while Drive's logo turns, keeps each study's row and icon as
Drive answers, so no icon blinks back to the generic one (study_switcher_icons_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_switcher_keeps_its_rows_and_icons_while_drive_answers():
    run_driver(os.path.join(HERE, 'study_switcher_icons_driver.mjs'), timeout=120)
