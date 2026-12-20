"""req/shell/drive/previews: a stack's small 3D picture draws a channel coloured by depth in its palette, as the 3D view
paints it, and any other in its own colour, in headless Chromium (stack_picture_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_stack_picture_colours_a_channel_by_depth():
    run_driver(os.path.join(HERE, 'stack_picture_driver.mjs'))
