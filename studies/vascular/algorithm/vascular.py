"""The Vascular Measurements study's algorithm (lab/README.md): a confocal z-stack's CD31 channel, the vessel model
each version draws from it, every vessel with its width on its points and the model with its plausibility card, and
that model as the page saves it. Importing it loads neither scipy nor a version: the page opens a stack
before anyone runs one."""
import functools
import importlib
import os
import time

import numpy as np



def read_stack(path):
    """(stack as [C, Z, Y, X], µm per pixel, µm between slices) from an ImageJ or plain multi-page TIFF, the first
    time point; each size None when the file does not record it."""
    import tifffile
    with tifffile.TiffFile(path) as t:
        s, ij = t.series[0], t.imagej_metadata or {}
        a, axes = s.asarray(), s.axes
        p = t.pages[0]
        res = p.tags.get('XResolution')
        microns = str(ij.get('unit', '')).lower() in ('micron', 'um', 'µm')
        um = res.value[1] / res.value[0] if res and res.value[0] and microns else None
        spacing = float(ij['spacing']) if microns and ij.get('spacing') else None
    # a file that names none of its axes lays its slices out as pages
    if 'Z' not in axes:
        axes = next((axes.replace(x, 'Z', 1) for x in 'IQ' if x in axes), axes)
    for ax in [x for x in axes if x not in 'CZYX']:
        a = np.take(a, 0, axis=axes.index(ax)); axes = axes.replace(ax, '')
    if 'C' not in axes:
        a, axes = a[None], 'C' + axes
    if 'Z' not in axes:
        a, axes = a[:, None], axes[0] + 'Z' + axes[1:]
    return np.transpose(a, [axes.index(x) for x in 'CZYX']), um, spacing


def read(path):
    """The stack's CD31 channel [Z, Y, X] as stored, its µm per pixel and µm between slices (None where the file
    records none), and the file's name.

    A single-channel stack is a CD31 stack cut from the originals; a two-channel one is an original, DAPI then CD31
    (data/README.md: established by looking at the four originals' max projections). Fails on a stack whose channels
    are in another order: the extraction runs on DAPI."""
    stack, um, spacing = read_stack(path)
    cd31 = 1 if len(stack) == 2 else 0
    return dict(cd31=np.ascontiguousarray(stack[cd31]), um=um, spacing=spacing, name=os.path.basename(path))


def run(module, image, source=None, z_step=None, damaged=()):
    """The vessel model the version in module draws from the stack's CD31, each vessel with its widths
    on its points (req/vascular/model/point-widths) and the model with its plausibility card and the seconds the version took (`score`).
    source: the stack's name as the page shows it (else the file's); z_step: the µm between slices (else the file's,
    or None while unknown); damaged: the damaged areas ([[x, y], ...] in the stack's pixels), which join the model's
    excluded areas."""
    if not image['um']:
        raise ValueError('The file records no pixel size in µm, which the extraction measures every vessel in.')
    import evidence as ev
    import vessel_model as vm
    version = importlib.import_module(module)
    vol, um = image['cd31'], image['um']
    # what the version and the card both draw from the stack is computed once
    with vm.shared(vol, image.get('seeds')):
        t = time.time()
        m = version.extract(vol, um, source or image['name'], z_step if z_step is not None else image['spacing'])
        seconds = time.time() - t
        m['excluded_regions'] = list(m.get('excluded_regions') or []) + vm.excluded(damaged, um)
        card = ev.card(m, ev.flat_signal(vol, um))
    m['score'] = {k: v for k, v in card.items() if not k.startswith('_')}
    m['score']['seconds'] = round(seconds, 1)
    return m


VERSIONS = {key: functools.partial(run, module) for key, module in [
    ('v7', 'v7_vessel_slab'),
    ('v6', 'v6_close_small_gaps'),
    ('v5', 'v5_no_short_islands'),
    ('v4', 'v4_line_evidence'),
    ('v3', 'v3_geodesic_bridges'),
    ('v2', 'v2_scored_repair'),
]}


def size(image):
    """(width, height) in pixels."""
    return image['cd31'].shape[2], image['cd31'].shape[1]


SEEDED_BY = ['vessel_model.BACKGROUND_UM', 'vessel_model.SMOOTH_UM', 'vessel_model.SIGNAL_OVER_NOISE',
             'vessel_model.SEED_SIGMA', 'vessel_model.GROW_SIGMA', 'vessel_model.FAINT_SEED_SIGMA',
             'vessel_model.FAINT_GROW_SIGMA', 'vessel_model.MIN_OBJECT_UM2', 'v3_geodesic_bridges.RIDGE_UM']


def seeds(image):
    """What every version draws from the whole stack (the flattened signal and depth, the masks, the ridge map), for a
    crop of it to start from."""
    import v3_geodesic_bridges as v3
    import vessel_model as vm
    vol, um = image['cd31'], image['um']
    with vm.shared(vol):
        vm.segment(vol, um, fill_lumens=True)
        v3.ridge_map(vol, um)
        return {k: v for k, v in vm._shared.items() if k != 'vol'}


def _cut(v, box):
    x0, y0, x1, y1 = box
    if isinstance(v, np.ndarray) and v.ndim >= 2:
        return np.ascontiguousarray(v[..., y0:y1, x0:x1])
    if isinstance(v, tuple):
        return tuple(_cut(x, box) for x in v)
    return v


def crop(image, box, seeds):
    """The stack cut to the box (x0, y0, x1, y1) in pixels, carrying the seeds cut to it."""
    return dict(image, cd31=_cut(image['cd31'], box), seeds={k: _cut(v, box) for k, v in (seeds or {}).items()})


def uncrop(model, box, image):
    """A model drawn on the box of image, moved into the whole stack's pixels."""
    x0, y0 = box[:2]
    out = dict(model, nodes=[[n[0], n[1] + x0, n[2] + y0] + list(n[3:]) for n in model['nodes']],
               image=dict(model['image'], size=[*size(image), image['cd31'].shape[0]]))
    if model.get('excluded'):
        out['excluded'] = [dict(a, polygon=[[x + x0, y + y0] for x, y in a['polygon']]) for a in model['excluded']]
    return out


def boxes(truth, image):
    """The tiles a ground-truth file marks, in pixels."""
    um = image['um']
    W, H = size(image)
    return [tuple(min(int(round(v / um)), lim) for v, lim in zip(t['box_um'], (W, H, W, H))) for t in truth.get('tiles') or ()]


def model(answer):
    """A version's answer as its run's output, {model, hints}: the model the page saves of it (model.schema.json) and
    each link's probability beside it."""
    import vessel_model
    return vessel_model.as_model(answer)


def ids(model):
    """The ids a run's hints name the model's elements by: its links', the lower point's id first."""
    import vessel_model
    return vessel_model.ids(model)
