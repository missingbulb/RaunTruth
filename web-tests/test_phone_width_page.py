"""An unsupported case (req/checks/unsupported): in a phone-sized window, which the page does not support
(req/shell/browsers/supported), controls run past its right edge (phone_width_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


@pytest.mark.unsupported(issue=1099, why='a phone-sized window: the page is made for a desktop or laptop computer')
def test_a_phone_sized_window_cuts_controls_off_at_its_right_edge():
    run_driver(os.path.join(HERE, 'phone_width_driver.mjs'))
