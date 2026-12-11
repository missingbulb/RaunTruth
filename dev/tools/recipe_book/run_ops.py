"""The book's most-used ops as runnable code, and a chain executor that runs a recipe on a 2-D image.

    state = OPS[op_id](state, u, **params)
    state, log, whole = run_chain(recipe, img, u, channels=None)

    python3 dev/tools/recipe_book/run_ops.py RECIPE_ID IMAGE --u PX [--out DIR]

`state` is a dict of typed values; an op reads what it needs and writes what it produces, so a chain
composes the way a macro does:

    img            float 2-D, the working image; an op that replaces it keeps the old one as previous_img
    mask           bool 2-D; an op that replaces it keeps the old one as previous_mask
    labels         int 2-D, 0 is background
    points         N x 2 float, (y, x)
    table          {column: 1-D array}, one row per object
    channels       the input's channels, untouched; intensity is measured on channels[0]

A binary input starts the chain as a mask as well as an image. measure-regions with no mask or labels
measures the whole image as one region.

Sizes follow tricks.py: `u` is the object scale in pixels (about an object's radius) and every size is
a multiple of it. A recipe size written '0.5u' is used as written. Any other size (a number, which is
the source's pixels, or 'unscaled', 'unstated', 'user') falls back to the op's default in `u`, and the
step's log line names each fallback. A non-size value (a cutoff, k, a method) is taken literally when
it is a number or a known name; otherwise it falls back the same way. A parameter the op does not read
is named as ignored. An area given in `u` is an equivalent diameter: '2u' is a disc 2u across.

An op whose `trick:` link names a runnable trick runs that trick; ops.yaml's `python` line is the
reference for the rest. `manual-step` and `learned-model` never run: run_chain reports them.
"""
import argparse
import inspect
import os
import re
import sys

import numpy as np
import yaml
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'trick_pool'))
import tricks as T

OPS, READS, WRITES = {}, {}, {}
NEVER = {'manual-step': 'skipped-manual', 'learned-model': 'skipped-learned'}
UNIT_VALUE = re.compile(r'^\s*([0-9]*\.?[0-9]+)\s*u\s*$')


def op(oid, reads, writes):
    def reg(fn):
        def run(state, u, **params):
            missing = [k for k in reads if state.get(k) is None]
            if missing:
                raise ValueError(f'{oid} needs {", ".join(missing)}, which no earlier step produced')
            s = dict(state)
            s['notes'] = []
            p = Params(s['notes'], u, params)
            fn(s, u, p)
            p.close()
            return s
        OPS[oid], READS[oid], WRITES[oid] = run, tuple(reads), tuple(writes)
        return run
    return reg


class Params:
    def __init__(self, notes, u, params):
        self.notes, self.u, self.params, self.used = notes, u, dict(params or {}), set()

    def _get(self, names):
        for n in names:
            if n in self.params:
                self.used.add(n)
                return n, self.params[n]
        return None, None

    def size(self, names, default_u, lo=0.5):
        n, v = self._get(names)
        m = UNIT_VALUE.match(v) if isinstance(v, str) else None
        if m:
            return max(lo, float(m.group(1)) * self.u)
        if n is not None:
            self.notes.append(f'{n}={v!r} -> default {default_u}u')
        return max(lo, default_u * self.u)

    def area(self, names, default_diameter_u):
        n, v = self._get(names)
        m = UNIT_VALUE.match(v) if isinstance(v, str) else None
        if m:
            d = float(m.group(1)) * self.u
        else:
            if n is not None:
                fallback = f'{default_diameter_u}u across' if default_diameter_u else 'none'
                self.notes.append(f'{n}={v!r} -> default {fallback}')
            if default_diameter_u is None:
                return None
            d = default_diameter_u * self.u
        return np.pi * d * d / 4

    def num(self, names, default):
        n, v = self._get(names)
        if isinstance(v, bool):
            v = None
        if isinstance(v, (int, float)):
            return float(v)
        if n is not None:
            self.notes.append(f'{n}={v!r} -> default {default}')
        return default

    def text(self, names, default, known=None):
        n, v = self._get(names)
        if n is None:
            return default
        if isinstance(v, (str, bool)) and (known is None or str(v).lower() in known):
            return str(v).lower()
        self.notes.append(f'{n}={v!r} -> default {default}')
        return default

    def close(self):
        rest = sorted(set(self.params) - self.used)
        if rest:
            self.notes.append('ignored ' + ', '.join(rest))


def put_img(s, img):
    s['previous_img'] = s.get('img')
    s['img'] = np.asarray(img, dtype=float)


def put_mask(s, mask):
    s['previous_mask'] = s.get('mask')
    s['mask'] = np.asarray(mask, dtype=bool)


def put_labels(s, lab):
    lab = np.asarray(lab).astype(np.int32)
    s['labels'] = lab
    put_mask(s, separated(lab))


def separated(lab):
    """The labels' foreground with a one-pixel cut wherever two labels touch, as ImageJ's binary watershed draws it."""
    cut = np.zeros(lab.shape, bool)
    for axis in (0, 1):
        a, b = lab, np.roll(lab, -1, axis)
        touch = (a > 0) & (b > 0) & (a != b)
        if axis == 0:
            touch[-1, :] = False
        else:
            touch[:, -1] = False
        cut |= touch
    return (lab > 0) & ~cut


def labels_of(s):
    if s.get('labels') is not None:
        return s['labels']
    if s.get('mask') is not None:
        return ndi.label(s['mask'])[0]
    raise ValueError('needs labels or a mask')


def intensity(s):
    return np.asarray(s['channels'][0], dtype=float)


def disk(r):
    from skimage.morphology import disk as d
    return d(max(1, int(round(r))))


def relabel(lab, keep):
    keep = np.unique(np.asarray(keep, dtype=np.int64))
    keep = keep[keep > 0]
    lut = np.zeros(int(lab.max()) + 1, dtype=np.int32)
    lut[keep] = np.arange(1, len(keep) + 1)
    return lut[lab]


def size_gate(lab, min_area, max_area):
    ids, areas = np.unique(lab[lab > 0], return_counts=True)
    ok = np.ones(len(ids), bool)
    if min_area is not None:
        ok &= areas >= min_area
    if max_area is not None:
        ok &= areas <= max_area
    return relabel(lab, ids[ok])


def table_of(lab, img, props):
    from skimage.measure import regionprops_table
    t = regionprops_table(lab, intensity_image=img, properties=props)
    return {k: np.asarray(v) for k, v in t.items()}


# ---------- image -> image ----------

@op('gaussian-denoise', ['img'], ['img'])
def gaussian(s, u, p):
    put_img(s, ndi.gaussian_filter(s['img'], p.size(['sigma', 'radius'], 0.25)))


@op('laplacian-of-gaussian', ['img'], ['img'])
def log(s, u, p):
    put_img(s, -ndi.gaussian_laplace(s['img'], p.size(['sigma'], 0.7)))


@op('invert-intensity', ['img'], ['img'])
def invert(s, u, p):
    put_img(s, s['img'].max() + s['img'].min() - s['img'])


@op('max-intensity-projection', ['img'], ['img'])
def mip(s, u, p):
    if s['img'].ndim == 3:
        put_img(s, s['img'].max(axis=0))


@op('percentile-normalisation', ['img'], ['img'])
def percentile_norm(s, u, p):
    sat = p.num(['saturated', 'saturated_percent'], None)
    lo = p.num(['low'], sat / 2 if sat is not None else 1.0)
    hi = p.num(['high'], 100 - sat / 2 if sat is not None else 99.8)
    a, b = np.percentile(s['img'], [lo, hi])
    put_img(s, np.clip((s['img'] - a) / max(b - a, 1e-12), 0, 1))


@op('normalise-mean-std-clip', ['img'], ['img'])
def mean_std_norm(s, u, p):
    m, sd = s['img'].mean(), s['img'].std()
    lo, hi = m - p.num(['low_k'], 2.5) * sd, m + p.num(['high_k'], 15.0) * sd
    put_img(s, np.clip((s['img'] - lo) / max(hi - lo, 1e-12), 0, 1))


@op('image-arithmetic', ['img'], ['img'])
def arithmetic(s, u, p):
    what = p.text(['operation'], None)
    if what is None:
        what = 'subtract'
        p.notes.append('no operation: subtract')
    k = p.num(['value', 'constant'], None)
    a, b = s['img'], s['img'] if k is None else k
    if what in ('weighted-sum', 'argmax-over-channels'):
        ch = np.stack([np.asarray(c, float) for c in s['channels']])
        if what == 'argmax-over-channels':
            return put_img(s, ch.argmax(axis=0).astype(float))
        terms = re.findall(r'([-+]?)\s*(\d*\.?\d*)\s*([RGB])', p.text(['weights'], ''), re.I)
        coef = {'rgb'.index(c.lower()): (-1 if sign == '-' else 1) * float(k or 1) for sign, k, c in terms}
        if not coef or max(coef) >= len(ch):
            raise ValueError('weighted-sum needs weights over the channels the image has')
        return put_img(s, sum(k * ch[i] for i, k in coef.items()))
    if what == 'abs':
        return put_img(s, np.abs(a))
    if what == 'clip-min':
        return put_img(s, np.maximum(a, p.num(['min'], 0.0)))
    if k is None:
        if s.get('previous_img') is None:
            raise ValueError(f'{what} needs a second image: no earlier step left one')
        a = s['previous_img']
    ops = {'subtract': lambda: a - b, 'add': lambda: a + b, 'multiply': lambda: a * b,
           'divide': lambda: a / np.where(b == 0, np.nan, b), 'average': lambda: (a + b) / 2,
           'abs-difference': lambda: np.abs(a - b), 'min': lambda: np.minimum(a, b), 'max': lambda: np.maximum(a, b)}
    if what not in ops:
        raise ValueError(f'operation {what!r} is not one image-arithmetic runs')
    put_img(s, np.nan_to_num(ops[what]()))


@op('apply-mask', ['img', 'mask'], ['img'])
def apply_mask(s, u, p):
    put_img(s, np.where(s['mask'], s['img'], 0.0))


@op('distance-transform', ['mask'], ['img'])
def distance(s, u, p):
    put_img(s, ndi.distance_transform_edt(s['mask']))


@op('split-channels', ['channels'], ['img'])
def split_channels(s, u, p):
    _, v = p._get(['channel', 'c'])
    names = {'red': 0, 'green': 1, 'blue': 2}
    c = int(v) if isinstance(v, (int, float)) else next((i for n, i in names.items() if n in str(v).lower()), 0)
    if c >= len(s['channels']):
        raise ValueError(f'channel {c} asked of a {len(s["channels"])}-channel image')
    put_img(s, s['channels'][c])


TRICK_SIZE = {'median-filter': ['radius', 'r', 'size'], 'rolling-ball': ['radius', 'r'],
              'white-tophat': ['radius', 'r'], 'dog-bandpass': ['sigma_low', 'low_sigma', 'sigma1']}


def trick_op(oid, tid):
    fn = T.TRICKS[tid]
    scalar_u = [k for k, v in inspect.signature(fn).parameters.items()
                if k.endswith('_u') and isinstance(v.default, (int, float))]

    @op(oid, ['img'], ['img'])
    def run(s, u, p):
        kw = {}
        if len(scalar_u) >= 1:
            n, v = p._get(TRICK_SIZE.get(oid, ['radius', 'r', 'sigma']))
            m = UNIT_VALUE.match(v) if isinstance(v, str) else None
            if m:
                kw[scalar_u[0]] = float(m.group(1))
            elif n is not None:
                p.notes.append(f'{n}={v!r} -> trick default')
        put_img(s, fn(s['img'], u, **kw))


def register_tricks(book_ops, pool):
    ok = T.available()
    for o in book_ops:
        tid = (pool.get(o.get('trick')) or {}).get('runnable')
        if tid and ok.get(tid) is None and o['id'] not in OPS:
            trick_op(o['id'], tid)


# ---------- thresholds: img -> mask ----------

def hist(img, n=256):
    h, edges = np.histogram(img, bins=n)
    return h.astype(float), (edges[:-1] + edges[1:]) / 2


def kapur(img):
    h, c = hist(img)
    p = h / h.sum()
    P = np.cumsum(p)
    best, t = -np.inf, c[0]
    for i in range(len(p) - 1):
        a, b = p[:i + 1][p[:i + 1] > 0] / P[i], p[i + 1:][p[i + 1:] > 0] / (1 - P[i])
        if P[i] <= 0 or P[i] >= 1:
            continue
        e = -(a * np.log(a)).sum() - (b * np.log(b)).sum()
        if e > best:
            best, t = e, c[i]
    return t


def kittler(img):
    h, c = hist(img)
    p = h / h.sum()
    best, t = np.inf, c[0]
    for i in range(1, len(p) - 1):
        w0, w1 = p[:i + 1].sum(), p[i + 1:].sum()
        if w0 <= 0 or w1 <= 0:
            continue
        m0, m1 = (p[:i + 1] * c[:i + 1]).sum() / w0, (p[i + 1:] * c[i + 1:]).sum() / w1
        v0 = (p[:i + 1] * (c[:i + 1] - m0) ** 2).sum() / w0
        v1 = (p[i + 1:] * (c[i + 1:] - m1) ** 2).sum() / w1
        if v0 <= 0 or v1 <= 0:
            continue
        j = 1 + w0 * np.log(v0) + w1 * np.log(v1) - 2 * (w0 * np.log(w0) + w1 * np.log(w1))
        if j < best:
            best, t = j, c[i]
    return t


def huang(img):
    """Huang and Wang's fuzzy threshold: the split whose pixels sit most certainly in their own class."""
    h, c = hist(img)
    span = max(c[-1] - c[0], 1e-12)
    best, t = np.inf, c[0]
    for i in range(len(h) - 1):
        w0, w1 = h[:i + 1].sum(), h[i + 1:].sum()
        if w0 <= 0 or w1 <= 0:
            continue
        m0, m1 = (h[:i + 1] * c[:i + 1]).sum() / w0, (h[i + 1:] * c[i + 1:]).sum() / w1
        mu = np.concatenate([1 / (1 + np.abs(c[:i + 1] - m0) / span), 1 / (1 + np.abs(c[i + 1:] - m1) / span)])
        mu = np.clip(mu, 1e-12, 1 - 1e-12)
        e = (h * (-mu * np.log(mu) - (1 - mu) * np.log(1 - mu))).sum()
        if e < best:
            best, t = e, c[i]
    return t


def moments(img):
    """Tsai's moment-preserving threshold."""
    h, c = hist(img)
    p = h / h.sum()
    x = (c - c[0]) / max(c[-1] - c[0], 1e-12)
    m1, m2, m3 = (p * x).sum(), (p * x * x).sum(), (p * x ** 3).sum()
    cd = m2 - m1 * m1
    c0, c1 = (-m2 * m2 + m1 * m3) / cd, (m1 * m2 - m3) / cd
    disc = np.sqrt(max(c1 * c1 - 4 * c0, 0))
    z0, z1 = (-c1 - disc) / 2, (-c1 + disc) / 2
    p0 = (z1 - m1) / (z1 - z0)
    return c[int(np.argmin(np.abs(np.cumsum(p) - p0)))]


def intermodes(img):
    h, c = hist(img)
    for _ in range(10000):
        peaks = [i for i in range(1, len(h) - 1) if h[i - 1] < h[i] > h[i + 1]]
        if len(peaks) <= 2:
            break
        h = np.convolve(h, np.ones(3) / 3, mode='same')
    if len(peaks) != 2:
        raise ValueError('histogram never becomes bimodal')
    return (c[peaks[0]] + c[peaks[1]]) / 2


def auto_threshold(img, method):
    from skimage import filters as F
    table = {'default': F.threshold_isodata, 'isodata': F.threshold_isodata, 'otsu': F.threshold_otsu,
             'li': F.threshold_li, 'yen': F.threshold_yen, 'triangle': F.threshold_triangle,
             'mean': F.threshold_mean, 'minimum': F.threshold_minimum, 'maxentropy': kapur, 'minerror': kittler,
             'huang': huang, 'moments': moments, 'intermodes': intermodes, 'percentile': np.median}
    if method not in table:
        raise ValueError(f'no implementation of threshold method {method!r}')
    return float(table[method](img))


AUTO = {'default', 'isodata', 'otsu', 'li', 'yen', 'triangle', 'mean', 'minimum', 'maxentropy', 'minerror', 'huang',
        'moments', 'intermodes', 'percentile'}


@op('threshold-auto', ['img'], ['mask'])
def threshold_auto(s, u, p):
    put_mask(s, s['img'] > auto_threshold(s['img'], p.text(['method'], 'default', AUTO)))


@op('threshold-otsu', ['img'], ['mask'])
def threshold_otsu(s, u, p):
    put_mask(s, s['img'] > auto_threshold(s['img'], 'otsu'))


@op('threshold-fixed', ['img'], ['mask'])
def threshold_fixed(s, u, p):
    lo = p.num(['value', 'threshold', 'cutoff', 'min', 'lower'], None)
    hi = p.num(['max', 'upper'], None)
    if lo is None and hi is None:
        lo = auto_threshold(s['img'], 'otsu')
        p.notes.append('no fixed value: Otsu')
    m = np.ones(s['img'].shape, bool)
    if lo is not None:
        m &= s['img'] >= lo
    if hi is not None:
        m &= s['img'] <= hi
    put_mask(s, m)


@op('li-cross-entropy-threshold', ['img'], ['mask'])
def threshold_li(s, u, p):
    from skimage.filters import threshold_li as li, threshold_otsu as otsu
    put_mask(s, s['img'] > p.num(['correction'], 1.0) * li(s['img'], initial_guess=otsu(s['img'])))


@op('multi-otsu', ['img'], ['mask'])
def multi_otsu(s, u, p):
    from skimage.filters import threshold_multiotsu
    t = threshold_multiotsu(s['img'], classes=int(p.num(['classes'], 3)))
    put_mask(s, s['img'] > p.num(['correction'], 1.0) * t[-1])


@op('triangle-threshold', ['img'], ['mask'])
def threshold_triangle(s, u, p):
    put_mask(s, s['img'] > auto_threshold(s['img'], 'triangle'))


@op('threshold-mean-plus-k-sd', ['img'], ['mask'])
def threshold_k_sd(s, u, p):
    median = p.text(['centre', 'center'], 'mean', {'mean', 'median'}) == 'median'
    centre = np.median(s['img']) if median else s['img'].mean()
    put_mask(s, s['img'] > centre + p.num(['k'], 3.0) * s['img'].std())


# ---------- mask -> mask ----------

@op('binary-fill-holes', ['mask'], ['mask'])
def fill_holes(s, u, p):
    filled = ndi.binary_fill_holes(s['mask'])
    most = p.area(['max_area'], None)
    if most is not None:
        holes, n = ndi.label(filled & ~s['mask'])
        sizes = ndi.sum(np.ones_like(holes), holes, range(1, n + 1))
        filled = s['mask'] | np.concatenate([[False], sizes <= most])[holes]
    put_mask(s, filled)


def morph(name, fn):
    @op(name, ['mask'], ['mask'])
    def run(s, u, p):
        put_mask(s, fn(s['mask'], disk(p.size(['radius', 'r', 'iterations', 'count', 'size'], 0.2, lo=1))))


morph('binary-erode', lambda m, f: ndi.binary_erosion(m, f))
morph('binary-dilate', lambda m, f: ndi.binary_dilation(m, f))
morph('binary-open', lambda m, f: ndi.binary_opening(m, f))
morph('binary-close', lambda m, f: ndi.binary_closing(np.pad(m, f.shape[0]), f)[tuple(
    slice(f.shape[0], -f.shape[0]) for _ in range(2))])


@op('skeletonize', ['mask'], ['mask'])
def skeletonize(s, u, p):
    from skimage.morphology import skeletonize as sk
    put_mask(s, sk(s['mask']))


@op('mask-logic', ['mask', 'previous_mask'], ['mask'])
def mask_logic(s, u, p):
    a, b = s['previous_mask'], s['mask']
    what = p.text(['operation', 'mode'], 'and', {'and', 'or', 'xor', 'and-not'})
    put_mask(s, {'and': a & b, 'or': a | b, 'xor': a ^ b, 'and-not': a & ~b}[what])


# ---------- labels ----------

@op('connected-components-label', ['mask'], ['labels'])
def label(s, u, p):
    conn = p.num(['connectivity'], 8)
    lab = ndi.label(s['mask'], structure=ndi.generate_binary_structure(2, 1 if conn in (4, 6) else 2))[0]
    least = p.area(['min_size'], None)
    put_labels(s, size_gate(lab, least, None) if least else lab)


MIN_D, MAX_D = 0.6, None


@op('filter-objects-by-size', ['mask'], ['labels'])
def size_filter(s, u, p):
    least = p.area(['min_size', 'min_diameter', 'min', 'min_area'], MIN_D)
    most = p.area(['max_size', 'max_diameter', 'max', 'max_area'], MAX_D)
    put_labels(s, size_gate(labels_of(s), least, most))


@op('regionprops-descriptor-gate', ['mask'], ['labels', 'table'])
def descriptor_gate(s, u, p):
    least = p.area(['area_min', 'min_area', 'size_min', 'min_diameter'], MIN_D)
    most = p.area(['area_max', 'max_area', 'size_max', 'max_diameter'], MAX_D)
    lab = size_gate(labels_of(s), least, most)
    put_labels(s, lab)
    s['table'] = table_of(lab, intensity(s), ('label', 'area', 'eccentricity', 'solidity', 'orientation',
                                              'intensity_mean', 'intensity_max'))


@op('remove-border-objects', ['mask'], ['labels'])
def clear_border(s, u, p):
    from skimage.segmentation import clear_border as cb
    lab = labels_of(s)
    put_labels(s, relabel(lab, np.unique(cb(lab, buffer_size=int(round(p.size(['margin'], 0, lo=0)))))[1:]))


@op('analyze-particles', ['mask'], ['labels', 'table'])
def analyze_particles(s, u, p):
    from skimage.segmentation import clear_border as cb
    lab = ndi.label(s['mask'], structure=np.ones((3, 3)))[0]
    lab = size_gate(lab, p.area(['min_area', 'area_min', 'min_size'], MIN_D), p.area(['max_area', 'area_max'], MAX_D))
    if p.text(['exclude_edges'], 'false', {'true', 'false'}) == 'true':
        lab = relabel(lab, np.unique(cb(lab))[1:])
    circ = p.num(['min_circularity'], None)
    t = table_of(lab, intensity(s), ('label', 'area', 'perimeter', 'centroid', 'intensity_mean'))
    if circ is not None:
        c = 4 * np.pi * t['area'] / np.maximum(t['perimeter'], 1) ** 2
        lab = relabel(lab, t['label'][c >= circ])
        t = table_of(lab, intensity(s), ('label', 'area', 'perimeter', 'centroid', 'intensity_mean'))
    put_labels(s, lab)
    s['table'] = t


@op('marker-watershed-distance', ['mask'], ['labels'])
def distance_watershed(s, u, p):
    from skimage.feature import peak_local_max
    from skimage.segmentation import watershed
    d = ndi.distance_transform_edt(s['mask'])
    comp = ndi.label(s['mask'])[0]
    r = p.size(['min_distance', 'radius'], 0.75, lo=1)
    pk = peak_local_max(ndi.gaussian_filter(d, 0.5), min_distance=int(round(r)), labels=comp, exclude_border=False)
    mk = np.zeros(d.shape, int)
    mk[tuple(pk.T)] = np.arange(1, len(pk) + 1)
    put_labels(s, watershed(-d, mk, mask=s['mask']))


@op('seeded-watershed', ['img'], ['labels'])
def seeded_watershed(s, u, p):
    from skimage.segmentation import watershed
    if s.get('points') is not None and len(s['points']):
        mk = np.zeros(s['img'].shape, int)
        yx = np.clip(np.round(s['points']).astype(int), 0, np.array(s['img'].shape) - 1)
        mk[tuple(yx.T)] = np.arange(1, len(yx) + 1)
    elif s.get('labels') is not None:
        mk = s['labels']
    else:
        raise ValueError('seeded-watershed needs points or labels as seeds')
    put_labels(s, watershed(-s['img'], mk, mask=s.get('mask')))


@op('expand-labels-voronoi', ['mask'], ['labels'])
def expand_labels(s, u, p):
    from skimage.segmentation import expand_labels as ex
    put_labels(s, ex(labels_of(s), distance=p.size(['distance'], 1.0)))


# ---------- img -> points ----------

@op('peak-local-max', ['img'], ['points'])
def peaks(s, u, p):
    from skimage.feature import peak_local_max
    r = p.size(['min_distance', 'radius', 'neighbourhood', 'exclusion'], 0.75, lo=1)
    lab = s['mask'].astype(int) if s.get('mask') is not None and s['mask'].any() else None
    s['points'] = peak_local_max(s['img'], min_distance=int(round(r)), threshold_rel=p.num(['threshold_rel'], 0.2),
                                 labels=lab, exclude_border=False).astype(float).reshape(-1, 2)


@op('h-maxima', ['img'], ['points', 'mask'])
def h_maxima(s, u, p):
    from skimage.morphology import h_maxima as hm, local_maxima
    x = s['img'] if p.text(['kind'], 'maxima', {'maxima', 'minima'}) == 'maxima' else -s['img']
    h = p.num(['h'], 0.5 * float(x.std()))
    peaks = local_maxima(x) if h <= 0 else hm(x, h).astype(bool)
    lab, n = ndi.label(peaks)
    s['points'] = np.array(ndi.center_of_mass(peaks, lab, range(1, n + 1))).reshape(-1, 2)
    put_mask(s, peaks)


# ---------- labels -> table ----------

@op('measure-regions', ['img'], ['table'])
def measure_regions(s, u, p):
    whole = s.get('labels') is None and s.get('mask') is None
    lab = np.ones(s['img'].shape, np.int32) if whole else labels_of(s)
    s['table'] = table_of(lab, intensity(s), ('label', 'area', 'centroid', 'intensity_mean'))


@op('measure-object-intensity', ['mask'], ['table'])
def measure_intensity(s, u, p):
    lab = labels_of(s)
    t = table_of(lab, intensity(s), ('label', 'area', 'intensity_mean', 'intensity_min', 'intensity_max'))
    t['intensity_integrated'] = t['intensity_mean'] * t['area']
    t['intensity_std'] = np.array([intensity(s)[lab == i].std() for i in t['label']])
    s['table'] = t


@op('measure-object-shape', ['mask'], ['table'])
def measure_shape(s, u, p):
    t = table_of(labels_of(s), None, ('label', 'area', 'perimeter', 'eccentricity', 'solidity', 'major_axis_length',
                                      'minor_axis_length', 'feret_diameter_max'))
    t['circularity'] = 4 * np.pi * t['area'] / np.maximum(t['perimeter'], 1) ** 2
    s['table'] = t


def load_book():
    ops = yaml.safe_load(open(os.path.join(HERE, 'ops.yaml'), encoding='utf-8'))
    pool = yaml.safe_load(open(os.path.join(HERE, '..', 'trick_pool', 'pool.yaml'), encoding='utf-8'))
    pool = {e['id']: e for e in pool}
    return ops, pool


register_tricks(*load_book())


# ---------- the chain ----------

def run_chain(recipe, img, u, channels=None):
    """Run every step in order. Returns (state, log, whole): one log line per step, and whether all of them ran."""
    img = np.asarray(img, dtype=float)
    state = {'img': img, 'channels': list(channels) if channels is not None else [img]}
    if np.unique(img).size <= 2:
        state['mask'] = img > img.min()
    log, whole = [], True
    for i, step in enumerate(recipe['steps'], 1):
        oid, params = step['op'], step.get('params') or {}
        if oid in NEVER or oid not in OPS:
            log.append(f'{i}. {oid}: {NEVER.get(oid, "skipped-not-runnable")}')
            whole = False
            continue
        try:
            state = OPS[oid](state, u, **params)
        except Exception as e:
            log.append(f'{i}. {oid}: failed ({type(e).__name__}: {e})')
            whole = False
            continue
        notes = state.pop('notes', [])
        log.append(f'{i}. {oid}: ran' + (f' ({"; ".join(notes)})' if notes else ''))
    return state, log, whole


# ---------- the CLI ----------

def load_image(path):
    """(img, channels) of a 2-D file: one channel, RGB, or a channel-first stack of at most 5."""
    if path.lower().endswith(('.tif', '.tiff')):
        import tifffile
        a = np.asarray(tifffile.imread(path), dtype=float)
    else:
        from PIL import Image
        a = np.asarray(Image.open(path), dtype=float)
    a = np.squeeze(a)
    if a.ndim == 2:
        return a, [a]
    if a.ndim == 3 and a.shape[-1] in (3, 4):
        ch = [a[..., i] for i in range(3)]
        return np.mean(ch, axis=0), ch
    if a.ndim == 3 and a.shape[0] <= 5:
        ch = list(a)
        return ch[0], ch
    raise ValueError(f'{path} is not a 2-D image (shape {a.shape})')


CANDIDATES = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 0], [0, 1, 1]], float)


def overlay_colour(rgb):
    """The candidate colour least like the image's own bright pixels (cosine in RGB), as an RGB triple in 0-1."""
    px = rgb.reshape(-1, 3)
    bright = px[px.sum(1) >= np.quantile(px.sum(1), 0.9)]
    bright = bright[bright.sum(1) > 0]
    if not len(bright):
        return CANDIDATES[0]
    b = bright / np.linalg.norm(bright, axis=1, keepdims=True)
    c = CANDIDATES / np.linalg.norm(CANDIDATES, axis=1, keepdims=True)
    return CANDIDATES[int(np.argmin((b @ c.T).max(axis=0)))]


def render(img, channels, state):
    from skimage.segmentation import find_boundaries
    norm = lambda x: np.clip((x - np.quantile(x, 0.005)) / max(np.ptp(np.quantile(x, [0.005, 0.995])), 1e-12), 0, 1)
    rgb = np.stack([norm(np.asarray(c, float)) for c in channels[:3]], -1) if len(channels) >= 3 else \
        np.repeat(norm(img)[..., None], 3, -1)
    colour = overlay_colour(rgb)
    if state.get('labels') is not None:
        edge = find_boundaries(state['labels'], mode='inner')
    elif state.get('mask') is not None:
        edge = find_boundaries(state['mask'], mode='inner')
    else:
        edge = np.zeros(img.shape, bool)
    out = rgb.copy()
    out[edge] = colour
    for y, x in np.round(state.get('points', np.zeros((0, 2)))).astype(int):
        out[max(0, y - 2):y + 3, x] = colour
        out[y, max(0, x - 2):x + 3] = colour
    return (out * 255).astype(np.uint8), colour


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('recipe')
    ap.add_argument('image')
    ap.add_argument('--u', type=float, required=True, help='the object scale in pixels')
    ap.add_argument('--out', default='.')
    a = ap.parse_args(argv)
    sys.path.insert(0, HERE)
    import match
    recipe = next((r for r in match.Book().recipes if r['id'] == a.recipe), None)
    if recipe is None:
        sys.exit(f'no recipe {a.recipe}')
    img, channels = load_image(a.image)
    state, log, whole = run_chain(recipe, img, a.u, channels)
    print('\n'.join(log))
    if state.get('labels') is not None:
        found = f'{int(state["labels"].max())} objects'
    elif state.get('points') is not None:
        found = f'{len(state["points"])} objects (points)'
    else:
        found = 'no objects'
    frac = f'{state["mask"].mean():.3f}' if state.get('mask') is not None else 'n/a'
    skipped = sum(' ran' not in line for line in log)
    print(f'{recipe["id"]}: {"whole" if whole else f"{skipped} of {len(log)} steps did not run"}; '
          f'{found}; mask fraction {frac}')
    from PIL import Image
    os.makedirs(a.out, exist_ok=True)
    png, colour = render(img, channels, state)
    path = os.path.join(a.out, f'{recipe["id"]}.png')
    Image.fromarray(png).save(path)
    print(f'overlay {path} in RGB {tuple(int(c) for c in colour * 255)}')


if __name__ == '__main__':
    sys.exit(main())
