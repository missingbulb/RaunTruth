"""The dictionary's numpy translations give ImageJ's own answers: each case is ImageJ's output recorded by
ij_oracle/generate.py on a small drawn image, so these tests compare against ImageJ itself and need no Java."""
import json
import os
import sys

import numpy as np
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ij_semantics as IJ

FIXTURES = os.path.join(HERE, 'ij_oracle', 'fixtures')
FLOAT32 = 1e-4


def case(name):
    return np.load(os.path.join(FIXTURES, name + '.npz'))


def test_every_recorded_case_has_a_test_here():
    recorded = set(json.load(open(os.path.join(FIXTURES, 'manifest.json')))['cases'])
    tested = {n[len('test_'):] for n in globals() if n.startswith('test_') and n[len('test_'):] in recorded}
    assert len(recorded) >= 24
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


def _pairs(lab, step):
    pairs = set()
    for a, b in ((lab[:, :-step], lab[:, step:]), (lab[:-step], lab[step:])):
        m = (a != 0) & (b != 0) & (a != b)
        pairs.update(map(tuple, np.sort(np.stack([a[m], b[m]], 1), 1).tolist()))
    return pairs


def test_mlj_remove_border_labels():
    d = case('mlj_remove_border_labels')
    lab = d['input']
    edge = np.concatenate([lab[:, 0], lab[:, -1], lab[0, :], lab[-1, :]])
    assert (np.where(np.isin(lab, edge[edge != 0]), 0, lab) == d['output']).all()


def test_mlj_keep_largest_label():
    d = case('mlj_keep_largest_label')
    lab = d['input'].astype(int)
    n = np.bincount(lab.ravel())
    n[0] = 0
    assert (np.where(lab == n.argmax(), 255, 0) == d['output']).all()


def test_mlj_label_boundaries():
    d = case('mlj_label_boundaries')
    lab = d['input']
    v = lab[:-1, :-1]
    b = np.zeros(lab.shape, np.uint8)
    b[:-1, :-1] = 255 * ((v != lab[1:, :-1]) | (v != lab[:-1, 1:]))
    assert (b == d['output']).all()


def test_mlj_dilate_labels_r2():
    from skimage.segmentation import expand_labels
    d = case('mlj_dilate_labels_r2')
    grown, out = expand_labels(d['input'], 2.5), d['output']
    assert ((grown > 0) == (out > 0)).all()
    disagree = ((grown != out) & (out > 0)).sum()
    assert 0 < disagree < 0.02 * ((out > 0) & (d['input'] == 0)).sum()


def test_mlj_geodesic_distance_map():
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    d = case('mlj_geodesic_distance_map')
    mask = d['input'] > 0
    h, w = mask.shape
    idx = np.arange(h * w).reshape(h, w)
    rows, cols, weights = [], [], []
    for dy, dx, wt in [(0, 1, 5), (1, 0, 5), (1, 1, 7), (1, -1, 7), (1, 2, 11), (2, 1, 11), (1, -2, 11), (2, -1, 11)]:
        ys, xs = np.nonzero(mask)
        y2, x2 = ys + dy, xs + dx
        ok = (y2 >= 0) & (y2 < h) & (x2 >= 0) & (x2 < w)
        ys, xs, y2, x2 = ys[ok], xs[ok], y2[ok], x2[ok]
        ok = mask[y2, x2]
        rows += list(idx[ys[ok], xs[ok]])
        cols += list(idx[y2[ok], x2[ok]])
        weights += [wt] * int(ok.sum())
    graph = coo_matrix((weights, (rows, cols)), shape=(h * w, h * w)).tocsr()
    dist = dijkstra(graph, directed=False, indices=[idx[20, 10]], min_only=True).reshape(h, w) / 5
    out = d['output']
    assert np.isnan(out[~mask]).all()
    assert np.abs(dist[mask] - out[mask]).max() < FLOAT32


def test_mlj_regional_max_3d():
    from skimage.morphology import local_maxima
    d = case('mlj_regional_max_3d')
    assert d['output'].shape == (12, 32, 32)
    assert (local_maxima(d['input'], connectivity=3, allow_borders=True) * 255 == d['output']).all()


def test_mlj_region_adjacency_graph():
    d = case('mlj_region_adjacency_graph')
    recorded = set(map(tuple, d['numbers'].astype(int).tolist()))
    assert len(recorded) >= 20
    assert _pairs(d['input'], 2) == recorded
    assert _pairs(d['input'], 1) != recorded


def test_mlj_analyze_regions_3d():
    from skimage.measure import regionprops_table
    d = case('mlj_analyze_regions_3d')
    spacing = (2, 0.5, 0.5)
    t = regionprops_table(d['input'], spacing=spacing, properties=('label', 'area', 'centroid'))
    got = d['numbers']
    assert len(got) == len(t['label']) >= 10
    assert np.allclose(got[:, 1], t['area'])
    for col, axis in ((2, 2), (3, 1), (4, 0)):
        assert np.allclose(got[:, col], t['centroid-%d' % axis] + 0.5 * spacing[axis], atol=1e-6)


def _blocks(img, n):
    h, w = img.shape[0] // n, img.shape[1] // n
    return img[:h * n, :w * n].reshape(h, n, w, n).swapaxes(1, 2).reshape(h, w, n * n)


def test_bin_median_8bit():
    d = case('bin_median_8bit')
    assert (_blocks(d['input'], 2).min(-1) == d['output']).all()


def test_bin_median_8bit_x3_y3():
    d = case('bin_median_8bit_x3_y3')
    assert (np.sort(_blocks(d['input'], 3), -1)[..., 3] == d['output']).all()


def test_bin_average_8bit():
    d = case('bin_average_8bit')
    assert (np.floor(_blocks(d['input'], 2).mean(-1) + 0.5) == d['output']).all()
