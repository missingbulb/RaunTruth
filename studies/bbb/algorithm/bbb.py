"""The BBB Leakage study's algorithm, as the page and the lab run it (lab/README.md): a CD31 + IgG + DAPI z-stack's
vascular compartment reconstructed in 3D, and IgG measured inside and outside it (docs/BRIEF.md).

  read(path)                    the stack's DAPI, CD31 and IgG [Z, Y, X], its µm per pixel and between slices
  VERSIONS[key](image, z_step=None, damaged=())   a version's answer: v1 3D, v2 3D with IgG's bleed into CD31
                                removed, mip the lab's Fiji protocol on projections (docs/ALGORITHM.md)
  model(answer)                 an answer as its run's output, {model, hints}: the model the page saves of it
                                (model.schema.json) and the small fragments' hints
  ids(model)                    the ids a run's hints name the model's elements by: its fragments'
  undone(doc, work)             the tagging a ground-truth file left undone, or None

An answer is {format, um, z_step, planes, levels, fragments, metrics, seconds} and, for the page, four [Y, X] uint8
maps counting the planes where each column is in E, in V, IgG-positive inside V, and IgG-positive outside it. Each
fragment is one 3D connected part of E, which a person reviews; none is removed.
"""
import functools
import os
import time

import numpy as np

FORMAT = 'bbb-model/2'
# the channels by place, as study.json lists them: established by eye on the first stack's projections
# (data/README.md): nuclei, then vessels, then the sparse IgG
DAPI, CD31, IGG = 0, 1, 2


def read_stack(path):
    """(stack as [C, Z, Y, X], µm per pixel, µm between slices) from an ImageJ or plain multi-page TIFF, the first time
    point; each size None when the file does not record it."""
    import tifffile
    with tifffile.TiffFile(path) as t:
        s, ij = t.series[0], t.imagej_metadata or {}
        a, axes = s.asarray(), s.axes
        res = t.pages[0].tags.get('XResolution')
        microns = str(ij.get('unit', '')).lower() in ('micron', 'um', 'µm')
        um = res.value[1] / res.value[0] if res and res.value[0] and microns else None
        spacing = float(ij['spacing']) if microns and ij.get('spacing') else None
    if 'Z' not in axes:
        axes = next((axes.replace(x, 'Z', 1) for x in 'IQ' if x in axes), axes)
    for ax in [x for x in axes if x not in 'CZYX']:
        a = np.take(a, 0, axis=axes.index(ax))
        axes = axes.replace(ax, '')
    if 'C' not in axes:
        a, axes = a[None], 'C' + axes
    if 'Z' not in axes:
        a, axes = a[:, None], axes[0] + 'Z' + axes[1:]
    return np.transpose(a, [axes.index(x) for x in 'CZYX']), um, spacing


def read(path):
    stack, um, spacing = read_stack(path)
    if len(stack) <= IGG:
        raise ValueError(f'This stack has {len(stack)} channel(s); the study reads DAPI, CD31 and IgG from the first three.')
    return dict(dapi=np.ascontiguousarray(stack[DAPI]), cd31=np.ascontiguousarray(stack[CD31]),
                igg=np.ascontiguousarray(stack[IGG]), um=um, spacing=spacing, name=os.path.basename(path))


def _tissue(image, damaged):
    """T: the valid planes, less the damaged areas ([[x, y], ...] polygons in the stack's pixels) through every plane."""
    import compartments as C
    shape = image['cd31'].shape
    planes = C.valid_planes(image['dapi'])
    t = np.zeros(shape, bool)
    t[planes] = True
    for poly in damaged or ():
        from skimage.draw import polygon
        p = np.asarray(poly, dtype=float)
        rr, cc = polygon(p[:, 1], p[:, 0], shape[1:])
        t[:, rr, cc] = False
    return t, planes


def _maps(t, e, v, g):
    count = lambda m: np.minimum((m & t).sum(0), 255).astype(np.uint8)
    return dict(e_planes=count(e), v_planes=count(v), g_inside=count(g & v), g_outside=count(g & ~v))


def run_3d(image, z_step=None, damaged=(), low=3.0, high=6.0, igg_k=4.0, max_lumen_um=10.0, unmix=False):
    """Versions `v1` and `v2`: everything on the 3D stack. E by 3D hysteresis on CD31 contrast (`low`, `high` robust
    sigmas), V by filling each plane's lumen-sized holes, G by IgG `igg_k` robust sigmas over its plane's median. With
    `unmix` (v2) the IgG bleeding into the CD31 channel is subtracted first; IgG still defines nothing of V."""
    import compartments as C
    import metrics as M
    if not image['um']:
        raise ValueError('The file records no pixel size in µm, which every size the algorithm uses is measured in.')
    t0, um = time.time(), image['um']
    z_step = z_step if z_step is not None else image.get('spacing')
    t, planes = _tissue(image, damaged)
    cd31, alpha = C.unmix(image['cd31'], image['igg']) if unmix else (image['cd31'], None)
    contrast = C.cd31_contrast(cd31, um)
    e = C.hysteresis(contrast, low, high)
    v = C.fill_lumens(e, um, max_lumen_um=max_lumen_um)
    g, levels = C.igg_positive(image['igg'], um, k=igg_k)
    frags, _ = C.fragments(e & t, contrast, um, z_step)
    m = M.measure(t, e, v, g, image['igg'], um, z_step)
    return dict(format=FORMAT, um=um, z_step=z_step, planes=[int(i) for i in np.nonzero(planes)[0]],
                levels=dict(cd31_low=low, cd31_high=high, igg_k=igg_k, bleed_alpha=alpha, igg_plane_levels=levels, max_lumen_um=max_lumen_um),
                fragments=frags, metrics=m, seconds=round(time.time() - t0, 1), **_maps(t, e, v, g))


def run_mip(image, z_step=None, damaged=(), igg_k=4.0, k=4.0, min_area_um2=2.0, max_lumen_um=10.0):
    """Version `mip`: the lab's Fiji protocol (docs/IMAGEJ-PROTOCOL.md) as its 2D baseline, on maximum projections:
    CD31 over `k` robust sigmas of its projection's background, particles under `min_area_um2` removed, lumen-sized
    holes filled, IgG over `igg_k` robust sigmas, areas and means over the projection. Its 'inside' is
    vessel-associated, not proven intravascular."""
    import compartments as C
    import metrics as M
    from scipy import ndimage as ndi
    t0, um = time.time(), image['um']
    t, planes = _tissue(image, damaged)
    sel = planes if planes.any() else slice(None)
    cd = image['cd31'][sel].max(0).astype(np.float32)[None]
    ig = image['igg'][sel].max(0)[None]
    contrast = C.cd31_contrast(cd, um)
    e = contrast > k
    lab, n = ndi.label(e[0])
    if n:
        area = np.bincount(lab.ravel())[1:] * um * um
        e[0] = np.concatenate([[False], area >= min_area_um2])[lab]
    v = C.fill_lumens(e, um, max_lumen_um=max_lumen_um)
    g, levels = C.igg_positive(ig, um, k=igg_k)
    t2 = t.any(0)[None]
    frags, _ = C.fragments(e & t2, contrast, um, um)
    m = M.measure(t2, e, v, g, ig, um, None)
    m['qc'] = ['2D projection: areas in pixels, inside means vessel-associated'] + [q for q in m['qc'] if 'z-step' not in q]
    return dict(format=FORMAT, um=um, z_step=None, planes=[int(i) for i in np.nonzero(planes)[0]],
                levels=dict(cd31_k=k, igg_k=igg_k, igg_plane_levels=levels, min_area_um2=min_area_um2),
                fragments=frags, metrics=m, seconds=round(time.time() - t0, 1), **_maps(t2, e, v, g))


VERSIONS = {'v1': run_3d, 'v2': functools.partial(run_3d, unmix=True), 'mip': run_mip}


def model(answer):
    """An answer as its run's output, {model, hints}: the model the page saves, every fragment a piece of the vessel wall
    E as the algorithm found it and the numbers it measured; and, by a fragment's id, the reason a fragment is worth a
    second look, `small` for a speck smaller than a capillary's piece. Nothing a person did is in it."""
    keep = ('id', 'x', 'y', 'z', 'box', 'voxels')
    return dict(model=dict(format=FORMAT, um=answer.get('um'),
                           fragments=[{**{k: f[k] for k in keep if k in f}, 'vessel': True} for f in answer['fragments']],
                           added=[], metrics=answer.get('metrics')),
                hints={f['id']: dict(reason='small') for f in answer['fragments'] if f.get('small')})


def ids(model):
    """The ids a run's hints name the model's elements by: its fragments'."""
    return [f['id'] for f in model.get('fragments') or ()]


def _covered(boxes, W, H):
    """Whether the boxes [x0, y0, x1, y1] (x1, y1 not included) cover every pixel of a W x H image."""
    xs = sorted({0, W, *(min(max(v, 0), W) for b in boxes for v in (b[0], b[2]))})
    ys = sorted({0, H, *(min(max(v, 0), H) for b in boxes for v in (b[1], b[3]))})
    return all(any(b[0] <= xa and xb <= b[2] and b[1] <= ya and yb <= b[3] for b in boxes)
               for xa, xb in zip(xs, xs[1:]) for ya, yb in zip(ys, ys[1:]))


def _take_out(boxes, b):
    """The boxes with box b's pixels taken out of them."""
    out = []
    for x0, y0, x1, y1 in boxes:
        if not (x0 < b[2] and b[0] < x1 and y0 < b[3] and b[1] < y1):
            out.append([x0, y0, x1, y1])
            continue
        cx0, cx1, cy0, cy1 = max(x0, b[0]), min(x1, b[2]), max(y0, b[1]), min(y1, b[3])
        out += [p for p in ([x0, y0, x1, cy0], [x0, cy1, x1, y1], [x0, cy0, cx0, cy1], [cx1, cy0, x1, cy1]) if p[2] > p[0] and p[3] > p[1]]
    return out


def undone(doc, work=()):
    """The tagging task a ground-truth file left undone, in words, or None when every one is done: each fragment has a
    verdict, and the whole image is checked for missed vessels. The file holds a no (`vessel` false) but not a yes:
    `work` is what its history says a person did, in order, each {'type': 'approve' | 'unapprove', 'id'} or
    {'type': 'checked' | 'unchecked', 'kind', 'box'}."""
    approved, boxes = set(), []
    for a in work or ():
        if a['type'] in ('approve', 'unapprove'):
            (approved.add if a['type'] == 'approve' else approved.discard)(a['id'])
        elif a.get('kind') == 'missed' and len(a.get('box') or ()) == 4:
            boxes = boxes + [list(a['box'])] if a['type'] == 'checked' else _take_out(boxes, a['box'])
    if any(f.get('vessel') is not False and f.get('id') not in approved for f in doc.get('fragments') or ()):
        return 'a fragment has no verdict'
    image = doc.get('image') or {}
    W, H = image.get('width'), image.get('height')
    if not (W and H):
        return 'the image has no size to check it against'
    return None if _covered(boxes, W, H) else 'part of the image is not checked for missed vessels'
