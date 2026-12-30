"""req/shell/image/channel-keys: each channel of the image on its number key (channel_keys_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_each_channel_shows_and_hides_on_its_number():
    run_driver(os.path.join(HERE, 'channel_keys_driver.mjs'))
