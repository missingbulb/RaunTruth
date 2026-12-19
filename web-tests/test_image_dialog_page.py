"""req/shell/drive/dialog, req/shell/load/study-images: Open Image lists the study index by its tags, with filter chips, one flat
list by name, never grouped, the index read afresh on each open, a file named with markup shown as its name
(req/shell/rendering/outside-text), and a notice for a study with no index (image_dialog_driver.mjs,
in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_image_dialog_by_tags():
    run_driver(os.path.join(HERE, 'image_dialog_driver.mjs'))
