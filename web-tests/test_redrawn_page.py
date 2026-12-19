"""The page's redraw (web/base/redrawn.js, req/shell/rendering/no-rebuild): a part drawn again from new nodes or markup
keeps what stands the same and changes only what differs, and takes only markup html made
(req/shell/rendering/outside-text; redrawn_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_redraw_keeps_what_stands_the_same_and_changes_only_what_differs():
    run_driver(os.path.join(HERE, 'redrawn_driver.mjs'))
