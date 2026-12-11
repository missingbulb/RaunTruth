"""req/shell/popups/placement: every popup, menu and floating panel of every study's page and Study Setup's is placed by
the shell, and opens inside a small window with what opened it at each of its corners (popups_driver.mjs, headless
Chromium). The popups are opened in shards side by side, one browser each."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
SHARDS = 4


@pytest.mark.parametrize('shard', range(SHARDS))
def test_every_popup_opens_inside_the_window(shard):
    run_driver(os.path.join(HERE, 'popups_driver.mjs'), f'{shard}/{SHARDS}', timeout=240)
