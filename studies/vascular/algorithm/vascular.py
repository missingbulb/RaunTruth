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
    """The vessel model the version in module draws from the stack's CD31, each confirmed vessel with its widths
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
    with vm.shared(vol):
        t = time.time()
        m = version.extract(vol, um, source or image['name'], z_step if z_step is not None else image['spacing'])
        seconds = time.time() - t
        m['excluded_regions'] = list(m.get('excluded_regions') or []) + vm.excluded(damaged, um)
        card = ev.card(m, ev.flat_signal(vol, um))
    m['score'] = {k: v for k, v in card.items() if not k.startswith('_')}
    m['score']['seconds'] = round(seconds, 1)
    return m


VERSIONS = {key: functools.partial(run, module) for key, module in [
    ('v6', 'v6_close_small_gaps'),
    ('v5', 'v5_no_short_islands'),
    ('v4', 'v4_line_evidence'),
    ('v3', 'v3_geodesic_bridges'),
    ('v2', 'v2_scored_repair'),
]}


def model(answer):
    """A version's answer, the vessel model it drew, as the model the page saves of it (model.schema.json)."""
    import vessel_model
    return vessel_model.as_model(answer)
