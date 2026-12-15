"""How plausible an extracted vessel graph is, judged by the image under it and by how vessels are built, and every
vessel's widths: what each version adds to its model, and the geometry the versions share.

Two kinds of evidence:

  pixels   each edge is sampled along its curve and checked against the flattened stack: how much of
           its length sits on signal, and how much brighter the curve is than the tissue beside it.
  biology  the graph's shape against invariants of cortical vessel networks
           (docs/literature/BIOLOGY-INVARIANTS.md): junctions are bifurcations, loops are many segments
           long, branches leave a junction at wide angles, and a vessel narrows in one direction only.

Widths are measured from the intensity profile across each edge, at half height, all along it, and put on its points
(req/vascular/model/point-widths): a point is added where the width changes its rate, so that the radius running
straight between the points stays near the measured one, and each point's radius is the one that fits it best.
Every version gets its widths the same way.
"""
from collections import deque

import numpy as np
from scipy import ndimage as ndi

import point_widths as pw
import vessel_model as vm

# Pixel evidence, in each stack's own noise units (vessel_model.noise_units) and in multiples of the vessel's width.
ON_SIGNAL = vm.GROW_SIGMA       # a curve sample is "on signal" where the flattened stack clears the tracing's growth level
SNAP_WIDTHS = 0.5               # the curve may sit half a width off the ridge and still be on it
BESIDE_WIDTHS = 2.0             # "the tissue beside it" is sampled two widths out on each side
SUPPORTED = 0.6                 # an edge with less than 60% of its length on signal is unsupported
# Biology (docs/literature/BIOLOGY-INVARIANTS.md; Ji 2021, Smith 2019 for mouse cortex).
SHORT_LOOP_EDGES = 2            # loops average ~8 edges and ~15% have 2-4 (Blinder 2013), so only a 2-edge loop (~1-4% of real ones) is suspect by count
LOOP_SEARCH_EDGES = 8          # loops are searched up to the mean real loop's edge count
SHORT_LOOP_UM = 100.0           # a loop under ~100 µm around is suspect whatever its count (mean real loop ~486 µm, Smith 2019)
DEGREE4_EXPECTED = 0.07         # up to ~7% of interior nodes have degree > 3; more suggests crossings traced as junctions
NARROW_DEG = 40.0               # smallest angle at a junction averages 84° in 3D (Ji 2021); under ~40° is one vessel traced twice or a shallow crossing (BIOLOGY-INVARIANTS B4)
STEEP_DEG = 50.0                # under 10% of junctions have a branch more than 50° out of the plane of the other two (Cassot 2010)
ARTERIOLE_R = 3.5               # µm; above this radius a vessel is an arteriole or venule (Ji 2021), below it a capillary
TAPER_SIG = 2.0                 # a radius slope this many standard errors from flat makes an edge's taper "known"
TAPER_MIN = 0.15                # ... and only when the ends differ by at least 15% of the mean radius
PROFILE_WIDTHS = 3.0            # the cross profile reaches this many widths either side when measuring a width
# Width points, in multiples of the vessel's own width, except the floor.
WIDTH_SMOOTH_WIDTHS = 1.0       # the measured width is smoothed along the vessel over one width (sigma): a half-height width read on one cross profile is noisy
WIDTH_TOL = 0.15                # the straight run between width points may stray from the smoothed measured width by 15% of it (TAPER_MIN's share) ...
WIDTH_TOL_FLOOR_PX = 0.5        # SCALE-DEPENDENT: ... and by half a pixel whatever the width, about how finely a half-height width is read
WIDTH_GAP_WIDTHS = 2.0          # a width point is added no nearer another point than two widths: a change of rate shorter than that is not told from noise
WIDTH_GROWTH = 0.5              # µm of radius per µm along the vessel: walls opening at ~27° each; the widths a person set break it under 1% of the time (req/vascular/model/width-growth)
MIN_MEASURED = 6                # an edge measured at fewer samples than this keeps the widths it was traced with


def flat_signal(vol, um):
    """The flattened stack in noise units: what the extractors trace on, and what edges are judged against."""
    flat, _, _ = vm.flatten(vol, um)
    return flat if flat is not None else np.zeros(vol.shape[1:], np.float32)


def edge_radius(e, nodes, degree=None):
    """Radius (µm) at the control points of edge e, 0 where the edge gives none (point_widths.control_radii)."""
    return np.nan_to_num(pw.control_radii(e, nodes, degree), nan=0.0)


def _samples(e, nodes, um, step_px=0.5, degree=None):
    """sample_edge's samples, and for each control point of e the sample it lies on (that of the point before it
    where two coincide)."""
    pts = [nodes[e['a']]] + list(e.get('via', [])) + [nodes[e['b']]]
    P = np.array([[p['x'] / um - .5, p['y'] / um - .5, p['z']] for p in pts], float)
    r = edge_radius(e, nodes, degree) / um
    keep = np.r_[True, np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1) > 1e-6]
    P, r = P[keep], r[keep]
    if len(P) < 2:
        return P, r, np.zeros(len(pts), int)
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out, rad, first = [], [], [0]
    for k in range(len(P) - 1):
        n = max(int(np.ceil(np.linalg.norm(P[k + 1, :2] - P[k, :2]) / step_px)), 2)
        t = np.linspace(0, 1, n, endpoint=False)
        out.append(vm.catmull_rom(*ext[k:k + 4], t)); rad.append(r[k] + (r[k + 1] - r[k]) * t)
        first.append(first[-1] + n)
    return np.vstack(out + [P[-1:]]), np.concatenate(rad + [r[-1:]]), np.array(first)[np.cumsum(keep) - 1]


def sample_edge(e, nodes, um, step_px=0.5, degree=None):
    """Points along edge e's curve in px (x, y), depth in slices and radius in px, about step_px apart; degree: how
    many edges meet at each node (point_widths.control_radii), without it the points' own radii."""
    xy, rad, _ = _samples(e, nodes, um, step_px, degree)
    return xy, rad


def normals(xy):
    t = np.gradient(xy, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    return np.column_stack([-t[:, 1], t[:, 0]])


def at(img, xy):
    return ndi.map_coordinates(img, [xy[..., 1], xy[..., 0]], order=1, mode='nearest')


def support(flat, xy, rad):
    """Per sample: the brightest signal within half a width of the curve, and the tissue two widths out on
    either side (the dimmer side, so a neighbouring vessel does not count as background)."""
    n = normals(xy)
    w = np.maximum(2 * rad, 2.0)[:, None]
    near = np.max([at(flat, xy + n * f * SNAP_WIDTHS * w) for f in np.linspace(-1, 1, 5)], axis=0)
    side = np.min([at(flat, xy + n * f * BESIDE_WIDTHS * w) for f in (-1, 1)], axis=0)
    return near, side


def profile_radius(flat, xy, rad):
    """Half-maximum half-width (px) of the cross profile at each sample; NaN where there is no clear ridge."""
    n = normals(xy)
    reach = np.maximum(PROFILE_WIDTHS * 2 * rad, 4.0)
    off = np.linspace(-1, 1, 61)[None, :] * reach[:, None]
    prof = at(flat, xy[:, None, :] + n[:, None, :] * off[:, :, None])
    rows = np.arange(len(xy))
    mid = np.abs(off) <= np.maximum(rad, 1.0)[:, None]
    k = np.argmax(np.where(mid, prof, -np.inf), axis=1)
    peak = prof[rows, k]
    bg = np.minimum(np.median(prof[:, :10], axis=1), np.median(prof[:, -10:], axis=1))
    half = (peak + bg) / 2
    idx = np.arange(prof.shape[1])[None, :]
    low = prof <= half[:, None]
    # the walk out from the peak stops at the first sample at or under half the peak, or at the profile's end
    L = np.where(low & (idx < k[:, None]), idx, 0).max(axis=1)
    R = np.where(low & (idx > k[:, None]), idx, prof.shape[1] - 1).min(axis=1)
    ok = (peak >= ON_SIGNAL) & (peak - bg >= ON_SIGNAL) & (L > 0) & (R < prof.shape[1] - 1)
    out = np.full(len(xy), np.nan)
    r, L, R, h = rows[ok], L[ok], R[ok], half[ok]
    xl = off[r, L] + (h - prof[r, L]) / (prof[r, L + 1] - prof[r, L] + 1e-9) * (off[r, L + 1] - off[r, L])
    xr = off[r, R - 1] + (prof[r, R - 1] - h) / (prof[r, R - 1] - prof[r, R] + 1e-9) * (off[r, R] - off[r, R - 1])
    out[ok] = (xr - xl) / 2
    return out


def taper(meas, s, rad, end_reach=(0.0, 0.0)):
    """Fit radius (px) = r0 + slope * arc length s over the measured profile widths meas, leaving out the
    stretches inside each end's junction. Returns the radius at end a and at end b, and whether the taper is known."""
    from scipy.stats import theilslopes
    L = s[-1]
    ok = np.isfinite(meas) & (s >= end_reach[0]) & (s <= L - end_reach[1])
    if ok.sum() < 6:
        r = float(np.nanmedian(meas)) if np.isfinite(meas).any() else float(np.median(rad))
        return r, r, False
    slope, icpt, lo, hi = theilslopes(meas[ok], s[ok])
    ra, rb = icpt, icpt + slope * L
    if min(ra, rb) <= 0.25:   # a fit that runs out of width is a fit to noise: fall back to the median
        r = float(np.median(meas[ok]))
        return r, r, False
    se = (hi - lo) / (2 * 1.96)
    known = abs(slope) > TAPER_SIG * se and abs(ra - rb) > TAPER_MIN * (ra + rb) / 2
    return float(ra), float(rb), bool(known)


def _smoothed(meas, s, ok, sigma):
    """meas smoothed along s over sigma (both px), from its samples where ok only, and filled in between them."""
    step = max(s[-1] / max(len(s) - 1, 1), 1e-9)
    w = ndi.gaussian_filter1d(ok.astype(float), sigma / step, mode='nearest')
    v = ndi.gaussian_filter1d(np.where(ok, meas, 0.0), sigma / step, mode='nearest')
    out = np.where(w > 1e-3, v / np.maximum(w, 1e-12), np.nan)
    good = np.isfinite(out)
    return np.interp(s, s[good], out[good])


def _hats(s, knots):
    """The radius running straight between knots (arc lengths) and constant beyond the first and the last: one
    column per knot, the share of that knot's radius at each s."""
    return np.column_stack([np.interp(s, knots, np.eye(len(knots))[j]) for j in range(len(knots))])


def limit_growth(s, r, rate=WIDTH_GROWTH):
    """The radii r (µm) at arc lengths s (µm, in order) with every radius cut to at most the one before it, from
    either end, plus rate per µm between them: a funnel or a bulge goes, a narrowing stays."""
    r = np.array(r, float)
    for k in range(1, len(r)):
        r[k] = min(r[k], r[k - 1] + rate * (s[k] - s[k - 1]))
    for k in range(len(r) - 2, -1, -1):
        r[k] = min(r[k], r[k + 1] + rate * (s[k + 1] - s[k]))
    return r


def fit_widths(e, nodes, um, flat, degree):
    """Measures edge e's width all along it and puts it on its points: keeps its curve points, adds one on the curve
    wherever the radius running straight between the width points strays from the measured one by more than
    WIDTH_TOL of it, and one at the middle of a vessel between two junctions that has none; each width point's r is
    the one the measured width fits best. Returns the edge's end radii (µm) and whether that taper is known, for the
    card, and the radius (µm) its tip or pass-through ends carry, by node."""
    xy, rad, ctrl = _samples(e, nodes, um, degree=degree)
    if len(xy) < 2:
        return None, {}
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(xy[:, :2], axis=0), axis=1))])
    L = s[-1]
    junction = [degree.get(e[k], 0) >= 3 for k in 'ab']
    reach = [nodes[e[k]].get('r', 0) / um if j else 0.0 for k, j in zip('ab', junction)]
    meas = profile_radius(flat, xy[:, :2], rad)
    ra, rb, known = taper(meas, s, rad, reach)
    stats = (ra * um, rb * um, known)
    via = list(e.get('via', []))
    # the width points, each the sample it lies on and what it is: a via point, an end, or one added here
    points = [(int(ctrl[k + 1]), ('via', k)) for k in range(len(via))]
    points += [(int(ctrl[0]), ('end', 'a'))] * (not junction[0]) + [(int(ctrl[-1]), ('end', 'b'))] * (not junction[1])
    if not points:
        points = [(int(np.argmin(np.abs(s - L / 2))), ('new', None))]
    valid = (s >= reach[0]) & (s <= L - reach[1])
    ok = np.isfinite(meas) & valid
    r = None
    if ok.sum() >= MIN_MEASURED:
        width = float(np.median(meas[ok]))
        target = _smoothed(meas, s, ok, WIDTH_SMOOTH_WIDTHS * 2 * width)
        gap = WIDTH_GAP_WIDTHS * 2 * width
        tol = np.maximum(WIDTH_TOL * target, WIDTH_TOL_FLOOR_PX)
        # as fit_curve does for the curve: add the sample the straight run through the smoothed width at the
        # points strays furthest from, until none strays more than the tolerance
        while True:
            points.sort()
            idx = np.array([i for i, _ in points])
            B = _hats(s, s[idx] + np.arange(len(idx)) * 1e-9)
            far = valid & (np.min(np.abs(s[:, None] - s[np.r_[idx, ctrl]][None, :]), axis=1) >= gap)
            excess = np.where(far, np.abs(B @ target[idx] - target) / tol, 0)
            j = int(np.argmax(excess))
            if excess[j] <= 1:
                break
            points.append((j, ('new', None)))
        # least squares on the samples measured, held lightly to the smoothed width where a point has none near
        A = np.vstack([B[ok], 1e-2 * np.eye(len(idx))])
        r = np.linalg.lstsq(A, np.concatenate([meas[ok], 1e-2 * target[idx]]), rcond=None)[0]
    else:
        points.sort()
        idx = np.array([i for i, _ in points])
    if r is None:
        r = rad[idx]
    r = limit_growth(s[[i for i, _ in points]] * um, np.maximum(r, 0.25) * um)
    out_via, ends = [], {}
    for (i, (kind, which)), w in zip(points, r):
        if kind == 'end':
            ends[e[which]] = float(w)
            continue
        p = dict(via[which]) if kind == 'via' else {'x': round(float(xy[i, 0] + .5) * um, 2),
                                                    'y': round(float(xy[i, 1] + .5) * um, 2), 'z': round(float(xy[i, 2]), 2)}
        p['r'] = round(float(w), 2)
        out_via.append(p)
    e['via'] = out_via
    return stats, ends


def graph(model):
    """The edges traced with confidence, node degrees over them, and adjacency (node -> [(edge index, other node)])."""
    E = [e for e in model['edges'] if not e.get('faint') and e.get('state', 'vessel') in ('vessel', 'accepted') and e['a'] != e['b']]
    adj = {}
    for i, e in enumerate(E):
        adj.setdefault(e['a'], []).append((i, e['b'])); adj.setdefault(e['b'], []).append((i, e['a']))
    return E, adj


def edge_length_um(e, nodes):
    pts = [nodes[e['a']]] + list(e.get('via', [])) + [nodes[e['b']]]
    P = np.array([[p['x'], p['y']] for p in pts])
    return float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())


def short_loops(E, adj, lengths):
    """Edges that close a loop of at most SHORT_LOOP_EDGES edges or SHORT_LOOP_UM µm around: for each
    edge, the fewest-hop other path between its ends, searched up to LOOP_SEARCH_EDGES edges."""
    hits = []
    for i, e in enumerate(E):
        a, b = e['a'], e['b']
        best = {a: (0, 0.0)}
        q = deque([a])
        found = None
        while q:
            n = q.popleft()
            h, d = best[n]
            if h >= LOOP_SEARCH_EDGES - 1:
                continue
            for j, m in adj.get(n, []):
                if j == i or m in best:
                    continue
                best[m] = (h + 1, d + lengths[j])
                if m == b:
                    found = best[m]; q.clear(); break
                q.append(m)
        if found:
            hops, around = found[0] + 1, found[1] + lengths[i]
            if hops <= SHORT_LOOP_EDGES or around < SHORT_LOOP_UM:
                hits.append((i, hops, around))
    return hits


def leave_dirs(E, nodes, n, adj):
    """Unit directions (x, y) in which each edge leaves node n, read about two widths out along it."""
    out = []
    for j, m in adj[n]:
        e = E[j]
        pts = [nodes[e['a']]] + list(e.get('via', [])) + [nodes[e['b']]]
        if e['b'] == n:
            pts = pts[::-1]
        P = np.array([[p['x'], p['y']] for p in pts])
        reach = max(4 * nodes[n].get('r', 1.0), 3.0)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        k = min(np.searchsorted(s, reach), len(P) - 1)
        v = P[k] - P[0]
        out.append((j, v / (np.linalg.norm(v) or 1)))
    return out


def branch_tangents(E, nodes, n, adj, um, z_step, degree=None):
    """Unit 3D directions (x, y, z in µm) in which each edge leaves node n, Cassot's way: the mean
    direction of the curve where it runs just outside a sphere as wide as the widest branch there.
    Depth counts only when the slice spacing is known; without it the directions are flat (z = 0).
    degree: how many edges meet at each node (point_widths.control_radii)."""
    end_r = [edge_radius(E[j], nodes, degree)[0 if E[j]['a'] == n else -1] for j, _ in adj[n]]
    R = max(max(end_r, default=1.0), 1.0)
    out = []
    for j, m in adj[n]:
        e = E[j]
        xy, _ = sample_edge(e, nodes, um, degree=degree)
        if e['b'] == n:
            xy = xy[::-1]
        P = np.column_stack([(xy[:, 0] + .5) * um, (xy[:, 1] + .5) * um, xy[:, 2] * (z_step or 0.0)])
        v = P - P[0]
        d = np.linalg.norm(v, axis=1)
        shell = (d >= R) & (d <= R + max(2 * R, 3.0))
        u = (v[shell] / d[shell, None]).mean(0) if shell.any() else v[-1] / (d[-1] or 1)
        out.append((j, u / (np.linalg.norm(u) or 1)))
    return out


def out_of_plane_deg(dirs):
    """For a three-way junction: the smallest angle any one branch makes with the plane of the other two."""
    best = 90.0
    for k in range(3):
        a, b = [dirs[i][1] for i in range(3) if i != k]
        nrm = np.cross(a, b)
        if np.linalg.norm(nrm) < 1e-6:
            continue
        best = min(best, float(np.degrees(np.arcsin(min(abs(dirs[k][1] @ nrm) / np.linalg.norm(nrm), 1.0)))))
    return best


def card(model, flat, measure_widths=True):
    """The plausibility card of a model against its flattened stack. When measure_widths, puts each confirmed edge's
    measured widths on its points (fit_widths); returns the card."""
    um = model['um_per_px']
    nodes = {n['id']: n for n in model['nodes']}
    E, adj = graph(model)
    lengths = [edge_length_um(e, nodes) for e in E]
    deg = {n: len(v) for n, v in adj.items()}
    on_len = total = 0.0
    contrast, unsupported, per_edge, ends, at_end = [], [], [], {}, {}
    for i, e in enumerate(E):
        xy, rad = sample_edge(e, nodes, um, degree=deg)
        if len(xy) < 2:
            per_edge.append(None); continue
        near, side = support(flat, xy[:, :2], rad)
        seg = np.r_[0, np.linalg.norm(np.diff(xy[:, :2], axis=0), axis=1)]
        on = near >= ON_SIGNAL
        frac = float((seg * on).sum() / max(seg.sum(), 1e-9))
        on_len += frac * lengths[i]; total += lengths[i]
        c = float(np.median(near) - np.median(side))
        contrast.append(c)
        if frac < SUPPORTED:
            unsupported.append(i)
        rec = {'support': round(frac, 3), 'contrast': round(c, 2)}
        if measure_widths:
            ends[i], tips = fit_widths(e, nodes, um, flat, deg)
            for n, r in tips.items():
                at_end.setdefault(n, []).append(r)
        per_edge.append(rec)
    for n, rs in at_end.items():
        nodes[n]['r'] = round(float(np.mean(rs)), 2)
    loops = short_loops(E, adj, lengths)
    junctions = [n for n, d in deg.items() if d >= 3]
    deg4 = [n for n in junctions if deg[n] >= 4]
    narrow, steep, conflict, murray = [], [], [], []
    z_step = model.get('z_step_um')
    for n in junctions:
        dirs = branch_tangents(E, nodes, n, adj, um, z_step, deg)
        if z_step and len(dirs) == 3 and out_of_plane_deg(dirs) > STEEP_DEG:
            steep.append(n)
        ang = min(np.degrees(np.arccos(np.clip(u @ v, -1, 1))) for x, (_, u) in enumerate(dirs) for _, v in dirs[x + 1:])
        if ang < NARROW_DEG:
            narrow.append(n)
        if not measure_widths or any(ends.get(j) is None for j, _ in adj[n]):
            continue
        end = lambda j: ends[j][0] if E[j]['a'] == n else ends[j][1]
        rs = sorted((end(j) for j, _ in adj[n]), reverse=True)
        if rs[0] <= ARTERIOLE_R:
            continue   # capillary junctions converge and diverge about evenly (Smith 2019): taper says nothing there
        # narrowing towards the junction (into it) from two or more known-taper edges: blood cannot both
        # arrive narrowing from two sides and leave widening; one trunk feeds the rest
        into = 0
        for j, m in adj[n]:
            e = E[j]
            if not ends[j][2]:
                continue
            r_here, r_far = ends[j][:2] if e['a'] == n else ends[j][1::-1]
            into += r_here < r_far
        if into >= 2:
            conflict.append(n)
        # Murray, at the same junctions only (not at capillary-capillary ones)
        murray.append(np.log(sum(r ** 3 for r in rs[1:])) / 3 - np.log(rs[0]))
    interior = sum(1 for d in deg.values() if d >= 2)
    card = {
        'edges': len(E), 'junctions': len(junctions), 'length_um': round(total, 1),
        'on_signal': round(on_len / max(total, 1e-9), 3),
        'unsupported_edges': len(unsupported),
        'median_contrast': round(float(np.median(contrast)) if contrast else 0.0, 2),
        'short_loops': len({i for i, _, _ in loops}),
        'degree4_rate': round(len(deg4) / max(interior, 1), 3),
        'narrow_junctions': round(len(narrow) / max(len(junctions), 1), 3),
        # depth along a faint vessel is noisy (about a slice), so over the few µm the tangent spans this rate runs high
        'steep_junctions': round(len(steep) / max(sum(1 for n in junctions if deg[n] == 3), 1), 3) if z_step else None,
        'taper_conflicts': round(len(conflict) / max(len(junctions), 1), 3) if measure_widths else None,   # per junction, counted at arteriole/venule junctions only
        'murray_log_ratio_median': round(float(np.median(murray)), 3) if murray else None,
        'median_segment_um': round(float(np.median(lengths)), 1) if lengths else 0.0,
        # healthy tissue has no blind ends inside the volume (Blinder 2013): an open end away from the frame is a gap or a spur
        'interior_ends': interior_ends(model, deg, nodes, flat.shape),
    }
    card['plausibility'] = plausibility(card)
    card['_flags'] = {'unsupported': [E[i]['id'] for i in unsupported], 'short_loop_edges': sorted({E[i]['id'] for i, _, _ in loops}),
                      'degree4_nodes': deg4, 'narrow_nodes': narrow, 'steep_nodes': steep, 'conflict_nodes': conflict}
    card['_per_edge'] = {E[i]['id']: r for i, r in enumerate(per_edge) if r}
    return card


def interior_ends(model, deg, nodes, shape):
    """Open ends more than one vessel width inside the frame, per junction (a fragmentation rate)."""
    um = model['um_per_px']
    H, W = shape
    n = 0
    for k, d in deg.items():
        if d != 1:
            continue
        p = nodes[k]
        x, y, w = p['x'] / um, p['y'] / um, max(2 * p.get('r', um) / um, 2.0)
        n += min(x, y, W - x, H - y) > w
    return round(n / max(sum(1 for d in deg.values() if d >= 3), 1), 2)


def plausibility(c):
    """One number to rank versions by, 0-1: the share of length on signal, discounted by each biological
    violation rate. Every factor is a rate, so the number does not grow with the field's size."""
    loops = c['short_loops'] / max(c['edges'], 1)
    deg4 = max(c['degree4_rate'] - DEGREE4_EXPECTED, 0)
    conf = c['taper_conflicts'] or 0
    return round(c['on_signal'] * (1 - min(loops * 4, 1)) * (1 - min(deg4 * 4, 1)) * (1 - c['narrow_junctions'] / 2) * (1 - conf / 2), 3)
