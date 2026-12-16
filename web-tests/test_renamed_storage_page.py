"""req/shell/storage/keys-keep-names: what a device kept under the shell's earlier names is under the site's own once
the page opens, and a user's Drive settings under an earlier name are theirs (renamed_storage_driver.mjs, in headless
Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_what_a_device_kept_under_an_earlier_name_is_kept():
    run_driver(os.path.join(HERE, 'renamed_storage_driver.mjs'))
