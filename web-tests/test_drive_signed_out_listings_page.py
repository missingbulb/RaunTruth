"""req/shell/drive/offline-listing: signing out forgets the Drive listings and study indexes read signed in, and keeps
those the site's key read (drive_signed_out_listings_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_drive_signed_out_listings():
    run_driver(os.path.join(HERE, 'drive_signed_out_listings_driver.mjs'), timeout=60)
