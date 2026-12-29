"""CD68 on one widefield plane (docs/research/cd68.md): which pixels hold CD68 puncta, and how much, over the plane's own
haze and noise.

    positive(cd68, um) -> (signal, sigma)   signal: the CD68 over its local background where it is a punctum, else 0
    inside(signal, mask) -> {area_px, sum}  what of it lies in one mask

The page tallies inside and outside the cells over the summary's region from `signal` (web/model/cd68.js); the
definitions are in docs/research/cd68.md.
"""
import numpy as np
from scipy import ndimage as ndi

import undamaged

EIGHT = np.ones((3, 3), bool)
# [scale] the local background's window: wider than the largest punctum, narrow enough to follow a soma's own halo
# (a median over ~10 µm, docs/research/cd68.md)
BACKGROUND_UM = 10.0
# a punctum stands this many robust sigmas of the plane's noise above its background (fixed for the study)
LEVEL = 5.0
# [scale] a punctum is at least this many µm²: under it, a single noisy pixel or two
MIN_UM2 = 0.3
# the median is taken on the plane shrunk by this factor, which a window of BACKGROUND_UM spans many times over
SHRINK = 4


def background(a, um):
    """The plane's local median over BACKGROUND_UM, taken on the plane shrunk SHRINK-fold and grown back."""
    H, W = a.shape
    h, w = H // SHRINK * SHRINK, W // SHRINK * SHRINK
    small = a[:h, :w].reshape(h // SHRINK, SHRINK, w // SHRINK, SHRINK).mean(axis=(1, 3))
    size = max(3, int(round(BACKGROUND_UM / um / SHRINK)) | 1)
    med = ndi.median_filter(small, size=size, mode='nearest')
    big = ndi.zoom(med, (H / med.shape[0], W / med.shape[1]), order=1)
    return big[:H, :W]


def positive(cd68, um, bad=None):
    a = cd68.astype(np.float32)
    d = a - background(a, um)
    v = undamaged.sound(d, bad)
    med = float(np.median(v))
    sigma = max(1.4826 * float(np.median(np.abs(v - med))), 1e-6)
    pos = d - med > LEVEL * sigma
    lab, n = ndi.label(pos, EIGHT)
    if n:
        sizes = np.bincount(lab.ravel(), minlength=n + 1)
        keep = sizes * um * um >= MIN_UM2
        keep[0] = False
        pos = keep[lab]
    signal = np.where(pos, np.clip(d - med, 0, 65535), 0).astype(np.uint16)
    return signal, sigma


def inside(signal, box, mask):
    x0, y0, x1, y1 = box
    s = signal[y0:y1, x0:x1][mask]
    return dict(area_px=int(np.count_nonzero(s)), sum=int(s.sum(dtype=np.int64)))
