"""req/shell/offline/per-study, req/shell/status-bar/calls: Prepare for Offline shows each download's progress, in the popup's
rows and the line below them and in the status bar (offline_progress_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_offline_download_progress():
    run_driver(os.path.join(HERE, 'offline_progress_driver.mjs'), timeout=120)
