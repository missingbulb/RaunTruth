"""The page's kept list (web/base/kept_children.js), which shell.kept lends a study (req/shell/kept-lists): the child of
every key that stays is kept, so its focus survives a redraw, in headless Chromium (kept_children_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_kept_list_keeps_each_staying_child_and_its_focus():
    run_driver(os.path.join(HERE, 'kept_children_driver.mjs'))
