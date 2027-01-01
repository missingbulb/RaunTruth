"""req/shell/study/own-list: a study removed from the person's list by its row's ×, in the switcher of both pages, asked about
first and gone on their other devices too (study_removal_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_study_removed_from_the_list_is_gone_on_every_device_until_opened_again():
    run_driver(os.path.join(HERE, 'study_removal_driver.mjs'))
