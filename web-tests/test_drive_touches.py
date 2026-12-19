"""Every request the page's own Drive code makes, told to the log by what it did and the exact item, named as Drive's
answers named it, with no request made for the telling (drive_touches_driver.mjs, under Node with no browser)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_drive_requests_are_told_by_item():
    run_driver(os.path.join(HERE, 'drive_touches_driver.mjs'))
