"""req/setup/settings, req/setup/promote, req/setup/guess: Study Setup's settings and stage saved where another change or a sign-out meets
them (setup_settings_driver.mjs), and the values filled from the study's images (setup_guess_driver.mjs), on TestStudy in headless Chromium
against a stand-in Google."""
import numpy as np
import pytest
import tifffile

from test_data_mode_page import folder
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_setting_and_a_promotion_meet_another_change(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    run('setup_settings_driver.mjs', answers[0], answers[1], str(root))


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
