"""req/shell/data/roles, req/shell/annotate/no-save, req/shell/extractions/unique-names, req/shell/extractions/marks-shown (an image
whose ground truth is wanted), req/shell/study/early-reads: who may save an image's model on TestStudy, in headless Chromium against
a stand-in Google (gt_drive_driver.mjs): one the store lets only view the folder, an image whose name another shares, and the access,
the roles and the root asked as the network goes, Drive fails or the root is deleted."""
import os

import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def folder(path, image):
    """The study's root: two images, nothing set up."""
    os.makedirs(path)
    Image.open(image).save(path / 'acme.png')
    Image.open(image).rotate(90, expand=True).save(path / 'beta.png')


def test_who_may_save_and_what_a_save_or_an_opening_meets(answers, png, tmp_path):
    root = tmp_path / 'drive'
    folder(root, png)
    run('gt_drive_driver.mjs', answers[0], answers[1], str(root))
