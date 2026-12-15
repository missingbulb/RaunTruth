"""The Microglia Finder study's algorithm, as the page and the lab run it (lab/README.md): a cellSens image's microglia
found, each a soma with a DAPI nucleus at its centre and its outline over the Iba1 it reaches, measured; and the
image's CD68 puncta, which the page counts inside and outside the cells.

  read(path)                       the image's DAPI, Iba1 and CD68 planes and its pixel size, from the page's stored
                                   pair or a .vsi
  VERSIONS[key](image, damaged=()) the cells a version finds, leaving out those in the damaged areas
  STAGES['measure'](image, answer, cells=[...])  the shape and CD68 of cells as a person outlined them
  model(answer)                    an answer as its run's output, {model, hints}: the model the page saves of it
                                   (model.schema.json), with no hint
  ids(model)                       the ids a run's hints would name the model's elements by: its cells'
  undone(doc, work)                the tagging a ground-truth file left undone, or None

An answer is {format, cells, um, level, seconds, cd68_sigma, cd68, iba1}: each cell {id, x, y, r, strength,
nucleus, mask, shape} in the image's pixels, strength in robust sigmas of the plane's blob response, r left out where
it was not measured; cd68 the plane's CD68 puncta (masks.py, cd68.py: uint16 over the background, 0 off a punctum) and
iba1 its Iba1 foreground (uint8, 1 on it), both [H, W], which travel to the page as bytes.
"""
import functools
import os
import time

import numpy as np

import cd68
import cellsens
import masks
import morphology
import outlines
import somata

FORMAT = 'microglia-model/2'
# the channel each of the study's planes is, by place, as study.json lists them and the files store them
DAPI, IBA1, CD68 = 0, 1, 2


def read(path):
    pixels, um = cellsens.read(path)
    if pixels.shape[2] <= CD68:
        raise ValueError(f'This image has {pixels.shape[2]} channel(s); the study reads DAPI, Iba1 and CD68 from the '
                         f'first three.')
    return dict(dapi=pixels[:, :, DAPI].copy(), iba1=pixels[:, :, IBA1].copy(), cd68=pixels[:, :, CD68].copy(),
                um=um, name=os.path.basename(path))


def shape_of(cell, image, signal):
    """A cell's shape and CD68, from its mask: morphology.measure, its soma the half-maximum Iba1 region about its
    centre, and its CD68 puncta's area and share of it."""
    (x0, y0, x1, y1), m = masks.decode(cell['mask'])
    um = image['um']
    centre = cell.get('nucleus') or [cell['x'], cell['y']]
    soma = somata.half_height(image['iba1'], um, cell['x'], cell['y'], (x0, y0, x1, y1))
    s = morphology.measure(m, um, (centre[0] - x0, centre[1] - y0), soma)
    c = cd68.inside(signal, (x0, y0, x1, y1), m)
    s['cd68_area'] = round(c['area_px'] * um * um, 2)
    s['cd68_fraction'] = round(c['area_px'] / max(1, int(m.sum())), 4)
    return s


def run(level, image, damaged=()):
    """The cells whose soma's blob response stands `level` robust sigmas above the plane's and that hold a nucleus."""
    if not image['um']:
        raise ValueError('The file records no pixel size, which every size the finder looks for is measured in.')
    t, um = time.time(), image['um']
    found, fg = outlines.find([image['dapi'], image['iba1']], um, level, damaged)
    signal, sigma = cd68.positive(image['cd68'], um)
    cells = []
    for n, c in enumerate(found):
        cell = dict(id=f'c{n + 1}', x=c['x'], y=c['y'], strength=c['strength'], nucleus=c['nucleus'],
                    mask=masks.encode(c['box'], c['mask']))
        if c['r'] is not None:
            cell['r'] = c['r']
        cell['shape'] = shape_of(cell, image, signal)
        cells.append(cell)
    return dict(format=FORMAT, cells=cells, um=um, level=level, seconds=round(time.time() - t, 2),
                cd68_sigma=round(sigma, 2), cd68=signal, iba1=fg.astype(np.uint8))


def measure(image, answer, cells=()):
    """Each cell's shape and CD68 as a person outlined it: [{id, shape}] for the cells given ({id, x, y, nucleus?,
    mask}), on the CD68 puncta of the last run, else of the image."""
    signal = answer['cd68'] if answer and 'cd68' in answer else cd68.positive(image['cd68'], image['um'])[0]
    return dict(cells=[dict(id=c.get('id'), shape=shape_of(c, image, signal)) for c in cells if c.get('mask')])


# key: the level a version keeps somata at, in robust sigmas (docs/ALGORITHM.md, M1 and M2)
LEVELS = {'blobs': 6.0, 'bright': 8.0}
VERSIONS = {k: functools.partial(run, v) for k, v in LEVELS.items()}
STAGES = {'measure': measure}


def model(answer):
    """An answer as its run's output, {model, hints}: the model the page saves, its cells and their outlines, without
    the finder's strength or the cells' measured shape; and no hint, since the strength is in sigmas, not a
    probability, and the page reads none."""
    keep = ('id', 'x', 'y', 'r', 'nucleus', 'mask')
    return dict(model=dict(format=FORMAT, cells=[{k: c[k] for k in keep if c.get(k) is not None} for c in answer['cells']]),
                hints={})


def ids(model):
    """The ids a run's hints would name the model's elements by: its cells'."""
    return [c['id'] for c in model.get('cells') or ()]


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
    """The tagging task a ground-truth file left undone, in words, or None when every one is done: each cell the finder
    proposed approved (a rejected one is not in the file, an added one is the tagger's own), and the whole image checked
    for missed cells. `work` is what the file's history says a person did, in order, each
    {'type': 'approve' | 'unapprove', 'id'} or {'type': 'checked' | 'unchecked', 'kind', 'box'}."""
    approved, boxes = set(), []
    for a in work or ():
        if a['type'] in ('approve', 'unapprove'):
            (approved.add if a['type'] == 'approve' else approved.discard)(a['id'])
        elif a.get('kind') == 'missed' and len(a.get('box') or ()) == 4:
            boxes = boxes + [list(a['box'])] if a['type'] == 'checked' else _take_out(boxes, a['box'])
    if any(not str(c.get('id', '')).startswith('u') and c.get('id') not in approved for c in doc.get('cells') or ()):
        return 'a cell has no verdict'
    image = doc.get('image') or {}
    W, H = image.get('width'), image.get('height')
    if not (W and H):
        return 'the image has no size to check it against'
    return None if _covered(boxes, W, H) else 'part of the image is not checked for missed cells'
