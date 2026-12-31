"""req/shell/status-bar/log: the log's button in the status bar and its pill (log_button_driver.mjs, in a headless browser),
and which messages the pill counts."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_log_opens_from_the_status_bar():
    run_driver(os.path.join(HERE, 'log_button_driver.mjs'))
