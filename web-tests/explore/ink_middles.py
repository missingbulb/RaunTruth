"""Where each thing in a row is really drawn: the middle, across and down, of every run of ink in a part of a screenshot, for telling
whether icons, words and numbers beside each other line up, which their boxes do not say.

    python3 web-tests/explore/ink_middles.py SHOT.png LEFT TOP RIGHT BOTTOM [GAP]

The box is in the screenshot's own pixels, its top left corner on the background; ink more than GAP px (12) apart
across is another thing. A word's middle is its capitals', so crop above a descender (p, g).
"""
import sys

import numpy as np
from PIL import Image


def runs(a, gap=12):
    """[(left, right, top, bottom)] of each run of ink in the RGB array a, its first pixel the background."""
    a = a.astype(int)
    ink = np.abs(a - a[0, 0]).sum(axis=2) > 90
    cols = np.flatnonzero(ink.any(axis=0))
    if not cols.size:
        return []
    out = []
    for r in np.split(cols, np.flatnonzero(np.diff(cols) > gap) + 1):
        rows = np.flatnonzero(ink[:, r[0]:r[-1] + 1].any(axis=1))
        out.append(tuple(int(v) for v in (r[0], r[-1], rows[0], rows[-1])))
    return out


if __name__ == '__main__':
    shot, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:6])
    crop = np.asarray(Image.open(shot).convert('RGB'))[top:bottom, left:right]
    for x0, x1, y0, y1 in runs(crop, int(sys.argv[6]) if len(sys.argv) > 6 else 12):
        print(f'across {left + x0}-{left + x1}, middle {left + (x0 + x1) / 2}; down {top + y0}-{top + y1}, middle {top + (y0 + y1) / 2}')
