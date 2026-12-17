"""req/microglia/algorithm/cd68: the CD68 puncta found over the plane's haze, each drawn punctum and nothing else; those
in the somata lie inside the cells' outlines and those between the cells outside every one."""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import cd68  # noqa: E402  (found once its folder is on the path)
import masks  # noqa: E402  (found once its folder is on the path)
import microglia_finder as mf  # noqa: E402  (found once its folder is on the path)
from scipy import ndimage as ndi  # noqa: E402  (found once its folder is on the path)
from synthetic_microglia import UM, cells, planes, puncta  # noqa: E402  (found once its folder is on the path)

SIDE = 150.0


def test_each_drawn_punctum_is_found_and_nothing_else():
    at = cells(side_um=SIDE, n=8)
    signal, sigma = cd68.positive(planes(at, side_um=SIDE)[2], UM)
    inside, outside = puncta(at, SIDE)
    lab, n = ndi.label(signal > 0, cd68.EIGHT)
    hit = {int(lab[int(y / UM), int(x / UM)]) for x, y in np.concatenate([inside, outside])}
    assert 0 not in hit
    # puncta of one soma may merge, so no more pieces than puncta, and every piece on a punctum
    assert n == len(hit)


def test_a_flat_plane_has_no_puncta():
    rng = np.random.default_rng(0)
    flat = np.clip(rng.normal(400, 50, (300, 300)), 0, None).astype(np.uint16)
    assert not cd68.positive(flat, UM)[0].any()


def test_somata_puncta_are_inside_the_cells_and_the_others_outside():
    at = cells(side_um=SIDE, n=8)
    dapi, iba1, c = planes(at, side_um=SIDE)
    a = mf.VERSIONS['blobs'](dict(dapi=dapi, iba1=iba1, cd68=c, um=UM, name='drawn'))
    lab = masks.paint(np.zeros(iba1.shape, np.int32), a['cells'])
    inside, outside = puncta(at, SIDE)
    assert all(lab[int(y / UM), int(x / UM)] for x, y in inside)
    assert not any(lab[int(y / UM), int(x / UM)] for x, y in outside)
    assert all(cell['shape']['cd68_fraction'] > 0 for cell in a['cells'])
    assert a['cd68'].shape == iba1.shape and a['cd68'].dtype == np.uint16 and a['iba1'].dtype == np.uint8
