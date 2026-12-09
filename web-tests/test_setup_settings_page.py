"""setup/settings, setup/settings/view-defaults, setup/settings/models, setup/z-step: Study Settings' Study, Image View Defaults and Models
sub-tabs on TestStudy in headless Chromium against a stand-in Google (setup_settings_driver.mjs): each field written to the settings file in
one write that keeps every other key, the channel control the study page's own, the z-distance, and the counts and labels of the models."""
import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


@pytest.fixture
def three(tmp_path):
    """Three grey images, each with a SHA-256 of its own."""
    root = tmp_path / 'drive'
    root.mkdir()
    for i in range(3):
        a = np.zeros((60, 80), np.uint8)
        a[10:20, 10:20] = 200
        a[30:45, 50:70] = 250
        a[i * 5:i * 5 + 3, 0:3] = 90 + i
        Image.fromarray(a).save(root / f'img{i + 1}.png')
    return root


def test_the_settings_sub_tabs_write_the_settings_file(answers, three):
    run('setup_settings_driver.mjs', answers[0], answers[1], str(three), timeout=300)
