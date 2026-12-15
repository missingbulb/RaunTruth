"""req/shell/study/reads: a study's opening read asks for every file its settings file names, the index file first, at
most six in flight at once (opening_read_driver.mjs, under Node with no browser)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_opening_read_keeps_six_in_flight():
    run_driver(os.path.join(HERE, 'opening_read_driver.mjs'), timeout=30)
