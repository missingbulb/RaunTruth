"""req/shell/image/address: the study page's address names the image open by its number in the study index, and the common model
loaded on it, on TestStudy in headless Chromium against a stand-in Google (image_address_driver.mjs): choosing an image and
loading its model each add a history entry with no navigation, Back and Forward unload and load them again as the page's own
Unload does, an address opened loads what it names, and an image renamed and moved keeps its address."""
import os

import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


@pytest.fixture(scope='module')
def second(tmp_path_factory):
    """Another grey image, with other squares, so that it has a SHA-256 of its own."""
    a = np.zeros((60, 80), np.uint8)
    a[5:15, 60:75] = 220
    path = str(tmp_path_factory.mktemp('second') / 'other.png')
    Image.fromarray(a).save(path)
    return path


def test_the_address_names_what_is_open(answers, png, second, tmp_path):
    root = tmp_path / 'drive'
    os.makedirs(root)
    run('image_address_driver.mjs', answers[0], answers[1], str(root), png, second, timeout=300)
