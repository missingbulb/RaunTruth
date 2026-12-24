"""Each microglia's outline on one widefield plane (docs/ALGORITHM.md, M2): a soma is a compact Iba1 blob with a DAPI
nucleus at its centre; its cell is the Iba1 foreground reached from that soma before any other's, by the brightest path.

Every size is in µm, turned into pixels by the file's own pixel size; constants tagged [scale] are priors of microglia
at this magnification, not of the pixels.
"""
import numpy as np
from scipy import ndimage as ndi

import somata
import undamaged

EIGHT = np.ones((3, 3), bool)
# [scale] the haze's scale: anything broader than a cell's arbor is background
BACKGROUND_UM = 15.0
# the smoothing the foreground is cut on: under a process's width, over the pixel noise
FOREGROUND_UM = 0.5
# Iba1 foreground by hysteresis, in robust sigmas of the plane's noise: a pixel HIGH above the haze belongs, and so
# does one LOW above it connected to it, or one on a process (RIDGE_LOW) above the haze
LOW, HIGH = 2.0, 5.0
# [scale] the processes' Gaussian widths, and how far above the plane's ridge texture a process stands, in robust sigmas
RIDGE_UM, RIDGE_LOW = (0.6, 1.0), 2.5
# [scale] a nucleus's blur, and how near a soma's centre its DAPI must stand
NUCLEUS_UM, NUCLEUS_REACH_UM = 1.0, 3.0
# DAPI at the soma's centre, in robust sigmas of the plane's DAPI above its haze: 84% of 8σ somata reach it on
# section 112-3, against 23% of random places there (docs/ALGORITHM.md, M2)
NUCLEUS_LEVEL = 4.0
# [scale] the farthest a cell's processes reach from its soma's centre: a ramified hippocampal microglia's arbor radius
REACH_UM = 40.0
# the Iba1 levels, in robust sigmas over the haze, the cells grow through in turn, the brightest first
GROW_LEVELS = (8.0, 5.0, 3.0, 1.5, 0.0)
# [scale] the least a cell is: under this it is a soma with nothing of its arbor in focus, kept, with its soma alone
MIN_AREA_UM2 = 20.0
# [scale] a soma's radius where it was not measured (docs/DATA-REVIEW.md: a 6.8 µm median diameter)
SOMA_UM = 3.4


def robust(x):
    return somata.robust_spread(x)


def flat(plane, um, bad=None):
    """The plane over its haze: the plane less its broad background, smoothed under a process's width; and the
    robust sigma of its noise."""
    a = plane.astype(np.float32)
    s = ndi.gaussian_filter(a, FOREGROUND_UM / um) - ndi.gaussian_filter(a, BACKGROUND_UM / um)
    # the noise's spread from the pixels at or below the haze, mirrored: the bright side is the signal's
    v = undamaged.sound(s, bad)
    low = v[v <= np.median(v)]
    med = float(np.median(v))
    spread = 1.4826 * float(np.median(med - low)) if low.size else 1.0
    return s - med, max(spread, 1e-6)


def ridges(plane, um, bad=None):
    """How much each pixel lies on a bright thin line, a process, in robust sigmas: the Hessian's most negative
    eigenvalue, scale-normalised, at the processes' widths, the larger of the scales."""
    a = plane.astype(np.float32)
    best = None
    for s_um in RIDGE_UM:
        s = s_um / um
        xx = ndi.gaussian_filter(a, s, order=(0, 2))
        yy = ndi.gaussian_filter(a, s, order=(2, 0))
        xy = ndi.gaussian_filter(a, s, order=(1, 1))
        lam = 0.5 * (xx + yy - np.sqrt((xx - yy) ** 2 + 4 * xy * xy))
        r = np.maximum(-lam, 0) * s * s
        best = r if best is None else np.maximum(best, r)
    med, spread = robust(undamaged.sound(best, bad))
    return (best - med) / max(spread, 1e-6)


def foreground(iba1, um, bad=None):
    s, spread = flat(iba1, um, bad)
    z, rz = s / spread, ridges(iba1, um, bad)
    weak = (z > LOW) | ((rz > RIDGE_LOW) & (z > 0))
    strong = z > HIGH
    lab, n = ndi.label(weak, EIGHT)
    keep = np.zeros(n + 1, bool)
    keep[np.unique(lab[strong])] = True
    keep[0] = False
    return keep[lab], s, spread


def nuclei_at(dapi, um, at, bad=None):
    """Each soma centre's DAPI over the haze, in robust sigmas, the best within NUCLEUS_REACH_UM; and where."""
    a = dapi.astype(np.float32)
    s = ndi.gaussian_filter(a, NUCLEUS_UM / um) - ndi.gaussian_filter(a, BACKGROUND_UM / um)
    med, spread = robust(undamaged.sound(s, bad))
    spread = max(spread, 1e-6)
    z = (s - med) / spread
    w = max(1, int(round(NUCLEUS_REACH_UM / um)))
    H, W = z.shape
    yy, xx = np.mgrid[-w:w + 1, -w:w + 1]
    disc = yy ** 2 + xx ** 2 <= w * w
    out = []
    for y, x in at:
        cy, cx = int(round(y)), int(round(x))
        y0, y1, x0, x1 = max(0, cy - w), min(H, cy + w + 1), max(0, cx - w), min(W, cx + w + 1)
        win = np.where(disc[y0 - cy + w:y1 - cy + w, x0 - cx + w:x1 - cx + w], z[y0:y1, x0:x1], -np.inf)
        k = int(np.argmax(win))
        ky, kx = divmod(k, win.shape[1])
        out.append((float(win.flat[k]), (x0 + kx, y0 + ky)))
    return out


def grow(markers, z, fg, steps):
    """The somata's labels grown over the foreground, the brightest first: at each of GROW_LEVELS, in robust sigmas,
    each piece of the foreground at least that bright joins the one cell it touches; a piece two or more cells touch
    is shared out a pixel at a time, each cell spreading into it as far as it reaches first (a tie to the larger
    label). steps bounds that spread."""
    lab = markers.copy()
    for lv in GROW_LEVELS:
        cc, n = ndi.label(fg & (z >= lv) | (lab > 0), EIGHT)
        if not n:
            continue
        on = lab > 0
        pairs = np.unique(cc[on].astype(np.int64) * (lab.max() + 1) + lab[on])
        comp, who = pairs // (lab.max() + 1), pairs % (lab.max() + 1)
        count = np.bincount(comp, minlength=n + 1)
        sole = np.zeros(n + 1, np.int32)
        one = count[comp] == 1
        sole[comp[one]] = who[one]
        free = lab == 0
        fill = sole[cc]
        lab[free & (fill > 0)] = fill[free & (fill > 0)]
        boxes = ndi.find_objects(cc)
        for k in np.nonzero(count > 1)[0]:
            sl = boxes[k - 1]
            part, sub = cc[sl] == k, lab[sl]
            for _ in range(steps):
                gap = part & (sub == 0)
                if not gap.any():
                    break
                near = ndi.grey_dilation(sub, footprint=EIGHT)
                take = gap & (near > 0)
                if not take.any():
                    break
                sub[take] = near[take]
    return lab


def markers_of(cells, shape, um):
    """Each soma's core, a disc of most of its radius, labelled by its place in the list from 1."""
    H, W = shape
    markers = np.zeros(shape, np.int32)
    for k, c in enumerate(cells):
        r = (c['r'] or SOMA_UM / um) * 0.6
        x0, y0 = max(0, int(c['x'] - r - 1)), max(0, int(c['y'] - r - 1))
        x1, y1 = min(W, int(c['x'] + r + 2)), min(H, int(c['y'] + r + 2))
        yy, xx = np.ogrid[y0:y1, x0:x1]
        markers[y0:y1, x0:x1][(yy - c['y']) ** 2 + (xx - c['x']) ** 2 <= r * r] = k + 1
    return markers


def find(planes, um, level=6.0, damaged=(), bad=None):
    """The cells: [{x, y, r, strength, nucleus, dapi, box, mask}], strongest first, box [x0, y0, x1, y1] in the image's
    pixels and mask the cell's pixels in it; and the Iba1 foreground. A soma counts only with a nucleus at its centre;
    each cell is the foreground its soma reaches first, within REACH_UM of it, the piece joined to the soma."""
    dapi, iba1 = planes[0], planes[1]
    found = somata.find(iba1, um, level, damaged, bad)
    cells = []
    for c, (z, p) in zip(found, nuclei_at(dapi, um, [(c['y'], c['x']) for c in found], bad)):
        if z >= NUCLEUS_LEVEL:
            cells.append(dict(c, dapi=round(z, 2), nucleus=[int(p[0]), int(p[1])]))
    fg, s, spread = foreground(iba1, um, bad)
    H, W = fg.shape
    reach = REACH_UM / um
    lab = grow(markers_of(cells, (H, W), um), s / spread, fg, int(np.ceil(reach)))
    for k, c in enumerate(cells):
        x0, y0 = max(0, int(c['x'] - reach)), max(0, int(c['y'] - reach))
        x1, y1 = min(W, int(c['x'] + reach) + 1), min(H, int(c['y'] + reach) + 1)
        yy, xx = np.ogrid[y0:y1, x0:x1]
        near = (yy - c['y']) ** 2 + (xx - c['x']) ** 2
        m = (lab[y0:y1, x0:x1] == k + 1) & (near <= reach * reach)
        cc, _ = ndi.label(m, EIGHT)
        own = cc[min(int(round(c['y'])) - y0, y1 - y0 - 1), min(int(round(c['x'])) - x0, x1 - x0 - 1)]
        m = ndi.binary_fill_holes(cc == own) if own else np.zeros_like(m)
        if m.sum() * um * um < MIN_AREA_UM2:
            m = near <= (c['r'] or SOMA_UM / um) ** 2
        rows, cols = np.nonzero(m)
        c['box'] = [x0 + int(cols.min()), y0 + int(rows.min()), x0 + int(cols.max()) + 1, y0 + int(rows.max()) + 1]
        c['mask'] = m[rows.min():rows.max() + 1, cols.min():cols.max() + 1]
    return cells, fg
