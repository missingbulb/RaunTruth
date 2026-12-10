"""req/viewer/image-browser: the Image Viewer's own Drive browser in its Open Image dialog, a pasted link, down and up the folder
tree (image_browser_driver.mjs, in headless Chromium)."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'dev', 'tools', 'build'))
from drivers import run_driver  # noqa: E402

pytestmark = pytest.mark.full


def test_image_browser():
    run_driver(os.path.join(HERE, 'image_browser_driver.mjs'), timeout=120)
