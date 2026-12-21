"""req/shell/popups/placement: every popup, menu and floating panel of every study's page and Study Setup's is placed by
the shell, and opens inside a small window with what opened it at each of its corners, each on the first page that shows
it (popups_driver.mjs, headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_every_popup_opens_inside_the_window():
    run_driver(os.path.join(HERE, 'popups_driver.mjs'))
