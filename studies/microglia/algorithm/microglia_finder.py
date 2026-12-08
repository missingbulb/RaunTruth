"""The Microglia Finder study's algorithm, as the page and the lab run it (lab/README.md): a cellSens image's
microglia found, one per soma.

  read(path)                       the image's Iba1 plane and its pixel size, from the page's stored pair or a .vsi
  VERSIONS[key](image, damaged=()) the cells a version finds, leaving out those in the damaged areas
  model(answer)                    an answer as the model the page saves of it (model.schema.json)

An answer is {format, cells, um, level, seconds}: each cell {id, x, y, r, checked, strength} in the image's pixels,
strength in robust sigmas of the plane's blob response; r is left out where it was not measured.
"""
import functools
import os
import time

import cellsens
import somata

FORMAT = 'microglia-model/1'
# the channel each of the study's planes is, by place, as study.json lists them and the files store them
IBA1 = 1


def read(path):
    pixels, um = cellsens.read(path)
    if pixels.shape[2] <= IBA1:
        raise ValueError(f'This image has {pixels.shape[2]} channel(s); the study reads Iba1 from channel {IBA1 + 1}.')
    return dict(iba1=pixels[:, :, IBA1].copy(), um=um, name=os.path.basename(path))


def run(level, image, damaged=()):
    """The cells whose blob response stands `level` robust sigmas above the plane's."""
    if not image['um']:
        raise ValueError('The file records no pixel size, which every size the finder looks for is measured in.')
    t = time.time()
    found = somata.find(image['iba1'], image['um'], level, damaged)
    cells = []
    for n, c in enumerate(found):
        cell = dict(id=f'c{n + 1}', x=c['x'], y=c['y'], checked=False, strength=c['strength'])
        if c['r'] is not None:
            cell['r'] = c['r']
        cells.append(cell)
    return dict(format=FORMAT, cells=cells, um=image['um'], level=level, seconds=round(time.time() - t, 2))


# key: the level a version keeps peaks at, in robust sigmas (docs/ALGORITHM.md, M1)
LEVELS = {'blobs': 6.0, 'bright': 8.0}
VERSIONS = {k: functools.partial(run, v) for k, v in LEVELS.items()}


def model(answer):
    """An answer as the model the page saves: its cells, none checked, without the finder's strength."""
    keep = ('id', 'x', 'y', 'r', 'checked')
    return dict(format=FORMAT, cells=[{k: c[k] for k in keep if k in c} for c in answer['cells']], checked_areas=[])
