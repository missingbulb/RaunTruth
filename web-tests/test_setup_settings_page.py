"""setup/settings, setup/settings/view-defaults, setup/settings/tagging: the settings page's About, Article, Image view
defaults and Tagging settings sections on TestStudy in headless Chromium against a stand-in Google (setup_settings_driver.mjs): each field
written to the settings file in one write that keeps every other key, the channel control the study page's own, and the
tagging settings' hover help and preview."""
import numpy as np
import pytest
import tifffile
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


def test_the_settings_sections_write_the_settings_file(answers, three):
    run('setup_settings_driver.mjs', answers[0], answers[1], str(three))


@pytest.fixture
def exports(tmp_path):
    """Images as ImageJ saves them: three stacks, one of another pixel size, and a flat image; beside them, one stating its z-step."""
    root = tmp_path / 'exports'
    root.mkdir()
    lut = lambda *rgb: np.stack([np.arange(256) * k for k in rgb]).astype(np.uint8)

    def save(name, um, z, words, at=root, **more):
        labels = [f'c:{c}/2 z:{k}/{z} - {words}' for k in range(1, z + 1) for c in (1, 2)]
        rng = np.random.default_rng(len(name))
        tifffile.imwrite(at / name, rng.integers(0, 900, (z, 2, 40, 50)).astype(np.uint16), imagej=True, resolution=(1 / um, 1 / um),
                         metadata={'axes': 'ZCYX', 'unit': 'micron', 'LUTs': [lut(1, 0, 0), lut(0, 1, 0)], 'Labels': labels, **more})
    save('s1.tif', 0.55, 3, 'CD31_488_IGG_555_194-1')
    save('s2.tif', 0.55, 3, 'CD31_488_IGG_555_194-2')
    save('s3.tif', 0.2, 3, 'CD31_488_IGG_555_201-7')
    save('flat.tif', 0.55, 1, 'CD31_488_IGG_555_201-8')
    save('stated.tif', 0.55, 3, 'CD31_488_IGG_555_202-1', at=tmp_path, spacing=0.4)
    return root


def test_the_images_give_the_values_nobody_set(answers, exports):
    """setup/guess, setup/z-step: a press fills the channels and the z-distance the study leaves unset from its images' first bytes."""
    run('setup_guess_driver.mjs', answers[0], answers[1], str(exports))
