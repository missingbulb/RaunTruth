"""Microglia somata on one widefield plane's Iba1 channel (docs/ALGORITHM.md, M1): a soma is a compact Iba1 blob a
few µm across, so it is a peak of a difference of Gaussians tuned to that size, standing well above the plane's own
spread of that filter; each peak is one cell, its radius measured at half its height over the local background.

Every size here is in µm, turned into pixels by the file's own pixel size. Constants tagged [scale] are physical
priors of microglia somata at this magnification, not of the image's pixels: the first thing to revisit on data of
another kind (a z-projection, a 40x objective, another species).
"""
import numpy as np
from scipy import ndimage as ndi

import undamaged

# [scale] the soma's blob scale: an inner Gaussian near a soma's own sigma (a 6.8 µm median half-maximum diameter,
# docs/DATA-REVIEW.md), an outer one about twice as wide, so processes (≈2 µm wide) and haze cancel
INNER_UM, OUTER_UM = 2.0, 4.7
# [scale] two peaks nearer than this are one soma: about one soma radius
SEPARATION_UM = 4.0
# [scale] how far from its peak a soma's half-height region is looked for, and the background's own scale
WINDOW_UM, BACKGROUND_UM = 8.0, 12.0
# the smoothing a soma's half-height is measured on: about the blur of the processes, so pixel noise does not cut it
PROFILE_UM = 0.7


def robust_spread(x):
    """(median, the median absolute deviation scaled to a normal's sigma) of an array."""
    med = float(np.median(x))
    return med, 1.4826 * float(np.median(np.abs(x - med)))


def blob_response(iba1, um):
    """The difference of Gaussians at a soma's scale, in the image's counts."""
    a = iba1.astype(np.float32)
    return ndi.gaussian_filter(a, INNER_UM / um) - ndi.gaussian_filter(a, OUTER_UM / um)


def peaks(response, um, level, bad=None):
    """(y, x, strength) of every local maximum of the response standing `level` robust sigmas above its median;
    strength in those sigmas. A flat-topped maximum is one peak, at its centre."""
    med, spread = robust_spread(undamaged.sound(response, bad))
    if spread <= 0:
        return np.zeros((0, 3))
    sep = max(1, int(round(SEPARATION_UM / um)))
    top = (response == ndi.maximum_filter(response, size=2 * sep + 1)) & (response > med + level * spread)
    lab, n = ndi.label(top)
    if not n:
        return np.zeros((0, 3))
    at = np.array(ndi.center_of_mass(top, lab, range(1, n + 1)), float).reshape(-1, 2)
    strength = (np.array(ndi.maximum(response, lab, range(1, n + 1)), float) - med) / spread
    return np.column_stack([at, strength])


def radii(iba1, um, at):
    """Each soma's radius in pixels: the area around its peak above half its height over the local background,
    as a disc; None where the region reaches the edge of its window (not a blob at this scale)."""
    a = iba1.astype(np.float32)
    profile = ndi.gaussian_filter(a, PROFILE_UM / um)
    background = ndi.gaussian_filter(a, BACKGROUND_UM / um)
    w = max(2, int(round(WINDOW_UM / um)))
    H, W = a.shape
    out = []
    for y, x in at:
        cy, cx = int(round(y)), int(round(x))
        y0, y1, x0, x1 = max(0, cy - w), min(H, cy + w + 1), max(0, cx - w), min(W, cx + w + 1)
        win = profile[y0:y1, x0:x1]
        top, bg = float(profile[cy, cx]), float(background[cy, cx])
        if top <= bg:
            out.append(None)
            continue
        lab, _ = ndi.label(win >= bg + (top - bg) / 2)
        region = lab == lab[cy - y0, cx - x0]
        rows, cols = np.nonzero(region)
        clipped = rows.min() == 0 or cols.min() == 0 or rows.max() == win.shape[0] - 1 or cols.max() == win.shape[1] - 1
        out.append(None if clipped else float(np.sqrt(region.sum() / np.pi)))
    return out


def half_height(iba1, um, x, y, box):
    """The soma's half-maximum region, within box [x0, y0, x1, y1]: the pixels joined to its centre standing above
    half its height over the local background (as radii measures it), a bool array of the box's size."""
    x0, y0, x1, y1 = box
    H, W = iba1.shape
    pad = int(np.ceil(BACKGROUND_UM / um))
    X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
    a = iba1[Y0:Y1, X0:X1].astype(np.float32)
    profile = ndi.gaussian_filter(a, PROFILE_UM / um)
    background = ndi.gaussian_filter(a, BACKGROUND_UM / um)
    cy, cx = int(round(y)) - Y0, int(round(x)) - X0
    cy, cx = min(max(cy, 0), a.shape[0] - 1), min(max(cx, 0), a.shape[1] - 1)
    top, bg = float(profile[cy, cx]), float(background[cy, cx])
    out = np.zeros((y1 - y0, x1 - x0), bool)
    if top <= bg:
        return out
    lab, _ = ndi.label(profile >= bg + (top - bg) / 2)
    region = lab == lab[cy, cx]
    return region[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0]


def inside(poly, x, y):
    """Whether the point lies inside the polygon [[x, y], ...] (even-odd rule)."""
    q = np.asarray(poly, float)
    if len(q) < 3:
        return False
    xs, ys = q[:, 0], q[:, 1]
    xn, yn = np.roll(xs, -1), np.roll(ys, -1)
    cross = (ys > y) != (yn > y)
    with np.errstate(divide='ignore', invalid='ignore'):
        at = xs + (y - ys) * (xn - xs) / (yn - ys)
    return bool(np.count_nonzero(cross & (x < at)) % 2)


def find(iba1, um, level, damaged=(), bad=None):
    """The somata: [{x, y, r, strength}] in pixels (x across, y down), strongest first; r None where unmeasured.
    damaged: areas ([[x, y], ...] in the image's pixels) whose cells are left out."""
    found = peaks(blob_response(iba1, um), um, level, bad)
    keep = [p for p in found if not any(inside(d, p[1], p[0]) for d in damaged or ())]
    found = np.array(keep).reshape(-1, 3)
    found = found[np.argsort(-found[:, 2], kind='stable')]
    rs = radii(iba1, um, found[:, :2])
    return [dict(x=round(float(x), 2), y=round(float(y), 2), r=None if r is None else round(r, 2),
                 strength=round(float(s), 2)) for (y, x, s), r in zip(found, rs)]
