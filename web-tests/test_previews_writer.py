"""req/shell/data/update-previews: the page's previews writer (web/study-management/previews_writer.js, under Node by previews_writer_driver.mjs) makes the same
file dev/tools/previews/make_previews.py makes: the same index, pages of the same sizes and nearly the same
pixels; and, given an older file, keeps the previews still valid and makes only the rest."""
import json
import os
import subprocess
import sys

import numpy as np
import pytest
import tifffile

from test_drive_previews_page import folder

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, '..')
from drivers import run_driver
TOOL = os.path.join(REPO, 'dev', 'tools', 'previews', 'make_previews.py')


def write(images, out, old=None, tiffs=None, spacing=None):
    r = run_driver(os.path.join(HERE, 'previews_writer_driver.mjs'), str(images), str(out), str(old or '-'), str(tiffs or '-'),
                   *([str(spacing)] if spacing else []), timeout=120, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def read(path):
    with tifffile.TiffFile(path) as t:
        return json.loads(t.pages[0].description), [p.asarray() for p in t.pages]


def test_the_page_writes_what_the_tool_writes(tmp_path):
    images = tmp_path / 'images'
    folder(str(images))
    big = np.zeros((40, 2, 300, 260), np.uint16)
    big[:, 0, 100:200, 50:90] = np.arange(40)[:, None, None] * 50
    tifffile.imwrite(images / 'e big stack.tif', big, imagej=True, resolution=(1 / 0.55, 1 / 0.55), metadata={'axes': 'ZCYX', 'spacing': 0.5, 'unit': 'um'})
    y, x = np.mgrid[0:300, 0:420]
    wide = np.stack([((x * 7) % 900).astype(np.uint16), ((y * 11) % 700).astype(np.uint16)])
    tifffile.imwrite(images / 'f big flat.tif', wide, imagej=True, metadata={'axes': 'CYX'})
    subprocess.run([sys.executable, TOOL, str(images)], check=True, timeout=120)
    tool_index, tool_pages = read(images / 'RaunTruth-previews.tiff')
    os.rename(images / 'RaunTruth-previews.tiff', tmp_path / 'tool.tiff')
    assert write(images, tmp_path / 'page.tiff')['made'] == [e['name'] for e in tool_index['images']]
    page_index, page_pages = read(tmp_path / 'page.tiff')
    assert page_index == tool_index
    assert [p.shape for p in page_pages] == [p.shape for p in tool_pages]
    for k, (a, b) in enumerate(zip(page_pages, tool_pages)):
        diff = np.abs(a.astype(int) - b.astype(int))
        assert diff.mean() < 1.5 and np.percentile(diff, 99) <= 6, (k, diff.mean(), diff.max())


def test_a_previews_file_of_either_letter_case_is_never_made_a_preview_of(tmp_path):
    """req/shell/data/hidden-files: the folder's own previews file, whatever its letter case, is not one of its images."""
    images = tmp_path / 'images'
    folder(str(images))
    subprocess.run([sys.executable, TOOL, str(images)], check=True, timeout=120)
    assert (images / 'RaunTruth-previews.tiff').exists()
    os.rename(images / 'RaunTruth-previews.tiff', images / 'rauntruth-previews.tiff')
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
    tifffile.imwrite(images / 'z.tif', stack, imagej=True, metadata={'axes': 'ZCYX', 'spacing': 0.5})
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
    stack = np.zeros((20, 1, 300, 520), np.uint16)
    stack[:, 0, 100:200, 50:90] = 3000
    # 0.5 µm pixels, 1 µm apart in the file: 260 µm wide and 20 µm deep
    tifffile.imwrite(images / 'a spaced.tif', stack, imagej=True, resolution=(2, 2), metadata={'axes': 'ZCYX', 'spacing': 1.0, 'unit': 'um'})
    tifffile.imwrite(images / 'b unspaced.tif', stack, imagej=True, resolution=(2, 2), metadata={'axes': 'ZCYX', 'unit': 'um'})
    tifffile.imwrite(images / 'c uncalibrated.tif', stack, imagej=True, metadata={'axes': 'ZCYX'})
    depths = write(images, tmp_path / 'p.tiff', spacing=2.0)['depths']
    wide = 96  # the preview's width in pixels, 520 source pixels across
    assert depths['a spaced.tif'] == pytest.approx(wide * 20 / 260), depths
    assert depths['b unspaced.tif'] == pytest.approx(wide * 40 / 260), depths
    # nothing says how wide its pixels are: its slices as far apart as its pixels are wide
    assert depths['c uncalibrated.tif'] == pytest.approx(wide * 20 / 520), depths


def test_a_stack_from_a_file_that_does_not_say_how_wide_its_pixels_are_is_previewed_anew(tmp_path):
    """req/shell/drive/previews: a previews file made before stacks recorded their pixels' width gives a stack no
    preview, so Update previews makes it again, to scale."""
    images = tmp_path / 'images'
    folder(str(images))
    write(images, tmp_path / 'old.tiff')
    with tifffile.TiffFile(tmp_path / 'old.tiff') as t:
        index, pages = json.loads(t.pages[0].description), [p.asarray() for p in t.pages]
    for e in index['images']:
        e.pop('width', None)
        e.pop('um', None)
    with tifffile.TiffWriter(tmp_path / 'older.tiff') as w:
        for i, p in enumerate(pages):
            w.write(p, photometric='rgb' if p.ndim == 3 else 'minisblack', metadata=None, description=json.dumps(index) if i == 0 else None)
    again = write(images, tmp_path / 'new.tiff', tmp_path / 'older.tiff')
    stacks = sorted(e['name'] for e in index['images'] if e['kind'] == 'stack')
    assert stacks and all(n in again['made'] for n in stacks), again
    assert not any(n in again['kept'] for n in stacks), again
