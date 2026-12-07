"""ImageJ's own semantics, re-stated in numpy: its rank kernel, its Default threshold and its maxima finder
behave as the Java does on small images whose answer is known by construction."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ij_semantics as IJ


def test_a_radius_one_rank_kernel_is_the_full_three_by_three():
    assert IJ.ij_rank_kernel(1).tolist() == [[True] * 3] * 3


def test_a_larger_rank_kernel_is_a_disc_with_its_corners_cut():
    k = IJ.ij_rank_kernel(3)
    assert k.shape == (7, 7)
    assert k[3].all() and k[:, 3].all()
    assert not k[0, 0] and not k[-1, -1]
    assert (k == k[::-1]).all() and (k == k.T).all()


def test_the_default_threshold_of_a_bimodal_histogram_lands_between_its_modes():
    rng = np.random.default_rng(0)
    values = np.concatenate([rng.normal(60, 8, 6000), rng.normal(180, 10, 2000)]).clip(0, 255).astype(int)
    t = IJ.ij_default(np.bincount(values, minlength=256))
    assert 60 < t < 180


def test_find_maxima_drops_a_peak_that_stands_less_than_the_prominence_above_its_saddle():
    img = np.zeros((9, 15))
    img[4, 3:12] = 40            # the ridge joining the two peaks
    img[4, 3] = 100
    img[4, 11] = 55
    assert IJ.ij_find_maxima(img, 10) == [(4, 3), (4, 11)]
    assert IJ.ij_find_maxima(img, 30) == [(4, 3)]
