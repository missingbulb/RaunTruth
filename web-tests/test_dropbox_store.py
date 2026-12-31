"""req/shell/dropbox: the page's own Dropbox code on the Dropbox fake, under Node with no browser (dropbox_store_driver.mjs), for what the
store contract's grid does not ask of it."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_study_in_dropbox_is_read_and_written_by_its_owner_its_members_and_who_has_its_link():
    run_driver(os.path.join(HERE, 'dropbox_store_driver.mjs'))
