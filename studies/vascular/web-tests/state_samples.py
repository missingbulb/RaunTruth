"""The z-stack the shell's states walk loads in this study (web-tests/test_shell_states_page.py): crossing tubes, which
the algorithm finds vessels in."""
import os

import numpy as np
import tifffile


def tubes(path):
    """Three bright tubes over noise, at different depths, in 0.5 µm pixels: one crossing the other two."""
    rng = np.random.default_rng(1)
    Z, H, W = 8, 120, 120
    v = rng.normal(100, 10, (Z, H, W)).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    for x0, y0, x1, y1, z in [(8, 60, 112, 60, 3), (60, 8, 60, 112, 5), (24, 16, 100, 104, 2)]:
        t = np.clip(((xx - x0) * (x1 - x0) + (yy - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1)
        d = np.hypot(xx - (x0 + t * (x1 - x0)), yy - (y0 + t * (y1 - y0)))
        for k in range(Z):
            v[k] += 900 * np.exp(-(d / 3) ** 2) * np.exp(-((k - z) / 2) ** 2)
    tifffile.imwrite(path, v.astype(np.uint16), imagej=True, resolution=(2, 2), metadata={'unit': 'micron', 'axes': 'ZYX'})


def stack(d):
    path = os.path.join(d, 'tubes.tif')
    tubes(path)
    return path
