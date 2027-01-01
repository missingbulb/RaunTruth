"""The Dropbox fake's own behaviour (fake_dropbox_driver.mjs, under Node with no browser): who reaches an item and by which
way, writes made from a file's rev, listings in parts, refusals, and the window's code traded for a token. A page test leans on
each as it leans on Dropbox."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_fake_dropbox_answers_as_its_documents_say():
    run_driver(os.path.join(HERE, 'fake_dropbox_driver.mjs'))
