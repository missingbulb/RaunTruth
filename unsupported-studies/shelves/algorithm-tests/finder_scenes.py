"""req/shelves/books/find on drawn shelves, scene by scene: leaning spines, packed thin ones, a series, faint titles,
covers on a bench, a line across the books. Lab work, not CI: what the finder finds is scored against ground truth in
the lab, and these scenes are what a change to the finder is tried on while it is made. pytest collects them only when
named:
  python3 -m pytest unsupported-studies/shelves/algorithm-tests/finder_scenes.py
"""
import os
import sys

import numpy as np
import pytest
from scipy import ndimage as ndi

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm'))
import books


def leaning_shelf(lean_deg):
    """Spines leaning lean_deg degrees from upright, packed side by side on a board: (photo, their edges' lean)."""
    a = np.full((300, 420, 3), 225, np.uint8)
    a[270:285] = 70
    yy, xx = np.mgrid[0:300, 0:420]
    t = np.tan(np.deg2rad(lean_deg))
    rng = np.random.default_rng(5)
    x = 60
    while x < 360:
        w = int(rng.integers(18, 30))
        # a spine's edges at x0 + t * (270 - y), its foot on the board
        u = xx - t * (270 - yy)
        a[(u >= x) & (u < x + w - 2) & (yy >= 50) & (yy < 270)] = rng.integers(20, 170, 3)
        x += w
    return a


@pytest.mark.parametrize('lean', [12, -18])
def test_a_leaning_book_is_boxed_leaning_with_it(lean):
    found = books.find(leaning_shelf(lean))
    tall = [np.array(b['corners']) for b in found if np.ptp(np.array(b['corners'])[:, 1]) > 100]
    assert len(tall) >= 6, found
    for c in tall:
        # the long sides, top corner to bottom corner, lean as the spines do
        for top, foot in ((c[0], c[3]), (c[1], c[2])):
            assert abs(np.degrees(np.arctan2(top[0] - foot[0], foot[1] - top[1])) - lean) < 3, c


def own_spines():
    """Books drawn as the owner's shelves hold them: packed against each other, each leaning its own way (a run of them
    much alike), with its own height and its own foot, lettering down its middle; two neighbours of one colour parted
    only by their seam; on the wall right of them nothing but a frame's two long edges. (photo, each book's corners
    clockwise)."""
    rng = np.random.default_rng(11)
    H, W = 420, 640
    a = np.full((H, W, 3), 214, np.float32)
    a[372:392] = 150
    yy, xx = np.mgrid[0:H, 0:W]
    truth, taken, lean, colour = [], np.full(H, 20.0), 0.0, None
    for k in range(10):
        w, h = float(rng.integers(24, 40)), float(rng.integers(220, 300))
        lean = float(np.clip(lean + rng.choice([-3, 0, 0, 3]), -9, 9))
        t = np.deg2rad(lean)
        foot = 372 - float(rng.integers(0, 8))
        ax, ay, nx, ny = np.sin(t), -np.cos(t), np.cos(t), np.sin(t)
        u0, v = (xx - 0) * nx + (yy - foot) * ny, (xx - 0) * ax + (yy - foot) * ay
        # against the last book: as far left as it goes without covering any of it
        rows = (v >= 0) & (v <= h) & (np.abs(u0) < 2 * W)
        left = np.where(rows, xx - (u0 + w / 2) / nx, np.inf).min(axis=1)
        cx = float(np.max(np.where(np.isfinite(left), taken - left, -np.inf))) + 1
        u, v = (xx - cx) * nx + (yy - foot) * ny, (xx - cx) * ax + (yy - foot) * ay
        body = (abs(u) <= w / 2) & (v >= 0) & (v <= h)
        colour = colour if k == 5 else rng.integers(25, 160, 3).astype(np.float32)
        a[body] = colour
        # a seam: the spine's own rim, a little darker
        a[body & (abs(u) > w / 2 - 1)] = colour * 0.6
        for s0 in np.arange(0.2, 0.85, 0.09) * h:
            a[(abs(u) <= w / 5) & (v >= s0) & (v <= s0 + 0.05 * h)] = 240
        p = lambda du, dv: [cx + du * nx + dv * ax, foot + du * ny + dv * ay]
        truth.append([p(-w / 2, h), p(w / 2, h), p(w / 2, 0), p(-w / 2, 0)])
        taken = np.maximum(taken, np.where(body.any(axis=1), np.where(body, xx, -1).max(axis=1), -np.inf))
    # a frame's sides on the wall: two long edges with plain wall between, a spine's outline and no book's face
    a[110:372, 560:563] = a[110:372, 592:595] = 120
    a += rng.normal(0, 3, a.shape)
    return np.clip(a, 0, 255).astype(np.uint8), truth


def seen_from_the_side(a, truth):
    """The same shelf photographed from its left, turned toward the camera: its far end smaller, so every upright
    converges and every top and foot slants. (photo, each book's corners clockwise)."""
    H, W = a.shape[:2]
    M = books.homography([[0, 0], [W, 0], [W, H], [0, H]], [[0, 0], [W * 0.95, H * 0.16], [W * 0.95, H * 0.86], [0, H]])
    Minv = np.linalg.inv(M)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    p = Minv @ np.stack([xx.ravel(), yy.ravel(), np.ones(xx.size)])
    X, Y = p[0] / p[2], p[1] / p[2]
    from scipy import ndimage as ndi
    out = np.stack([ndi.map_coordinates(a[..., k].astype(float), [Y, X], order=1, cval=214).reshape(H, W) for k in range(3)], -1)
    to = lambda q: (lambda r: [r[0] / r[2], r[1] / r[2]])(M @ [q[0], q[1], 1])
    return np.clip(out, 0, 255).astype(np.uint8), [[to(q) for q in c] for c in truth]


def own_boxes(a, truth):
    """(books matched by a box close to their own corners, boxes found, boxes on the wall right of the books)"""
    found = [np.array(b['corners']) for b in books.find(a)]
    bare = max(max(x for x, _ in c) for c in truth)
    unit = np.median([np.hypot(*np.subtract(c[1], c[0])) for c in truth])
    matched = sum(bool(found) and min(np.abs(f - np.array(c)).max() for f in found) <= 0.25 * unit for c in truth)
    return matched, len(found), sum(c[:, 0].min() > bare for c in found)


@pytest.mark.parametrize('view', ['front', 'side'])
def test_each_box_is_its_own_spine_and_none_is_made_up(view):
    """req/shelves/books/find (2026-11-07): each box is the book's own spine, its top and foot its own and at their own
    angle, packed against its neighbours and seen from the front or from the side; nothing is boxed on the wall, not
    even between a frame's two edges, and no book is split or two boxed as one."""
    a, truth = own_spines()
    if view == 'side':
        a, truth = seen_from_the_side(a, truth)
    matched, found, on_wall = own_boxes(a, truth)
    assert on_wall == 0, 'a box on the wall'
    assert matched >= len(truth) - 1, (matched, len(truth))
    assert found <= len(truth), 'a book split, or a box that is no book'


def one_series():
    """Two books of one series against each other among three others: one colour, the same title, logo and author at
    the same heights, and no seam between them. (photo, each book's corners clockwise)."""
    rng = np.random.default_rng(7)
    H, W = 420, 520
    # the other books in colours that stand clear of the board's grey
    a = np.full((H, W, 3), 214, np.float32)
    a[372:392] = 150
    truth, x = [], 40
    for k, (w, h) in enumerate([(34, 250), (40, 280), (40, 280), (30, 230), (36, 260)]):
        top = 372 - h
        series = k in (1, 2)
        a[top:372, x:x + w] = (30, 30, 34) if series else [(150, 60, 40), (60, 110, 160), (170, 140, 40)][k % 3]
        if not series:
            # a seam: the spine's own rim, a little darker
            a[top:372, x] *= 0.6
            a[top:372, x + w - 1] *= 0.6
        marks = np.random.default_rng(1 if series else 10 + k)
        for y in range(top + 20, 330, 22):
            mw = int(marks.integers(6, w // 2))
            a[y:y + 9, x + (w - mw) // 2:x + (w + mw) // 2] = 235
        # the series' logo near the foot
        if series:
            a[340:352, x + w // 2 - 7:x + w // 2 + 7] = 235
            a[344:348, x + w // 2 - 3:x + w // 2 + 3] = 30
        truth.append([[x, top], [x + w, top], [x + w, 372], [x, 372]])
        x += w
    a += rng.normal(0, 3, a.shape)
    return np.clip(a, 0, 255).astype(np.uint8), truth


def test_two_books_of_one_series_are_two_boxes():
    """req/shelves/books/find (2026-11-07): two books of one series, one colour and parted by no visible edge, are two
    boxes, each its own; nothing on the wall."""
    a, truth = one_series()
    matched, found, on_wall = own_boxes(a, truth)
    assert on_wall == 0
    assert matched == len(truth), (matched, len(truth))
    assert found == len(truth), found


def titled_shelf(step=8):
    """Five books against each other, each with its title down its middle: a red one, two narrow dark ones of nearly one
    colour (the second lighter by step), parted by no rim, then a red one and a pale one whose lettering is faint.
    (photo, each book's corners clockwise, the text a text finder marks: each title's lines, as 0 to 1)."""
    rng = np.random.default_rng(5)
    H, W = 400, 300
    a = np.full((H, W, 3), 214, np.float32)
    a[372:392] = 150
    text = np.zeros((H, W))
    truth, x = [], 40
    for k, w in enumerate([40, 28, 28, 40, 40]):
        a[90:372, x:x + w] = (150, 60, 40) if k in (0, 3) else (200, 196, 186) if k == 4 else (30 + step * (k == 2),) * 3
        if k not in (1, 2):
            a[90:372, x] *= 0.6
            a[90:372, x + w - 1] *= 0.6
        for y in range(110 + 7 * k, 340, 22):
            mw = 6 + (y * 7 + k) % (w // 2 - 6)
            a[y:y + 9, x + (w - mw) // 2:x + (w + mw) // 2] = 205 if k == 4 else 235
        text[110 + 7 * k:340, x + w // 4:x + w - w // 4] = 1
        truth.append([[x, 90], [x + w, 90], [x + w, 372], [x, 372]])
        x += w
    a += rng.normal(0, 3, a.shape)
    return np.clip(a, 0, 255).astype(np.uint8), truth, text


def test_two_titles_side_by_side_put_the_edge_between_their_books():
    """req/shelves/books/find (2026-11-10): text lines the page's text finder marks place the edges between books: a
    strip holding two titles side by side is searched again for the faint edge between their books, which is found
    then and not without the titles."""
    a, truth, text = titled_shelf()
    g = ndi.gaussian_filter(books.grey(a.astype(np.float32)), 1.0)
    e = books.Edges(g, a.astype(np.float32))
    top, bottom = books.book_rows(e)
    seam = truth[2][0][0]
    at_seam = lambda t: any(abs(x - seam) < 5 for x, _ in books.side_lines(e, top, bottom, t))
    assert not at_seam(None)
    assert at_seam(text)


def test_a_plain_spine_whose_title_the_text_finder_marks_is_boxed():
    """req/shelves/books/find (2026-11-10): a spine whose face carries little texture is still a book's face when a
    text line runs along it."""
    a, truth, text = titled_shelf()
    pale = np.array(truth[4])
    hit = lambda found: any(np.abs(np.array(b['corners']) - pale).max() <= 10 for b in found)
    assert hit(books.find(a, text))


def test_a_plain_spine_with_clear_sides_is_boxed_without_its_text_or_its_colour(monkeypatch):
    """req/shelves/books/find (2026-11-10): a plain spine is a book's face when both its sides are clear edges and its
    face is one colour, with no text map and no colour region to vouch for it; with that waiver off, only its text
    keeps it."""
    a, truth, text = titled_shelf()
    pale = np.array(truth[4])
    hit = lambda found: any(np.abs(np.array(b['corners']) - pale).max() <= 10 for b in found)
    monkeypatch.setattr(books, 'REGION_SCALES', ())
    assert hit(books.find(a))
    monkeypatch.setattr(books, 'FIT_STRONG', 1.01)
    assert not hit(books.find(a))
    assert hit(books.find(a, text))


def packed_thin():
    """Books packed on a shelf, two thin ones (a little over a hundredth of the photo wide) to each wider one, each
    with its own top, its left side a dark rim and its lettering down its middle. (photo, each book's corners)"""
    rng = np.random.default_rng(7)
    H, W = 500, 900
    a = np.full((H, W, 3), 205, np.float32)
    a[430:470] = 90
    truth, x = [], 30
    for w in [11, 11, 20, 11, 11, 24] * 7:
        top = 120 + int(rng.integers(0, 30))
        a[top:430, x:x + w] = rng.integers(30, 200, 3)
        a[top:430, x] *= 0.5
        for y in range(top + 12, 410, 16):
            a[y:y + 8, x + w // 3:x + w - w // 3] = 240
        truth.append([[x, top], [x + w, top], [x + w, 430], [x, 430]])
        x += w
    a += rng.normal(0, 3, a.shape)
    return np.clip(a, 0, 255).astype(np.uint8), truth


def test_thin_spines_packed_among_wider_ones_are_boxed_one_by_one():
    """req/shelves/books/find (2026-11-10): two edges between books are told apart at the shelf's own spacing, so
    spines thinner than the finder's fixed floor of twice the narrowest book are each boxed, not two to a box."""
    a, truth = packed_thin()
    found = [np.array(b['corners']) for b in books.find(a)]
    own = sum(any(np.abs(f - np.array(t)).max() <= 6 for f in found) for t in truth)
    assert own >= 0.85 * len(truth), (own, len(truth))


def covers_on_a_bench():
    """Three books lying cover-up on a bench of planks, photographed at a slant: each cover a picture with its title
    across it, the planks long straight edges of their own. (photo, each cover's corners clockwise)."""
    rng = np.random.default_rng(21)
    H, W = 480, 640
    flat = np.zeros((H, W, 3), np.float32)
    for k, y in enumerate(range(0, H, 60)):
        flat[y:y + 56] = (110 + 10 * (k % 2), 75, 45)
        flat[y + 56:y + 60] = (40, 28, 18)
    truth = []
    for (x0, y0, w, h) in [(60, 90, 150, 220), (250, 70, 160, 230), (450, 120, 140, 200)]:
        flat[y0:y0 + h, x0:x0 + w] = rng.integers(150, 240, 3)
        for _ in range(6):
            cy, cx, r = rng.integers(y0 + 20, y0 + h - 20), rng.integers(x0 + 20, x0 + w - 20), rng.integers(8, 25)
            yy, xx = np.ogrid[:H, :W]
            flat[((yy - cy) ** 2 + (xx - cx) ** 2 < r * r) & (yy >= y0) & (yy < y0 + h) & (xx >= x0) & (xx < x0 + w)] = rng.integers(20, 200, 3)
        flat[y0 + 20:y0 + 40, x0 + 15:x0 + w - 15] = rng.integers(10, 80, 3)
        truth.append([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]])
    M = books.homography([[0, 0], [W, 0], [W, H], [0, H]], [[60, 40], [W - 60, 40], [W, H], [0, H]])
    from scipy import ndimage as ndi
    Minv = np.linalg.inv(M)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    p = Minv @ np.stack([xx.ravel(), yy.ravel(), np.ones(xx.size)])
    X, Y = p[0] / p[2], p[1] / p[2]
    out = np.stack([ndi.map_coordinates(flat[..., k], [Y, X], order=1, cval=200).reshape(H, W) for k in range(3)], -1)
    out += rng.normal(0, 3, out.shape)
    to = lambda q: (lambda r: [r[0] / r[2], r[1] / r[2]])(M @ [q[0], q[1], 1])
    return np.clip(out, 0, 255).astype(np.uint8), [[to(q) for q in c] for c in truth]


def test_books_lying_cover_up_are_boxed_as_covers_and_the_planks_are_not():
    """req/shelves/books/find (2026-11-07): each cover lying on a bench, seen at a slant, is one box of view cover on its
    own four corners; the planks' long edges box nothing."""
    a, truth = covers_on_a_bench()
    found = books.find(a)
    covers = [np.array(b['corners']) for b in found if b['view'] == 'cover']
    unit = np.median([np.hypot(*np.subtract(c[1], c[0])) for c in truth])
    matched = sum(bool(covers) and min(np.abs(f - np.array(c)).max() for f in covers) <= 0.15 * unit for c in truth)
    assert matched == len(truth), (matched, len(truth), len(covers))
    assert len(found) == len(truth), found


def banded_shelf():
    """Spines packed on a board, each with a pale label at one height across the shelf, its edges a line across more
    than half the photo, with the spines' own edges running on across it. (photo, each book's corners clockwise)."""
    rng = np.random.default_rng(7)
    H, W = 600, 420
    a = np.full((H, W, 3), 225, np.float32)
    a[560:580] = 70
    truth, x = [], 30
    while x < 380:
        w = int(rng.integers(24, 34))
        a[60:560, x:x + w - 2] = rng.integers(30, 150, 3)
        a[60:560, x + w - 2:x + w] = 20
        for y in range(90, 540, 18):
            a[y:y + 6, x + w // 3:x + w - 2 - w // 3] = 235
        a[280:330, x:x + w - 2] = 245
        truth.append([[x, 60], [x + w - 2, 60], [x + w - 2, 560], [x, 560]])
        x += w
    a += rng.normal(0, 3, a.shape)
    return np.clip(a, 0, 255).astype(np.uint8), truth


def test_a_line_across_the_books_cuts_none():
    """req/shelves/books/find (2026-11-10): a horizontal edge across the shelf that the edges between books run on
    across is not a board: the books are boxed whole, top to foot."""
    a, truth = banded_shelf()
    g = ndi.gaussian_filter(books.grey(a.astype(np.float32)), 1.0)
    assert len(books.shelves(g)) == 1
    tall = [b for b in books.find(a) if np.ptp(np.array(b['corners'])[:, 1]) > 400]
    assert len(tall) >= len(truth) // 2, tall
