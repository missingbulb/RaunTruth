"""req/shell/report/action-log: the log's costs and promises, on the log itself (client_log_driver.mjs, in a headless browser)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_log_keeps_to_its_budget_and_its_days():
    run_driver(os.path.join(HERE, 'client_log_driver.mjs'))

