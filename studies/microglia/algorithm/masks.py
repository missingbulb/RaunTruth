"""A cell's mask as the model keeps it (model.schema.json): its box [x0, y0, x1, y1] in the image's pixels, x1 and y1
not in it, and the runs of its pixels row by row through the box, off first, then on, then off..., the last run up to
the box's end left out. The page reads and writes the same form (web/model/masks.js).

    encode(box, mask) -> {box, runs}      decode(cell_mask) -> (box, bool array)
"""
import numpy as np


def encode(box, mask):
    flat = np.asarray(mask, bool).ravel()
    edges = np.flatnonzero(np.diff(np.concatenate([[False], flat, [False]]).astype(np.int8)))
    # edges alternate start of a run of pixels, end of it; the runs between them alternate off and on
    runs = np.diff(np.concatenate([[0], edges])).tolist()
    return dict(box=[int(v) for v in box], runs=[int(r) for r in runs])


def decode(m):
    x0, y0, x1, y1 = m['box']
    w, h = x1 - x0, y1 - y0
    flat = np.zeros(w * h, bool)
    at, on = 0, False
    for r in m['runs']:
        if on:
            flat[at:at + r] = True
        at += r
        on = not on
    return (x0, y0, x1, y1), flat.reshape(h, w)


def paint(label, cells):
    """A label image: each cell's mask drawn with its place in the list, from 1."""
    for k, c in enumerate(cells):
        if not c.get('mask'):
            continue
        (x0, y0, x1, y1), m = decode(c['mask'])
        label[y0:y1, x0:x1][m] = k + 1
    return label
