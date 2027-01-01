"""req/shell/dropbox, req/shell/onedrive, req/shell/load/from: the Image Viewer opening images of each storage system
(stores_link_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))

pytestmark = pytest.mark.full


def test_the_viewer_opens_from_each_storage_system():
    run_driver(os.path.join(HERE, 'stores_link_driver.mjs'))
