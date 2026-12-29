"""req/shell/status-bar/disk: the disk's count at start is the page's work, a test's wait for rest covering its reads of
the studies' files (disk_counted_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_disks_count_at_start_is_waited_for():
    run_driver(os.path.join(HERE, 'disk_counted_driver.mjs'))
