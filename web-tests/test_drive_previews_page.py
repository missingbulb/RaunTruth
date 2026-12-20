"""req/shell/drive/previews: a folder's RaunTruth-previews.tiff, made by the page's writer (previews_writer_driver.mjs) from synthetic
ImageJ TIFFs, previews the images it covers in the Google Drive dialog (drive_previews_driver.mjs, in headless Chromium)."""
import json
import os

import numpy as np
import pytest
import tifffile
from PIL import Image
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def write(images, out, old=None, tiffs=None, spacing=None, look=None, study=None):
    """The previews file of the TIFFs in images written to out, as Update previews makes it: {kept, made, depths, pictures, volumes}."""
    r = run_driver(os.path.join(HERE, 'previews_writer_driver.mjs'), str(images), str(out), str(old or '-'), str(tiffs or '-'),
                   str(spacing or '-'), json.dumps(look) if look is not None else '-', study or '-', check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def folder(path):
    """A flat three-channel image, a two-channel stack with a tube crossing its slices, two more TIFFs and a PNG."""
    os.makedirs(path)
    y, x = np.mgrid[0:200, 0:200]
    flat = np.stack([(x * 20).astype(np.uint16), (y * 20).astype(np.uint16), ((x + y) * 10).astype(np.uint16)])
    tifffile.imwrite(os.path.join(path, 'a flat.tif'), flat, imagej=True, metadata={'axes': 'CYX'})
    stack = np.zeros((12, 2, 200, 200), np.uint16)
    for z in range(12):
        stack[z, 0][((x - 30 - 12 * z) ** 2 + (y - 100) ** 2) < 300] = 3000
        stack[z, 1][(abs(x - 150) < 25) & (abs(y - 50) < 25)] = 3000
    tifffile.imwrite(os.path.join(path, 'b stack.tif'), stack, imagej=True, metadata={'axes': 'ZCYX'})
    for name in ('c changed.tif', 'd new.tif'):
        tifffile.imwrite(os.path.join(path, name), flat[:1], imagej=True, metadata={'axes': 'CYX'})
    Image.fromarray(np.full((40, 60, 3), 160, np.uint8)).save(os.path.join(path, 'f covered.png'))


def with_photo(previews, photo):
    """The previews file with a dark picture of the photo added, as files made before photos were left to Drive's own
    small picture carry one."""
    import hashlib
    with tifffile.TiffFile(previews) as t:
        index, pages = json.loads(t.pages[0].description), [p.asarray() for p in t.pages]
    sha = hashlib.sha256(open(photo, 'rb').read()).hexdigest()
    index['images'].append({'name': os.path.basename(photo), 'sha256': sha, 'page': len(pages), 'pages': 3, 'kind': 'flat', 'channels': 3, 'said': []})
    index['images'].sort(key=lambda e: e['name'])
    pages.extend(np.zeros((8, 8), np.uint8) for _ in range(3))
    with tifffile.TiffWriter(previews) as w:
        for i, p in enumerate(pages):
            w.write(p, photometric='rgb' if p.ndim == 3 else 'minisblack', metadata=None, description=json.dumps(index) if i == 0 else None)


def test_previews_keep_the_files_colours(tmp_path):
    """What the file says of each channel is kept, so a study that leaves a channel's colour to the file draws its preview in
    the colour its ImageJ LUT shows it in; red, green and blue in order without LUTs."""
    images = tmp_path / 'images'
    images.mkdir()
    planes = np.zeros((3, 40, 40), np.uint16)
    planes[0, :, :20] = 3000
    ramp = np.arange(256, dtype=np.uint8)
    luts = [np.stack([ramp * 0, ramp, ramp * 0]), np.stack([ramp, ramp * 0, ramp * 0]), np.stack([ramp * 0, ramp * 0, ramp])]
    tifffile.imwrite(images / 'lut.tif', planes, imagej=True, metadata={'axes': 'CYX', 'LUTs': luts, 'mode': 'composite'})
    tifffile.imwrite(images / 'plain.tif', planes, imagej=True, metadata={'axes': 'CYX'})
    import base64
    written = write(images, tmp_path / 'p.tiff')
    lit = {n: np.frombuffer(base64.b64decode(p['rgb']), np.uint8).reshape(p['H'], p['W'], 3)[20, 5] for n, p in written['pictures'].items()}
    # the first channel alone lit: green where its LUT is green, red without one
    assert lit['lut.tif'][1] > 200 and lit['lut.tif'][0] < 50
    assert lit['plain.tif'][0] > 200 and lit['plain.tif'][1] < 50


def test_stack_previews_colour_a_channel_by_depth(tmp_path):
    """A stack's channel the study colours by depth carries its depth palette into the mini-volume, as the 3D view paints it:
    the one its depth names, or, where that names none, one no other channel has; a channel in its colour carries none."""
    images = tmp_path / 'images'
    folder(str(images))
    turbo = write(images, tmp_path / 'a.tiff', look=[{'depth': True}, {'depth': 'turbo'}])['volumes']['b stack.tif']['palettes']
    assert turbo is not None and len(turbo) == 2 and all(p and len(p) == 8 for p in turbo), turbo
    assert turbo[0] != turbo[1], 'a channel whose depth names no palette takes one no other channel has'
    plain = write(images, tmp_path / 'b.tiff', look=[{'colour': '#ff0000', 'depth': None}, {'depth': 'viridis', 'shown': False}])['volumes']['b stack.tif']
    assert plain['channels'] == 1 and plain['palettes'] == [None], plain


def test_drive_previews(tmp_path):
    images = tmp_path / 'images'
    folder(str(images))
    # made before d new.tif joined the folder, and before c changed.tif changed
    os.remove(images / 'd new.tif')
    write(images, tmp_path / 'previews.tiff')
    os.rename(tmp_path / 'previews.tiff', images / 'RaunTruth-previews.tiff')
    tifffile.imwrite(images / 'd new.tif', np.zeros((1, 50, 50), np.uint16), imagej=True, metadata={'axes': 'CYX'})
    with open(images / 'c changed.tif', 'ab') as f:
        f.write(b'\0')
    Image.fromarray(np.full((40, 60, 3), 90, np.uint8)).save(images / 'e photo.jpg')
    with_photo(images / 'RaunTruth-previews.tiff', images / 'e photo.jpg')
    run_driver(os.path.join(HERE, 'drive_previews_driver.mjs'), str(images))
