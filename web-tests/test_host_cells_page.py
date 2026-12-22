"""req/checks/host-matrix: each place the shell loads from the package host, nothing of it kept on this device, fails as
the page says once the network goes, the host is down or the host is blocked, and the decoders load again once it
answers (host_cells_driver.mjs, in headless Chromium against the jsDelivr fake with its reach changed)."""
import numpy as np
import pillow_heif
import pytest
from PIL import Image

from cellsens_fixture import write_pair, zipped
from test_study_runs import run

pytestmark = pytest.mark.full


# long: eighteen cells, each claimed on a load the page makes from the host under a change it then shows, are the case itself;
# Python's loads share one device per change, the run asserting nothing of Python is kept there before each
def test_each_load_from_the_package_host_fails_as_the_page_says(tmp_path):
    a = np.repeat(np.repeat(np.random.default_rng(5).integers(0, 256, (6, 8, 3)), 8, 0), 8, 1).astype(np.uint8)
    pillow_heif.from_pillow(Image.fromarray(a)).save(tmp_path / 'photo.heic', quality=-1)
    planes = np.random.default_rng(3).integers(0, 4096, (2, 2, 16, 16)).astype(np.uint16)
    write_pair(str(tmp_path), 'scan', planes, um=0.5, zstep=1.0, names=['DAPI', 'Iba1'], colours=[(0, 0, 255), (255, 0, 255)], compression='j2k')
    (tmp_path / 'scan.zip').write_bytes(zipped(str(tmp_path), 'scan'))
    run('host_cells_driver.mjs', str(tmp_path / 'photo.heic'), str(tmp_path / 'scan.zip'))
