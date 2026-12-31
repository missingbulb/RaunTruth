"""req/shell/dropbox, req/shell/load/from: the Image Viewer opening images of Dropbox beside Google Drive's
(dropbox_link_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))

pytestmark = pytest.mark.full


def test_the_viewer_opens_from_dropbox_beside_drive():
    run_driver(os.path.join(HERE, 'dropbox_link_driver.mjs'))
