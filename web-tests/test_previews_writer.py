"""req/shell/data/update-previews, req/shell/drive/previews: the page's previews writer (web/study-management/previews_writer.js, under
Node by previews_writer_driver.mjs) makes each image's preview from the image as the viewer opens it, one 8-bit page per channel in the
study's channel order, and the previews are drawn with the study's channel settings; given an older file, it keeps the previews still
valid and makes only the rest."""
import base64
import json
import os

import numpy as np
import pytest
import tifffile

from image_open import open_image
from test_drive_previews_page import folder, write

pytestmark = pytest.mark.full


def picture(written, name):
    p = written['pictures'][name]
    return np.frombuffer(base64.b64decode(p['rgb']), np.uint8).reshape(p['H'], p['W'], 3)


def read(path):
    with tifffile.TiffFile(path) as t:
        return json.loads(t.pages[0].description), [p.asarray() for p in t.pages]


def test_a_preview_is_the_image_as_the_viewer_shows_it(tmp_path):
    """A flat image small enough to keep its size has, per channel, the viewer's own 8-bit plane; a stack's pages are its
    slices' brightest, from the viewer's own 8-bit slices; both on the scale the study's black and white points are set on."""
    images = tmp_path / 'images'
    folder(str(images))
    write(images, tmp_path / 'p.tiff')
    index, pages = read(tmp_path / 'p.tiff')
    flat = next(e for e in index['images'] if e['name'] == 'a flat.tif')
    _, planes, _ = open_image(tmp_path, str(images / 'a flat.tif'))
    assert flat['channels'] == 3 and flat['pages'] == 3
    for c in range(3):
        assert np.array_equal(pages[flat['page'] + c], planes[c]), c
    stack = next(e for e in index['images'] if e['name'] == 'b stack.tif')
    _, _, volume = open_image(tmp_path, str(images / 'b stack.tif'))
    Z, C = stack['volume'][:2]
    assert (Z, C) == (12, 2)
    for z in range(Z):
        for c in range(C):
            # 200 pixels shrunk to 96, each the mean of what it covers
            assert pages[stack['page'] + z * C + c].shape == (96, 96)
            assert abs(pages[stack['page'] + z * C + c].mean() - volume[c, z].mean()) < 1, (z, c)


def test_a_big_preview_is_the_viewers_image_shrunk(tmp_path):
    """A flat image over 256 pixels a side shrinks to 256, each pixel the mean of what it covers; a stack to 96 and at most 24
    slices, each the brightest of its group."""
    images = tmp_path / 'images'
    images.mkdir()
    big = np.zeros((40, 2, 300, 260), np.uint16)
    big[:, 0, 100:200, 50:90] = np.arange(40)[:, None, None] * 50
    tifffile.imwrite(images / 'e big stack.tif', big, imagej=True, resolution=(1 / 0.55, 1 / 0.55), metadata={'axes': 'ZCYX', 'spacing': 0.5, 'unit': 'um'})
    y, x = np.mgrid[0:300, 0:420]
    wide = np.stack([((x * 7) % 900).astype(np.uint16), ((y * 11) % 700).astype(np.uint16)])
    tifffile.imwrite(images / 'f big flat.tif', wide, imagej=True, metadata={'axes': 'CYX'})
    write(images, tmp_path / 'p.tiff')
    index, pages = read(tmp_path / 'p.tiff')
    flat = next(e for e in index['images'] if e['name'] == 'f big flat.tif')
    _, planes, _ = open_image(tmp_path, str(images / 'f big flat.tif'))
    assert pages[flat['page']].shape == (183, 256)
    # the same mean, the shrink keeping every pixel's weight
    for c in range(2):
        assert abs(pages[flat['page'] + c].mean() - planes[c].mean()) < 1, c
    stack = next(e for e in index['images'] if e['name'] == 'e big stack.tif')
    assert stack['volume'] == [24, 2, 96, 83] and stack['slices'] == 40 and stack['width'] == 260
    assert stack['um'] == pytest.approx(0.55) and stack['spacing'] == pytest.approx(0.5)


def test_previews_follow_the_studys_channel_settings(tmp_path):
    """req/shell/drive/previews: a preview is drawn as the viewer draws the image with the study's channel settings: a hidden channel
    not at all, each other in the study's colour (else the file's, else its place's) between its black and white points."""
    images = tmp_path / 'images'
    images.mkdir()
    planes = np.zeros((3, 60, 60), np.uint16)
    planes[0, :, :20] = 3000
    planes[1, :, 20:40] = 3000
    planes[2, :, 40:] = np.linspace(0, 3000, 20, dtype=np.uint16)[None, :]
    tifffile.imwrite(images / 'flat.tif', planes, imagej=True, metadata={'axes': 'CYX'})
    stack = np.zeros((6, 3, 60, 60), np.uint16)
    stack[:, :] = planes[None]
    tifffile.imwrite(images / 'stack.tif', stack, imagej=True, metadata={'axes': 'ZCYX'})
    plain = write(images, tmp_path / 'p.tiff')
    rgb = picture(plain, 'flat.tif')
    # nothing set: every channel shows, in red, green and blue by its place
    assert rgb[30, 10].tolist() == [255, 0, 0] and rgb[30, 30].tolist() == [0, 255, 0] and rgb[30, 59, 2] > 200
    look = [{'shown': False}, {'colour': '#ff00ff'}, {'black': 128, 'white': 255}]
    styled = write(images, tmp_path / 'q.tiff', look=look)
    rgb = picture(styled, 'flat.tif')
    assert rgb[30, 10].tolist() == [0, 0, 0], 'the hidden channel is not drawn'
    assert rgb[30, 30].tolist() == [255, 0, 255], "the study's colour"
    _, opened, _ = open_image(tmp_path, str(images / 'flat.tif'))
    ramp = opened[2, 30, 40:]
    assert rgb[30, 40:, 2][ramp <= 128].max() == 0 and rgb[30, 59, 2] == 255, 'dark at or below the black point, full at the white'
    v = styled['volumes']['stack.tif']
    assert v['channels'] == 2 and v['colours'] == [[1, 0, 1], [0, 0, 1]] and v['windows'] == [[0, 255], [128, 255]], v


def test_previews_keep_the_channels_in_the_files_order(tmp_path):
    """A study's previews hold each image's channels where its file does, as its viewer shows them, whatever the study's
    own page would have of them."""
    study = tmp_path / 'acme'
    (study / 'web' / 'channel-display').mkdir(parents=True)
    (study / 'study.json').write_text('{}')
    (study / 'web' / 'acme.js').write_text('export const parts = { "channel-display": await import("./channel-display/display.js") };\n')
    (study / 'web' / 'channel-display' / 'display.js').write_text(
        'export function mount() { return { order: (im) => (im.channels.length === 2 ? [1, 0] : []) }; }\n')
    images = tmp_path / 'images'
    images.mkdir()
    stack = np.zeros((4, 2, 40, 40), np.uint16)
    stack[:, 0, :, :20] = 3000
    tifffile.imwrite(images / 'two.tif', stack, imagej=True, metadata={'axes': 'ZCYX'})
    write(images, tmp_path / 'p.tiff', study=str(study))
    index, pages = read(tmp_path / 'p.tiff')
    first = pages[index['images'][0]['page']]
    assert first[:, :10].mean() > 200 and first[:, 30:].mean() < 10, "the file's first channel is the preview's first"


@pytest.mark.parametrize('version', [1, 2])
def test_an_older_previews_file_gives_no_previews(tmp_path, version):
    """A previews file of before previews were kept per channel (1), or in the file's order (2), gives no image a preview, so
    Update previews makes them all again."""
    images = tmp_path / 'images'
    folder(str(images))
    write(images, tmp_path / 'old.tiff')
    index, pages = read(tmp_path / 'old.tiff')
    index['version'] = version
    with tifffile.TiffWriter(tmp_path / 'older.tiff') as w:
        for i, p in enumerate(pages):
            w.write(p, photometric='minisblack', metadata=None, description=json.dumps(index) if i == 0 else None)
    again = write(images, tmp_path / 'new.tiff', tmp_path / 'older.tiff')
    assert again['kept'] == [] and again['made'] == ['a flat.tif', 'b stack.tif', 'c changed.tif', 'd new.tif'], again


def test_a_previews_file_of_either_letter_case_is_never_made_a_preview_of(tmp_path):
    """req/shell/data/hidden-files: the folder's own previews file, whatever its letter case, is not one of its images."""
    images = tmp_path / 'images'
    folder(str(images))
    write(images, images / 'rauntruth-previews.tiff')
    names = write(images, tmp_path / 'page.tiff')['made']
    assert names == ['a flat.tif', 'b stack.tif', 'c changed.tif', 'd new.tif']


def test_it_keeps_the_previews_still_valid(tmp_path):
    images = tmp_path / 'images'
    folder(str(images))
    first = write(images, tmp_path / 'old.tiff')['made']
    with open(images / 'c changed.tif', 'ab') as f:
        f.write(b'\0')
    again = write(images, tmp_path / 'new.tiff', tmp_path / 'old.tiff')
    assert {k: again[k] for k in ('kept', 'made')} == {'kept': ['a flat.tif', 'b stack.tif', 'd new.tif'], 'made': ['c changed.tif']}, again
    old_index, old_pages = read(tmp_path / 'old.tiff')
    new_index, new_pages = read(tmp_path / 'new.tiff')
    assert [e['name'] for e in new_index['images']] == first
    for e in new_index['images']:
        if e['name'] == 'c changed.tif':
            continue
        o = next(x for x in old_index['images'] if x['name'] == e['name'])
        for i in range(e['pages']):
            assert np.array_equal(new_pages[e['page'] + i], old_pages[o['page'] + i])


def test_a_stacks_preview_opens_in_3d(tmp_path):
    """req/shell/data/preview-images: the TIFF Data Management writes for a stack's preview opens in the page's own reader
    as a stack: its mini-volume's slices and channels, the slice spacing scaled to them."""
    images, tiffs = tmp_path / 'images', tmp_path / 'tiffs'
    images.mkdir()
    tiffs.mkdir()
    stack = np.zeros((40, 2, 300, 260), np.uint16)
    stack[:, 0, 100:200, 50:90] = 3000
    tifffile.imwrite(images / 'z.tif', stack, imagej=True, metadata={'axes': 'ZCYX', 'spacing': 0.5, 'unit': 'um'})
    write(images, tmp_path / 'p.tiff', tiffs=tiffs)
    from image_open import open_image
    meta, _, _ = open_image(tmp_path, str(tiffs / 'z.preview.tif'))
    assert (meta['Z'], meta['W'], meta['H']) == (24, 83, 96), meta
    assert meta['spacing'] == pytest.approx(0.5 * 40 / 24), meta


def test_a_stacks_preview_is_as_deep_as_its_slices_are_apart(tmp_path):
    """req/shell/drive/previews: a stack's mini-volume is drawn as deep, for its width, as the stack is: its slices'
    spacing over its pixels' width, the file's spacing first and the study's when the file gives none."""
    images = tmp_path / 'images'
    images.mkdir()
    stack = np.zeros((5, 1, 20, 520), np.uint16)
    stack[:, 0, 5:15, 50:90] = 3000
    # 0.5 µm pixels, 1 µm apart in the file: 260 µm wide and 5 µm deep
    tifffile.imwrite(images / 'a spaced.tif', stack, imagej=True, resolution=(2, 2), metadata={'axes': 'ZCYX', 'spacing': 1.0, 'unit': 'um'})
    tifffile.imwrite(images / 'b unspaced.tif', stack, imagej=True, resolution=(2, 2), metadata={'axes': 'ZCYX', 'unit': 'um'})
    tifffile.imwrite(images / 'c uncalibrated.tif', stack, imagej=True, metadata={'axes': 'ZCYX'})
    depths = write(images, tmp_path / 'p.tiff', spacing=2.0)['depths']
    wide = 96  # the preview's width in pixels, 520 source pixels across
    assert depths['a spaced.tif'] == pytest.approx(wide * 5 / 260), depths
    assert depths['b unspaced.tif'] == pytest.approx(wide * 10 / 260), depths
    # nothing says how wide its pixels are: its slices as far apart as its pixels are wide
    assert depths['c uncalibrated.tif'] == pytest.approx(wide * 5 / 520), depths
