"""req/vascular/model/view: how the model is drawn over the image, by each vessel's width on screen, on a real canvas
(overlay_look_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_overlay_look():
    run_driver(os.path.join(HERE, 'overlay_look_driver.mjs'), timeout=120)
