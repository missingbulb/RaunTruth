"""req/shell/dialogs/open-from-button: a popup dialog a button opens grows out of that button
(dialog_motion_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_dialogs_open_from_their_button():
    run_driver(os.path.join(HERE, 'dialog_motion_driver.mjs'), timeout=60)


@pytest.mark.chromium_only
def test_a_pressed_button_is_not_kept_once_gone():
    """The button a dialog would grow out of is let go once its part of the page is replaced (the browser's own
    collection, through Chromium's DevTools; dialog_motion_hold_driver.mjs)."""
    run_driver(os.path.join(HERE, 'dialog_motion_hold_driver.mjs'), timeout=60)
