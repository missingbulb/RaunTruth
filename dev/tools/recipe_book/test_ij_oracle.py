"""The dictionary's numpy translations give ImageJ's own answers: each case is ImageJ's output recorded by
ij_oracle/generate.py on a small drawn image, so these tests compare against ImageJ itself and need no Java."""
import json
import os
import sys

import numpy as np
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ij_semantics as IJ  # noqa: E402

FIXTURES = os.path.join(HERE, 'ij_oracle', 'fixtures')
FLOAT32 = 1e-4


def case(name):
    return np.load(os.path.join(FIXTURES, name + '.npz'))


def test_every_recorded_case_has_a_test_here():
    recorded = set(json.load(open(os.path.join(FIXTURES, 'manifest.json')))['cases'])
    tested = {n[len('test_'):] for n in globals() if n.startswith('test_') and n[len('test_'):] in recorded}
    assert len(recorded) >= 13
    assert recorded == tested


def _gaussian_32bit(name, sigma):
    d = case(name)
    assert np.abs(IJ.ij_gauss(d['input'], sigma, 0.0002) - d['output']).max() < FLOAT32


def test_gaussian_32bit_sigma2():
    _gaussian_32bit('gaussian_32bit_sigma2', 2)


def test_gaussian_32bit_sigma1():
    _gaussian_32bit('gaussian_32bit_sigma1', 1)


def test_gaussian_8bit_sigma2():
    d = case('gaussian_8bit_sigma2')
    assert (np.floor(IJ.ij_gauss(d['input'], 2, 0.002) + 0.5) == d['output']).all()


def test_median_8bit_r2():
    d = case('median_8bit_r2')
    assert (ndi.median_filter(d['input'], footprint=IJ.ij_rank_kernel(2), mode='nearest') == d['output']).all()


def test_mean_32bit_r2():
    d = case('mean_32bit_r2')
    k = IJ.ij_rank_kernel(2).astype(float)
    assert np.abs(ndi.correlate(d['input'].astype(float), k / k.sum(), mode='nearest') - d['output']).max() < FLOAT32


def test_minimum_8bit_r1_5():
    d = case('minimum_8bit_r1_5')
    assert (ndi.minimum_filter(d['input'], footprint=IJ.ij_rank_kernel(1.5), mode='nearest') == d['output']).all()


def test_threshold_default():
    d = case('threshold_default')
    t = IJ.ij_default(np.bincount(d['input'].ravel(), minlength=256))
    assert d['numbers'].tolist() == [[t + 1, 255]]


def test_threshold_default_light():
    d = case('threshold_default_light')
    t = IJ.ij_default(np.bincount(d['input'].ravel(), minlength=256))
    assert d['numbers'].tolist() == [[0, t]]


def _maxima(name, **kw):
    d = case(name)
    recorded = sorted(map(tuple, d['numbers'].astype(int).tolist()))
    assert len(recorded) >= 4
    assert sorted(IJ.ij_find_maxima(d['input'], 10, **kw)) == recorded


def test_find_maxima_prominence10():
    _maxima('find_maxima_prominence10')


def test_find_maxima_prominence10_strict_exclude():
    _maxima('find_maxima_prominence10_strict_exclude', strict=True, exclude_edges=True)


def test_skeletonize():
    d = case('skeletonize')
    skeleton = IJ.ij_skeletonize(d['input'] > 0, (d['tables'][0], d['tables'][1]))
    assert (skeleton == (d['output'] > 0)).all()


def test_particle_perimeters():
    d = case('particle_perimeters')
    labels, n = ndi.label(d['input'] > 0, structure=np.ones((3, 3)))
    assert n == len(d['numbers'])
    perimeters = [IJ.ij_traced_perimeter(labels == i)[0] for i in range(1, n + 1)]
    assert np.allclose(perimeters, d['numbers'][:, 1], atol=1e-6)


def test_to_8bit_display_range():
    d = case('to_8bit_display_range')
    lo, hi = 500, 3000
    v = d['input'].astype(float)
    assert (np.clip(np.floor((v - lo) * 256 / (hi - lo + 1) + 0.5), 0, 255) == d['output']).all()


def test_every_recorded_case_is_named_by_the_dictionary_entry_it_checks():
    import yaml
    recorded = set(json.load(open(os.path.join(FIXTURES, 'manifest.json')))['cases'])
    named = [c for e in yaml.safe_load(open(os.path.join(HERE, 'imagej_dictionary.yaml'))) for c in e.get('oracle', [])]
    assert len(named) == len(set(named))
    assert set(named) == recorded
