"""req/shelves/books/open and req/shelves/books/find: the study's Python opens any single 2D photo as RGB, finds books as
four corners clockwise from the top left, and straightens a book's corners into an upright crop. What the finder finds
on a real shelf is scored against ground truth, not here.

How it works: it lists the study's Python folders to hold that each module the finder imports is the study's own or
one its study.json names.
"""
import json
import os
import sys

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm'))
import books
import shelves


def photo():
    """A shelf drawn as stripes: a dark board across the bottom, books as coloured vertical bands above it, each with a
    title's bright marks down its middle."""
    rng = np.random.default_rng(3)
    a = np.full((240, 320, 3), 200, np.uint8)
    a[220:232] = 60
    x = 10
    while x < 300:
        w = int(rng.integers(14, 30))
        top = 60 + int(rng.integers(0, 40))
        a[top:220, x:x + w - 2] = rng.integers(20, 180, 3)
        for y in range(top + 15, 205, 14):
            a[y:y + 7, x + w // 3:x + w - 2 - w // 3] = 240
        x += w
    return a


@pytest.mark.parametrize('ext', ['.png', '.jpg', '.webp', '.bmp', '.tif'])
def test_every_single_2d_format_opens_as_rgb(tmp_path, ext):
    path = tmp_path / ('shelf' + ext)
    Image.fromarray(photo()).save(path)
    assert shelves.read(str(path)).shape == (240, 320, 3)


def test_an_iphone_heic_opens_as_rgb(tmp_path):
    import pillow_heif
    pillow_heif.from_pillow(Image.fromarray(photo())).save(tmp_path / 'shelf.heic', quality=-1)
    rgb = shelves.read(str(tmp_path / 'shelf.heic'))
    assert rgb.shape == (240, 320, 3) and np.abs(rgb.astype(int) - photo()).mean() < 8


def test_a_grey_16_bit_tiff_is_stretched_to_grey(tmp_path):
    a = np.linspace(1000, 3000, 320 * 240).reshape(240, 320).astype(np.uint16)
    Image.fromarray(a).save(tmp_path / 'grey.tif')
    rgb = shelves.read(str(tmp_path / 'grey.tif'))
    assert rgb.shape == (240, 320, 3) and rgb.min() == 0 and rgb.max() == 255 and (rgb[..., 0] == rgb[..., 2]).all()


def test_a_photo_is_turned_as_the_camera_was_held(tmp_path):
    im = Image.fromarray(photo())
    exif = im.getexif()
    exif[0x0112] = 6  # turned a quarter clockwise to view
    im.save(tmp_path / 'held.jpg', exif=exif)
    assert shelves.read(str(tmp_path / 'held.jpg')).shape == (320, 240, 3)
    im.save(tmp_path / 'level.jpg')
    assert shelves.read(str(tmp_path / 'level.jpg')).shape == (240, 320, 3)


def test_the_finder_gives_four_corners_clockwise_inside_the_photo_and_a_view():
    a = photo()
    found = books.find(a)
    assert len(found) >= 5, found
    for b in found:
        c = np.array(b['corners'])
        assert c.shape == (4, 2) and b['view'] in ('spine', 'cover')
        assert (c >= 0).all() and (c[:, 0] <= a.shape[1]).all() and (c[:, 1] <= a.shape[0]).all()
        # clockwise in image coordinates (y down): a positive shoelace sum
        area = sum(c[i][0] * c[(i + 1) % 4][1] - c[(i + 1) % 4][0] * c[i][1] for i in range(4))
        assert area > 0, c
    assert books.find(a) == found, 'the same photo finds the same books'


def test_straightening_an_upright_box_is_the_photo_cut_out():
    a = photo()
    crop = books.straighten(a, [[40, 50], [90, 50], [90, 200], [40, 200]])
    assert crop.shape == (150, 50, 4) and (crop[..., 3] == 255).all()
    assert np.array_equal(crop[..., :3], a[50:200, 40:90])


def test_a_box_reaching_past_the_photo_is_black_beyond_its_edge():
    """A book cut off by the photo's edge keeps four corners, the ones the camera missed outside the photo."""
    a = photo()
    crop = books.straighten(a, [[-30, 50], [40, 50], [40, 200], [-30, 200]])
    assert crop.shape == (150, 70, 4)
    assert np.array_equal(crop[:, 30:, :3], a[50:200, 0:40]) and (crop[:, :30, :3] == 0).all()


def test_straightening_a_tilted_box_sets_it_upright():
    """A bright bar drawn tilted comes out of the straightening as an upright bar filling the crop."""
    a = np.zeros((300, 300, 3), np.uint8)
    yy, xx = np.mgrid[0:300, 0:300]
    t = np.deg2rad(20)
    u, v = (xx - 150) * np.cos(t) + (yy - 150) * np.sin(t), -(xx - 150) * np.sin(t) + (yy - 150) * np.cos(t)
    a[(abs(u) < 20) & (abs(v) < 100)] = 255
    corners = [[150 + du * np.cos(t) - dv * np.sin(t), 150 + du * np.sin(t) + dv * np.cos(t)] for du, dv in ((-20, -100), (20, -100), (20, 100), (-20, 100))]
    crop = books.straighten(a, corners)
    assert abs(crop.shape[0] - 200) <= 1 and abs(crop.shape[1] - 40) <= 1
    assert crop[2:-2, 2:-2, 0].min() > 200, 'the bar fills the straightened crop'


def test_the_finder_runs_on_only_the_packages_the_page_installs():
    """The page's Pyodide installs only study.json's packages: every module the study's Python imports, at its top or
    inside a function, is of one of them or of Python itself."""
    import ast
    import importlib.metadata
    import re
    norm = lambda n: re.sub(r'[-_.]+', '-', n).lower()
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, os.path.join(here, '..', '..', '..', 'lab'))
    import study_layout  # the lab's, which knows where a study keeps its Python
    py = study_layout.read(os.path.join(here, '..'))['python']
    allowed = {norm(p) for p in py['packages']}
    owners = importlib.metadata.packages_distributions()
    own = {f[:-3] for d in py['paths'] for f in os.listdir(os.path.join(here, '..', d)) if f.endswith('.py')}
    imported = set()
    for d in py['paths']:
        for f in os.listdir(os.path.join(here, '..', d)):
            if f.endswith('.py'):
                with open(os.path.join(here, '..', d, f)) as src:
                    for n in ast.walk(ast.parse(src.read())):
                        if isinstance(n, ast.Import):
                            imported |= {a.name.split('.')[0] for a in n.names}
                        elif isinstance(n, ast.ImportFrom) and not n.level:
                            imported.add(n.module.split('.')[0])
    missing = sorted(m for m in imported - own if m in owners and not any(norm(d) in allowed for d in owners[m]))
    assert not missing, f'the page has no {missing}'


def quad(x0, x1, y0, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def test_no_box_lies_over_another_and_a_book_s_two_halves_are_one():
    """req/shelves/books/find (2026-11-10): two boxes stacked over one book, overlapping each other alone, are boxed as
    one from the top of the upper to the foot of the lower; of boxes overlapping otherwise one is dropped, the one
    with the weaker fit; boxes only touching are left as they are."""
    halves = [dict(corners=quad(10, 40, 10, 120), fit=0.9), dict(corners=quad(11, 41, 75, 230), fit=0.8)]
    neighbour = dict(corners=quad(40, 70, 10, 230), fit=0.7)
    kept = books.apart(halves + [neighbour])
    assert sorted(map(str, (k['corners'] for k in kept))) == sorted(map(str, [[[10, 10], [40, 10], [41, 230], [11, 230]], neighbour['corners']]))
    crowded = [dict(corners=quad(100, 140, 10, 200), fit=0.9), dict(corners=quad(110, 150, 20, 210), fit=0.5),
               dict(corners=quad(95, 145, 150, 260), fit=0.6)]
    kept = books.apart(crowded)
    assert [k['fit'] for k in kept] == [0.9]
