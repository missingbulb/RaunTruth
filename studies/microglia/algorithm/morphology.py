"""One microglia's shape from its mask (docs/research/morphology.md): its soma, its processes and how they spread, in numpy and
scipy alone, as the page's Python must.

    measure(mask, um, centre) -> {metric: value}       every metric of one cell, sizes in µm
    sholl(mask, um, centre, soma)  -> [(r, n)]          the classic concentric circles
    shells(mask, um, soma)         -> [(d, n)]          the same count on shells of path distance from the soma's edge

mask is the cell's pixels (a bool array), centre (x, y) its soma's centre in the mask's own pixels. Constants tagged
[scale] are priors of microglia at this magnification.
"""
import numpy as np
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

EIGHT = np.ones((3, 3), bool)
# [scale] a process is at most this wide: the soma is what is left of the cell once everything thinner is opened away
PROCESS_UM = 1.6
# the rings' step and how far beyond the soma's edge the first ring lies (docs/research/morphology.md: 1 µm each)
STEP_UM, FIRST_UM = 1.0, 1.0
# [scale] a branch shorter than this, from a tip to where it joins, is the outline's roughness, not a process
SPUR_UM = 2.0


def disc(r):
    r = max(0, int(np.ceil(r)))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    return yy ** 2 + xx ** 2 <= r * r + r


def soma_of(mask, um, centre):
    """The soma: the cell opened by a disc wider than any process, the piece holding the centre (else the largest),
    within the cell; the disc's own reach where nothing is left."""
    cx, cy = int(round(centre[0])), int(round(centre[1]))
    k = disc(PROCESS_UM / um)
    body = ndi.binary_opening(np.pad(mask, k.shape[0]), k)[k.shape[0]:-k.shape[0], k.shape[0]:-k.shape[0]] & mask
    lab, n = ndi.label(body, EIGHT)
    if n:
        inside = 0 <= cy < mask.shape[0] and 0 <= cx < mask.shape[1]
        own = lab[cy, cx] if inside else 0
        if not own:
            sizes = ndi.sum(body, lab, range(1, n + 1))
            own = int(np.argmax(sizes)) + 1
        return lab == own
    yy, xx = np.ogrid[:mask.shape[0], :mask.shape[1]]
    return ((yy - cy) ** 2 + (xx - cx) ** 2 <= (PROCESS_UM / um) ** 2) & mask


def thin(mask):
    """The mask's skeleton, one pixel wide: Zhang and Suen's thinning (1984), both sub-steps vectorised."""
    s = np.pad(mask.astype(np.uint8), 1)
    while True:
        changed = False
        for step in (0, 1):
            p2, p3, p4 = s[:-2, 1:-1], s[:-2, 2:], s[1:-1, 2:]
            p5, p6, p7 = s[2:, 2:], s[2:, 1:-1], s[2:, :-2]
            p8, p9 = s[1:-1, :-2], s[:-2, :-2]
            ring = [p2, p3, p4, p5, p6, p7, p8, p9, p2]
            b = sum(ring[:8])
            a = sum(((ring[i] == 0) & (ring[i + 1] == 1)).astype(np.uint8) for i in range(8))
            if step == 0:
                c, d = p2 * p4 * p6, p4 * p6 * p8
            else:
                c, d = p2 * p4 * p8, p2 * p6 * p8
            gone = (s[1:-1, 1:-1] == 1) & (b >= 2) & (b <= 6) & (a == 1) & (c == 0) & (d == 0)
            if gone.any():
                s[1:-1, 1:-1][gone] = 0
                changed = True
        if not changed:
            return s[1:-1, 1:-1].astype(bool)


def neighbours(skel):
    return ndi.convolve(skel.astype(np.uint8), EIGHT.astype(np.uint8), mode='constant') - skel


def crossings(skel):
    """Each pixel's crossing number: how many separate runs of the skeleton its eight neighbours hold, so 1 at an
    end, 2 along a branch and 3 or more where branches meet, however the thinning stepped."""
    s = np.pad(skel.astype(np.int8), 1)
    ring = [s[:-2, 1:-1], s[:-2, 2:], s[1:-1, 2:], s[2:, 2:], s[2:, 1:-1], s[2:, :-2], s[1:-1, :-2], s[:-2, :-2]]
    return sum(((ring[i] == 0) & (ring[(i + 1) % 8] == 1)).astype(np.int8) for i in range(8))


def skeleton_length(k):
    """A skeleton's length in pixels: each orthogonal step 1, each diagonal step √2, a diagonal left out where an
    orthogonal pair of steps already joins its ends."""
    k = k.astype(bool)
    o = np.count_nonzero(k[:, 1:] & k[:, :-1]) + np.count_nonzero(k[1:] & k[:-1])
    d1 = k[1:, 1:] & k[:-1, :-1] & ~k[1:, :-1] & ~k[:-1, 1:]
    d2 = k[1:, :-1] & k[:-1, 1:] & ~k[1:, 1:] & ~k[:-1, :-1]
    return o + np.sqrt(2) * (np.count_nonzero(d1) + np.count_nonzero(d2))


def path_distance(mask, start, um):
    """Each pixel's distance in µm along the mask from the nearest start pixel (np.inf where it cannot reach), steps
    to the eight neighbours weighted by their length."""
    idx = -np.ones(mask.shape, np.int64)
    ys, xs = np.nonzero(mask)
    idx[ys, xs] = np.arange(ys.size)
    rows, cols, w = [], [], []
    H, W = mask.shape
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        y2, x2 = ys + dy, xs + dx
        ok = (y2 >= 0) & (y2 < H) & (x2 >= 0) & (x2 < W)
        ok[ok] = mask[y2[ok], x2[ok]]
        rows.append(idx[ys[ok], xs[ok]]); cols.append(idx[y2[ok], x2[ok]])
        w.append(np.full(ok.sum(), np.hypot(dy, dx) * um))
    rows, cols, w = np.concatenate(rows), np.concatenate(cols), np.concatenate(w)
    g = coo_matrix((np.concatenate([w, w]), (np.concatenate([rows, cols]), np.concatenate([cols, rows]))),
                   shape=(ys.size, ys.size)).tocsr()
    src = idx[start & mask]
    out = np.full(mask.shape, np.inf)
    if src.size:
        d = dijkstra(g, indices=src, min_only=True)
        out[ys, xs] = d
    return out


def sholl(mask, um, centre, soma):
    """[(r µm, n)]: on each circle about the centre, from the soma's equivalent radius plus FIRST_UM, a STEP_UM
    apart, the number of separate runs of the cell it crosses (the Fiji plugin's count of foreground clusters)."""
    cx, cy = centre
    r0 = np.sqrt(soma.sum() / np.pi) * um + FIRST_UM
    ys, xs = np.nonzero(mask)
    far = float(np.hypot(xs - cx, ys - cy).max()) * um if xs.size else 0.0
    out = []
    r = r0
    while r <= far + STEP_UM:
        rp = r / um
        n = max(16, int(np.ceil(2 * np.pi * rp * 2)))
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        px, py = np.rint(cx + rp * np.cos(t)).astype(int), np.rint(cy + rp * np.sin(t)).astype(int)
        ok = (px >= 0) & (py >= 0) & (px < mask.shape[1]) & (py < mask.shape[0])
        on = np.zeros(n, bool)
        on[ok] = mask[py[ok], px[ok]]
        runs = int(np.count_nonzero(on & ~np.roll(on, 1))) if not on.all() else 1
        out.append((round(r, 3), runs))
        r += STEP_UM
    return out


def shells(mask, um, soma, g=None):
    """[(d µm, n)]: on each shell of path distance from the soma's edge, from FIRST_UM, STEP_UM thick, the number
    of separate pieces of the cell in it: each process counted once however it curves (docs/research/morphology.md)."""
    if g is None:
        g = path_distance(mask, soma, um)
    reach = g[np.isfinite(g) & ~soma]
    out = []
    if not reach.size:
        return out
    d = FIRST_UM
    while d <= reach.max():
        band = (g >= d) & (g < d + STEP_UM) & ~soma
        out.append((round(d, 3), int(ndi.label(band, EIGHT)[1])))
        d += STEP_UM
    return out


def profile(rows):
    """The usual numbers of a Sholl profile [(r, n)]: max, where, the last radius crossed, sum, area under it."""
    if not rows:
        return dict(max=0, at=None, reach=None, sum=0, auc=0.0)
    r, n = np.array(rows, float).T
    k = int(np.argmax(n))
    hit = np.nonzero(n)[0]
    return dict(max=int(n[k]), at=round(float(r[k]), 2), reach=round(float(r[hit[-1]]), 2) if hit.size else None,
                sum=int(n.sum()), auc=round(float(n.sum() * STEP_UM), 2))


def hull_area(points):
    """The area of the convex hull of points [(x, y)] (Andrew's monotone chain), and its two principal spans."""
    p = np.unique(np.asarray(points, float), axis=0)
    if len(p) < 3:
        return 0.0, (0.0, 0.0)
    p = p[np.lexsort((p[:, 1], p[:, 0]))]

    def half(q):
        h = []
        for x in q:
            while len(h) >= 2 and ((h[-1][0] - h[-2][0]) * (x[1] - h[-2][1])
                                   - (h[-1][1] - h[-2][1]) * (x[0] - h[-2][0])) <= 0:
                h.pop()
            h.append(x)
        return h
    hull = np.array(half(p)[:-1] + half(p[::-1])[:-1])
    x, y = hull[:, 0], hull[:, 1]
    area = 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))
    c = hull - hull.mean(0)
    ev, vec = np.linalg.eigh(np.cov(c.T))
    spans = [float(np.ptp(c @ vec[:, i])) for i in (1, 0)]
    return area, tuple(spans)


def measure(mask, um, centre, soma=None):
    """Every metric of one cell (docs/research/morphology.md), sizes in µm and µm²; the classic and the path-distance Sholl
    profiles as [(r, n)]. soma: the soma's pixels where known (the half-maximum region, somata.py), else the cell opened
    by a disc wider than a process."""
    mask = np.asarray(mask, bool)
    a2 = um * um
    body = soma_of(mask, um, centre)
    soma = soma & mask if soma is not None and (soma & mask).any() else body
    # the processes start where the cell's thick body ends, which in a blurred plane holds the soma and its trunks
    body = body | soma
    g = path_distance(mask, body, um)
    skel = thin(mask)
    out_skel = skel & ~ndi.binary_dilation(body, EIGHT)
    cn, nb = crossings(skel), neighbours(skel)
    # tips: the skeleton's ends off the soma, each at the end of a branch longer than the outline's roughness
    ends = out_skel & ((cn == 1) | (nb == 1))
    tips = int(np.count_nonzero(ends & (g >= SPUR_UM)))
    junctions = int(ndi.label(out_skel & (cn >= 3), EIGHT)[1])
    length = skeleton_length(out_skel)
    ring = shells(mask, um, body, g)
    circles = sholl(mask, um, centre, body)
    ys, xs = np.nonzero(mask & ~ndi.binary_erosion(mask, EIGHT, border_value=0))
    hull, spans = hull_area(np.column_stack([xs, ys])) if xs.size else (0.0, (0.0, 0.0))
    peri = np.count_nonzero(mask & ~ndi.binary_erosion(mask, EIGHT, border_value=0))
    sp = np.count_nonzero(soma & ~ndi.binary_erosion(soma, EIGHT, border_value=0))
    reach = g[np.isfinite(g)]
    area, soma_area = float(mask.sum() * a2), float(soma.sum() * a2)
    geo, euc = profile(ring), profile(circles)
    return dict(
        area=round(area, 2), soma_area=round(soma_area, 2),
        soma_circularity=round(float(4 * np.pi * soma.sum() / sp ** 2), 3) if sp else None,
        soma_fraction=round(soma_area / area, 3) if area else None, body_area=round(float(body.sum() * a2), 2),
        hull_area=round(hull * a2, 2), solidity=round(float(mask.sum() / hull), 3) if hull else None,
        span_ratio=round(spans[1] / spans[0], 3) if spans[0] else None,
        perimeter=round(float(peri * um), 2),
        primary=ring[0][1] if ring else 0, tips=tips, junctions=junctions,
        length=round(float(length * um), 2), longest=round(float(reach.max()), 2) if reach.size else 0.0,
        sholl_max=euc['max'], sholl_at=euc['at'], sholl_reach=euc['reach'], sholl_auc=euc['auc'],
        sholl_primary=circles[0][1] if circles else 0,
        shell_max=geo['max'], shell_at=geo['at'], shell_reach=geo['reach'], shell_auc=geo['auc'],
        sholl=circles, shells=ring)
