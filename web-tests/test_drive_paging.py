"""Drive's listings read whole, every page of them: a folder's, a cellSens image's folders, a look by name alone and
in a batch request (drive_paging_driver.mjs, under Node with no browser)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_drive_listings_read_every_page():
    run_driver(os.path.join(HERE, 'drive_paging_driver.mjs'), timeout=30)
