"""req/shell/dialogs/focus-kept for the overlay of req/shell/account/sign-in-again: a page opened with the sign-in run out,
its overlay closed by its button's click or its Log Out, leaves the keyboard on a control of the page, not its body
(sign_in_again_focus_driver.mjs, in headless Chromium, against stand-ins for Google's sign-in and Drive)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_signing_back_in_keeps_the_keyboard_on_the_page():
    run_driver(os.path.join(HERE, 'sign_in_again_focus_driver.mjs'))
