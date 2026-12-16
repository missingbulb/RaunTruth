"""What the shell's style sweep loads in this study: a small section, Iba1 somata (the PNG's green) over dim noise,
and the cells its stand-in run finds there."""
import os

import numpy as np
from PIL import Image

CELLS = [(40, 30), (90, 60), (200, 40), (180, 120)]


def sweep(d):
    rng = np.random.default_rng(3)
    a = (rng.random((160, 240, 3)) * 30).astype(np.uint8)
    yy, xx = np.mgrid[:160, :240]
    for x, y in CELLS:
        a[..., 1] = np.maximum(a[..., 1], (220 * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / 32)).astype(np.uint8))
    path = os.path.join(d, 'section.png')
    Image.fromarray(a).save(path)
    return {'image': path, 'cells': [{'id': f'c{k + 1}', 'x': x, 'y': y, 'r': 5, 'checked': False} for k, (x, y) in enumerate(CELLS)]}
