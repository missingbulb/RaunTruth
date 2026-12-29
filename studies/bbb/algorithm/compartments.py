"""The 3D compartments of one CD31 + IgG z-stack (docs/BRIEF.md, workflow steps 1-4): E the CD31-positive mask, V the
vascular compartment (E with its lumens filled), T the valid tissue, X = T - V the extravascular space, and G the
IgG-positive mask. Every size is in µm, from the file's pixel size; every level is a multiple of a plane's own robust
noise, so no constant is an intensity the samples happen to have. Masks are [Z, Y, X] booleans; bad, the stack's
damaged columns [Y, X] or None, is what no statistic counts."""
import numpy as np
from scipy import ndimage as ndi


def robust_sigma(a):
    """The noise of a mostly-background array: 1.4826 × its median absolute deviation."""
    a = np.asarray(a, dtype=np.float32)
    return float(1.4826 * np.median(np.abs(a - np.median(a))))


def _sample(plane, bad):
    """Every fourth pixel each way of a plane, the damaged ones left out: enough for its statistics."""
    p = plane[::4, ::4]
    return p if bad is None or bad[::4, ::4].all() else p[~bad[::4, ::4]]


def valid_planes(dapi, share=0.25, bad=None):
    """The planes whose DAPI 99.5th percentile reaches `share` of the brightest plane's: the stack's top and bottom
    planes, past the section's faces, fall below it. DAPI is the tissue reference (docs/BRIEF.md, Input)."""
    p = np.array([np.percentile(q, 99.5) - np.median(q) for q in (_sample(z, bad) for z in dapi)], dtype=float)
    return p >= share * p.max()


def cd31_contrast(cd31, um, smooth_um=0.4, background_um=8.0, bad=None):
    """CD31 over its plane's background in robust sigmas: smoothed by `smooth_um` (a capillary wall is ~1 µm) and by
    one plane in z, minus a blur `background_um` wide (wider than any vessel at 60×), each plane divided by its own
    noise, so a dimmer deep plane is judged on its own terms."""
    v = np.asarray(cd31, dtype=np.float32)
    s = ndi.gaussian_filter(v, (0.7, smooth_um / um, smooth_um / um))
    d = s - ndi.gaussian_filter(v, (0, background_um / um, background_um / um))
    sig = np.array([robust_sigma(_sample(p, bad)) for p in d], dtype=np.float32)
    return d / np.maximum(sig, 1e-6)[:, None, None]


def hysteresis(x, low, high):
    """Voxels above `low` connected in 3D (26-neighbours) to one above `high`: weak capillary wall kept where it
    continues a strong one, an isolated noise peak dropped unless it is strong itself."""
    lab, _ = ndi.label(x > low, np.ones((3, 3, 3), bool))
    keep = np.unique(lab[x > high])
    return np.isin(lab, keep[keep > 0])


def fill_lumens(e, um, close_um=0.5, max_lumen_um=10.0):
    """V: E with each plane's enclosed holes filled where a hole is no wider than a vessel lumen. A plane is closed by
    `close_um` first, so a wall with a gap of a pixel or two still encloses its lumen; a hole wider than a disc
    `max_lumen_um` across is parenchyma inside a vascular loop and stays out (docs/BRIEF.md, step 2)."""
    r = max(1, int(round(close_um / um)))
    disc = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r
    largest = np.pi * (max_lumen_um / 2 / um) ** 2
    v = e.copy()
    for z, p in enumerate(e):
        if not p.any():
            continue
        closed = ndi.binary_closing(p, disc, border_value=0) | p
        holes = ndi.binary_fill_holes(closed) & ~closed
        lab, n = ndi.label(holes)
        if n:
            area = np.bincount(lab.ravel())[1:]
            small = np.concatenate([[False], area <= largest])[lab]
            v[z] |= small | (closed & ndi.binary_dilation(small, disc))
    return v | e


def igg_positive(igg, um, k=4.0, smooth_um=0.3, bad=None):
    """G: IgG smoothed by `smooth_um` standing `k` robust sigmas above its plane's median. The median is the plane's
    background since IgG-positive voxels are a small minority; a per-plane level follows the stack's loss of signal
    with depth. Never fed by CD31 (docs/BRIEF.md, step 4)."""
    v = np.asarray(igg, dtype=np.float32)
    s = ndi.gaussian_filter(v, (0, smooth_um / um, smooth_um / um))
    g = np.zeros(v.shape, bool)
    levels = []
    for z, p in enumerate(s):
        q = _sample(p, bad)
        level = float(np.median(q) + k * robust_sigma(q))
        g[z] = p > level
        levels.append(round(level, 1))
    return g, levels


def fragments(e, contrast, um, z_step, small_um3=5.0):
    """E's 3D connected parts, each one a person reviews: its box, its voxels, its strength (the median contrast along
    it, in robust sigmas) and whether it is small (under `small_um3`, a capillary-scale speck). None is removed
    (docs/BRIEF.md, step 1: no minimum size; flag, do not delete)."""
    lab, n = ndi.label(e, np.ones((3, 3, 3), bool))
    out = []
    if not n:
        return out, lab
    sizes = np.bincount(lab.ravel())
    voxel_um3 = um * um * (z_step or um)
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        part = lab[sl] == i
        zz, yy, xx = np.nonzero(part)
        strength = float(np.median(contrast[sl][part]))
        vol = float(sizes[i] * voxel_um3)
        out.append(dict(id=f'f{i}', x=round(float(xx.mean()) + sl[2].start, 1), y=round(float(yy.mean()) + sl[1].start, 1),
                        z=round(float(zz.mean()) + sl[0].start, 1),
                        box=[sl[2].start, sl[1].start, sl[0].start, sl[2].stop, sl[1].stop, sl[0].stop],
                        voxels=int(sizes[i]), strength=round(strength, 2), small=bool(vol < small_um3)))
    return out, lab


def unmix(cd31, igg, floor_counts=800, share=25, bad=None):
    """CD31 less the IgG that bleeds into it: alpha × IgG over its plane's median, alpha the `share`th percentile of
    CD31's excess over IgG's among voxels where IgG stands `floor_counts` over its median. A low percentile, since many
    bright-IgG voxels are true vessel wall holding intravascular IgG and their ratio is higher than the bleed alone
    (docs/ALGORITHM.md, B2). Returns the corrected CD31 and alpha."""
    c = np.asarray(cd31, dtype=np.float32)
    g = np.asarray(igg, dtype=np.float32)
    level = lambda a: np.array([np.median(_sample(p, bad)) for p in a], np.float32)[:, None, None]
    gi, ci = g - level(g), c - level(c)
    bright = gi > floor_counts
    if bad is not None:
        bright &= ~bad
    if bright.sum() < 1000:
        return c, 0.0
    alpha = max(0.0, float(np.percentile(ci[bright] / gi[bright], share)))
    return c - alpha * np.maximum(gi, 0), alpha
