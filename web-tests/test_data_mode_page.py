"""req/shell/data/drive-access, req/shell/data/mode, req/shell/data/folder, req/shell/data/update-previews,
req/shell/data/preview-images: Data Management on TestStudy, in headless Chromium against a stand-in Google
(data_mode_driver.mjs): the strip for a study manager only, the tree with each folder's access, the folder's view and
sums, Update previews, and an image chosen opening nothing; no Request GT and no Analysis Files."""
import json
import os

import numpy as np
import pytest
import tifffile
from PIL import Image

from test_drive_previews_page import with_photo, write
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))


def folder(path):
    """A flat image, a stack, a third image, a photo, and a subfolder with a PNG."""
    os.makedirs(path / 'sub')
    y, x = np.mgrid[0:120, 0:150]
    flat = np.stack([(x * 20).astype(np.uint16), (y * 20).astype(np.uint16), ((x + y) * 10).astype(np.uint16)])
    tifffile.imwrite(path / 'a flat.tif', flat, imagej=True, metadata={'axes': 'CYX'})
    stack = np.zeros((10, 2, 80, 80), np.uint16)
    for z in range(10):
        stack[z, 0, 30:50, 5 + 6 * z:15 + 6 * z] = 3000
    tifffile.imwrite(path / 'b stack.tif', stack, imagej=True, metadata={'axes': 'ZCYX'})
    Image.fromarray(np.stack([x * 1.5, y * 2, x + y], -1).astype(np.uint8)).save(path / 'd photo.jpg')  # a kind the study opens beside TIFFs
    write(path, path.parent / 'previews.tiff')
    os.rename(path.parent / 'previews.tiff', path / 'RaunTruth-previews.tiff')
    with_photo(path / 'RaunTruth-previews.tiff', path / 'd photo.jpg')  # as a previews file made before photos were left to Drive
    with open(path / 'b stack.tif', 'ab') as f:  # changed since its preview was made
        f.write(b'\0')
    tifffile.imwrite(path / 'e plain.tif', flat[1:2], imagej=True, metadata={'axes': 'CYX'})  # made after the previews
    Image.fromarray(np.zeros((20, 20, 3), np.uint8)).save(path / 'sub' / 'c.png')


def test_data_management(answers, tmp_path):
    root = tmp_path / 'drive'
    folder(root)
    out = tmp_path / 'written.tiff'
    run('data_mode_driver.mjs', answers[0], answers[1], str(root), str(out))
    with tifffile.TiffFile(out) as t:
        index = json.loads(t.pages[0].description)
    assert [(e['name'], e['kind']) for e in index['images']] == [('a flat.tif', 'flat'), ('b stack.tif', 'stack'), ('e plain.tif', 'flat')]


def test_write_permission_from_sign_in(answers, tmp_path):
    """A token from before sign-in asked for Drive's per-file permission is renewed asking for it; none, every folder is view
    only and a study's page uploads no model, as it uploads none of an image of this computer (req/shell/extractions/save)."""
    root = tmp_path / 'drive'
    folder(root)
    run('drive_write_permission_driver.mjs', answers[0], answers[1], str(root))


# about 5 s: two opens of the page, each listing answered a round at a time once the page has gone quiet over its frames
def test_the_folders_are_listed_in_parallel_from_what_the_index_names(answers, tmp_path):
    """req/setup/folder-walk: a returning manager's open lists every folder the index names at once, at most six at a time, lists no
    cellSens image's folder the index describes, and asks every folder's access in one batch; at 3 folders and at 15."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('data_walk_driver.mjs', answers[0], answers[1], str(root))


# about 5 s: an open of the page on 20 folders, its listings and previews answered a round at a time once the page has gone quiet
def test_the_walk_and_the_previews_keep_six_in_flight(answers, tmp_path):
    """req/setup/folder-walk: a returning manager's open of 20 folders keeps at most six of its listings and previews downloads in
    flight, and still downloads every previews file once, named in the settings file or found by a listing."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_previews_cap_driver.mjs', answers[0], answers[1], str(root))


def test_a_walk_cut_short_writes_no_index(answers, tmp_path):
    """Past the folders' cap, the index is not written, even once a cellSens pair's folders leave the list."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('data_mode_cut_walk_driver.mjs', answers[0], answers[1], str(root))


# about 25 s: 47 cells, each a change, a hold and the page's own request; one page carries them all, as a page each costs more
def test_the_store_cells_of_data_management(answers, tmp_path):
    """req/checks/store-matrix: each place Images & Models settles a store answer, met by a change behind the page."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('data_cells_driver.mjs', answers[0], answers[1], str(root))
