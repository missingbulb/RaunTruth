"""req/shell/account/sign-in: a device signing in keeps the settings another device saved to Drive, though the page writes one
as it opens while Drive is slow to answer (settings_sync_driver.mjs, in headless Chromium, against a stand-in Google)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_settings_saved_elsewhere_survive_a_slow_sync():
    run_driver(os.path.join(HERE, 'settings_sync_driver.mjs'), timeout=60)
