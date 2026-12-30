"""req/setup/aspects, req/setup/settings, req/setup/sources, req/setup/results, req/setup/literature, req/setup/promote and what they stand
on: the saga of a study set up, in headless Chromium against a stand-in Google and the GitHub fake (setup_study_saga_driver.mjs). The
study's owner says what it is and how its images show, chooses its looks and tagging, adds folders and takes one out, reads its results and
papers, promotes it until its data is frozen, and moves it back."""
import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


@pytest.fixture
def three(tmp_path):
    """Three grey images the size of the one the stand-in worker answers for, each with a SHA-256 of its own."""
    root = tmp_path / 'drive'
    root.mkdir()
    for i in range(3):
        a = np.zeros((60, 80), np.uint8)
        a[10:20, 10:20] = 200
        a[30:45, 50:70] = 250
        a[i * 5:i * 5 + 3, 0:3] = 90 + i
        Image.fromarray(a).save(root / f'img{i + 1}.png')
    return root


# long: every section of a study's settings, each left as the next one needs it, up to the freeze and back, is the case itself
def test_an_owner_sets_a_study_up_and_takes_it_through_its_stages(answers, three):
    run('setup_study_saga_driver.mjs', answers[0], answers[1], str(three))
