"""req/microglia/algorithm/morphology: a cell's shape measured from its mask, on drawn shapes whose answer is known: the
classic concentric circles count a straight process once on each circle, and the shells of path distance count a
process that curls back once where the circles count it twice; sizes follow the pixel size."""
import os
import sys

import numpy as np
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import morphology as M  # noqa: E402  (found once its folder is on the path)

UM = 0.338166


def drawn(um, processes=3, length_um=20.0, hook=False, side=240):
    """A round soma (4 µm radius) at the middle with straight processes 1.2 µm wide, evenly spread; hook adds one
    that runs out 14 µm and turns back toward the soma for 6 µm, 4 µm beside itself."""
    c = side // 2
    yy, xx = np.mgrid[:side, :side]
    m = (yy - c) ** 2 + (xx - c) ** 2 <= (4 / um) ** 2
    half = 0.6 / um

    def line(p, q):
        p, q = np.asarray(p, float), np.asarray(q, float)
        d = q - p
        t = np.clip(((xx - p[0]) * d[0] + (yy - p[1]) * d[1]) / (d @ d), 0, 1)
        return np.hypot(xx - p[0] - t * d[0], yy - p[1] - t * d[1]) <= half
    for a in 2 * np.pi * np.arange(processes) / processes:
        m |= line((c, c), (c + length_um / um * np.cos(a), c + length_um / um * np.sin(a)))
    if hook:
        a = np.pi * 1.0 / processes
        u, v = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
        p0, p1 = np.array([c, c]), np.array([c, c]) + 14 / um * u
        p2, p3 = p1 + 4 / um * v, p1 + 4 / um * v - 6 / um * u
        m |= line(p0, p1) | line(p1, p2) | line(p2, p3)
    return m, (c, c)


@pytest.mark.parametrize('n', [2, 3, 5])
def test_straight_processes_are_counted_once_by_circles_and_shells(n):
    m, c = drawn(UM, processes=n)
    s = M.measure(m, UM, c)
    assert s['primary'] == s['sholl_primary'] == n
    assert s['tips'] == n and s['junctions'] == 0
    assert s['shell_max'] == s['sholl_max'] == n
    # each process's length beyond the soma's edge, 16 µm, to within the outline's pixels
    assert s['length'] == pytest.approx(n * 16, rel=0.12)


def test_a_process_curling_back_is_two_crossings_for_the_circles_and_one_process_for_the_shells():
    m, c = drawn(UM, processes=3, hook=True)
    s = M.measure(m, UM, c)
    assert s['primary'] == 4
    circles = dict(s['sholl'])
    assert max(circles.values()) == 5, s['sholl']
    assert s['shell_max'] == 4, s['shells']


def test_sizes_follow_the_pixel_size():
    fine, cf = drawn(UM)
    coarse_um = UM * 1.5
    coarse, cc = drawn(coarse_um, side=160)
    a, b = M.measure(fine, UM, cf), M.measure(coarse, coarse_um, cc)
    for k in ('area', 'soma_area', 'length', 'hull_area'):
        assert a[k] == pytest.approx(b[k], rel=0.15), k
    assert a['primary'] == b['primary'] and a['tips'] == b['tips']


def test_a_soma_given_is_the_soma_measured():
    m, c = drawn(UM)
    yy, xx = np.mgrid[:m.shape[0], :m.shape[1]]
    soma = (yy - c[1]) ** 2 + (xx - c[0]) ** 2 <= (3 / UM) ** 2
    s = M.measure(m, UM, c, soma)
    assert s['soma_area'] == pytest.approx(np.pi * 9, rel=0.08)


def test_the_skeleton_is_one_pixel_wide_and_keeps_the_shape_joined():
    m, _ = drawn(UM, processes=4)
    k = M.thin(m)
    from scipy import ndimage as ndi
    assert ndi.label(k, M.EIGHT)[1] == 1
    # no 2 x 2 block of skeleton pixels
    assert not (k[1:, 1:] & k[:-1, :-1] & k[1:, :-1] & k[:-1, 1:]).any()
