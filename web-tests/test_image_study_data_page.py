"""req/shell/data/annotations, with req/shell/data/tags, req/shell/data/damaged, req/shell/data/area-of-interest and req/setup/image's
link: the Image box's tags and Annotations of an image of the study's store, on the tests' own study in headless Chromium against a
stand-in Google (image_study_data_driver.mjs): everyone sees the image's tags and its areas counted, and shows or hides each kind
of area; the study's owner adds and removes the image's own tags and marks and clears its areas, each removal asked first, while
the stage lets the study's data change, and so do its taggers where the study's setting says they mark areas, its tags staying
the owner's; the study page's address naming an image opens it."""
import os

import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def folder(path):
    """The study's root: a Data folder holding four images, each its own grey so that each has an SHA-256 of its own, two of
    them sharing the name gamma once their extensions are dropped."""
    os.makedirs(path / 'Data')
    for k, f in enumerate(('Data/acme.png', 'Data/beta.png', 'Data/gamma.png', 'Data/gamma.tif')):
        Image.fromarray(np.full((64, 64, 3), 40 + 60 * k, np.uint8)).save(path / f)


def test_the_image_box_shows_and_edits_the_images_study_data(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('image_study_data_driver.mjs', answers[0], answers[1], str(root))
