"""req/shell/study/directory: the switcher lists the studies the release's studies.json names, overlaid with a copy the device
keeps of what each study's own settings file said; the page reads those files on a first visit or when something no longer
matches, as the visitor or by the site's key (study_directory_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_study_directory_is_read_by_the_page_and_kept_on_the_device():
    run_driver(os.path.join(HERE, 'study_directory_driver.mjs'), timeout=120)
