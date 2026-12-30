"""The thinnest whole path of a study in the sandbox (thin_path_driver.mjs): the frame, its worker, drawings and drags
run in the browser, and what each took is printed; no time gates it."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_thin_path():
    run_driver(os.path.join(HERE, 'thin_path_driver.mjs'))
