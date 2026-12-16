"""An unsupported case (req/checks/unsupported): two devices of one user making their first settings save at once each
make a settings file in Drive (settings_two_devices_driver.mjs, in headless Chromium, against stand-ins for Google's
sign-in and the Drive API)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


@pytest.mark.unsupported(issue=1431, why='two devices of one user making their first settings save at the same moment')
def test_two_devices_first_saves_at_once_make_a_settings_file_each():
    run_driver(os.path.join(HERE, 'settings_two_devices_driver.mjs'), timeout=60)
