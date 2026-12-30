"""req/shell/image/keys-look and req/shell/image/tips: the look, size and transparency the user sets for the keys over the image, and
the tips' links that open what they name (keys_look_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_keys_look_as_the_user_set_them():
    run_driver(os.path.join(HERE, 'keys_look_driver.mjs'))
