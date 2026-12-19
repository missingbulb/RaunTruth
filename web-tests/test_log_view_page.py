"""req/shell/report/log-view: the page's own log, its usage counts, visits and errors, seen from the avatar's menu
(log_view_driver.mjs, in a headless browser)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_log_is_seen_from_the_menu():
    run_driver(os.path.join(HERE, 'log_view_driver.mjs'))
