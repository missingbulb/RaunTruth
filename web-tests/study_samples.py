"""A small drawn sample of each kind of file a study may accept, for the tests that open every study's formats the way a
visitor does (test_every_format_page.py). draw(folder, ext) writes sample<ext> into folder, with whatever else the
format keeps beside it, and returns what the page must show once it opens it: {'name', 'W', 'H', 'Z'}. UNDRAWN names an
extension no drawer can write yet, with why; an extension a study accepts must be in one or the other.

How it works: each drawer writes its format from a small numpy image with PIL, or for cellSens through
cellsens_fixture, which packs the format's bytes by hand.
"""
import os

import numpy as np
from PIL import Image

from cellsens_fixture import write_pair

W, H, Z = 48, 40, 3
UNDRAWN = {}


def _pixels(channels=3):
    y, x = np.mgrid[0:H, 0:W]
    return np.stack([(x * 5) % 256, (y * 6) % 256, ((x + y) * 3) % 256][:channels], -1).astype(np.uint8)


def _flat(fmt, **kw):
    def draw(path):
        Image.fromarray(_pixels()).save(path, fmt, **kw)
        return 1
    return draw


def _tiff(path):
    import tifffile
    stack = np.stack([np.stack([_pixels(1)[..., 0] // (z + 1), _pixels(2)[..., 1]]) for z in range(Z)])
    tifffile.imwrite(path, stack, imagej=True, metadata={'axes': 'ZCYX', 'unit': 'micron'}, resolution=(1, 1))
    return Z


def _heif(path):
    import pillow_heif
    pillow_heif.from_bytes(mode='RGB', size=(W, H), data=_pixels().tobytes()).save(path, quality=90)
    return 1


def _vsi(folder):
    planes = np.stack([np.stack([_pixels(1)[..., 0].astype(np.uint16) * 4 for _ in range(2)]) for _ in range(Z)])
    write_pair(folder, 'sample', planes, um=0.5, zstep=1.0, names=['DAPI', 'Iba1'], colours=[(0, 0, 255), (0, 255, 0)])
    return Z


DRAWERS = {
    '.png': _flat('PNG'), '.jpg': _flat('JPEG', quality=92), '.jpeg': _flat('JPEG', quality=92), '.webp': _flat('WEBP', quality=92),
    '.bmp': _flat('BMP'), '.tif': _tiff, '.tiff': _tiff, '.heic': _heif, '.heif': _heif,
}
# a cellSens image is a pair, its .vsi beside a folder of .ets: drawn apart
FORMATS = sorted([*DRAWERS, '.vsi'])


def draw(folder, ext):
    name = 'sample' + ext
    z = _vsi(folder) if ext == '.vsi' else DRAWERS[ext](os.path.join(folder, name))
    return {'name': name, 'W': W, 'H': H, 'Z': z}


def drawable(ext):
    return ext in FORMATS
