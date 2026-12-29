"""Red spots with no green beside them: every finder finds no spot, and the filters run on that answer as on any other.
That an image with nothing in it at all gives nothing is asked of every study (web-tests/test_every_study_algorithm.py)."""
import os
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm'))
import nor_finder
from synthetic_nor import write

SIDE = 96


def red_alone():
    # Nav spots and a nucleus on a dark slide, the Caspr channel empty: a node needs its two paranodes
    a = np.zeros((3, SIDE, SIDE), np.uint16); y, x = np.mgrid[0:SIDE, 0:SIDE]
    spot = lambda cy, cx, r, peak: (peak * np.exp(-((y - cy) ** 2 + (x - cx) ** 2) / (2.0 * r * r))).astype(np.uint16)
    a[0] += spot(48, 48, 9, 1500)
    for cy, cx in [(12, 12), (15, 80), (80, 15), (84, 84)]:
        a[2] += spot(cy, cx, 1.5, 800)
    return a


@pytest.fixture(scope='module')
def image(tmp_path_factory):
    return nor_finder.read(write(str(tmp_path_factory.mktemp('featureless') / 'red_alone.tif'), red_alone()))


@pytest.mark.parametrize('finder', list(nor_finder.VERSIONS))
def test_a_finder_finds_no_node_in_red_alone(image, finder):
    found = nor_finder.VERSIONS[finder](image)
    assert found['cands'] == [] and found.spots == [] and found['segments'].size == 0
    # every filter on, as the lab's presets run them
    assert nor_finder.refilter(image, found, {'values': {}, 'off': []}) == []
