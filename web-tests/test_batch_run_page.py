"""req/shell/batch: Batch run… on the study's own page, in headless Chromium against a stand-in Google (batch_run_driver.mjs): offered
only to someone who may save a model in a stage that opens it, its dialog listing the study index's images grouped by tag with the
hidden ones to the owner alone, Run saving a model where an image has none and leaving one that has, Stop ending after the image
under way, and Close and Escape waiting while it runs."""
import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


@pytest.fixture
def three(tmp_path):
    """Three grey images, each with a mark of its own so that each has a SHA-256 of its own."""
    root = tmp_path / 'drive'
    root.mkdir()
    for i in range(3):
        a = np.zeros((60, 80), np.uint8)
        a[10:20, 10:20] = 200
        a[i * 5:i * 5 + 3, 0:3] = 90 + i
        Image.fromarray(a).save(root / f'img{i + 1}.png')
    return root


def test_batch_run_saves_models_for_the_picked_images(answers, three):
    run('batch_run_driver.mjs', answers[0], answers[1], str(three), timeout=300)
