"""req/shell/data/hidden-tags: the study page never shows or uses a hidden tag, on the tests' own study in headless Chromium
against a stand-in Google (hidden_tags_driver.mjs): to the study's owner and to someone signed out, Open Image's list and chips,
the Image box, Batch run's list, every text, hover help and label and what the page keeps carry none, a hide rule naming one
hides nothing, a group key of before groups nothing, and a tag the owner adds keeps every hidden tag in the index file."""
import os

import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def folder(path):
    """The study's root: a Data folder holding two images, each its own grey."""
    os.makedirs(path / 'Data')
    for k, f in enumerate(('Data/acme.png', 'Data/beta.png')):
        Image.fromarray(np.full((64, 64, 3), 40 + 60 * k, np.uint8)).save(path / f)


def test_the_study_page_never_shows_or_uses_a_hidden_tag(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('hidden_tags_driver.mjs', answers[0], answers[1], str(root))
