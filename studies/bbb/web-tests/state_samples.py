"""The image the shell's states walk loads in this study (web-tests/test_shell_states_page.py): one plane of the
study's drawn DAPI, CD31 and IgG stack, written as a TIFF of three channels, shifted so its upright vessel sits in the
first of the walk's areas, which the walk then opens on."""
import os
import sys

import numpy as np
import tifffile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm-tests'))
import synthetic_bbb  # noqa: E402  (found once its folder is on the path)


def image(d):
    s, z = synthetic_bbb.stack(), synthetic_bbb.LEAK[2]
    cx, cy, _ = synthetic_bbb.UPRIGHT
    near = 20
    path = os.path.join(d, 'bbb.tif')
    tifffile.imwrite(path, np.roll(np.stack([s['dapi'][z], s['cd31'][z], s['igg'][z]]), (near - cy, near - cx), (1, 2)), imagej=True,
                     resolution=(1 / s['um'], 1 / s['um']), metadata={'axes': 'CYX', 'unit': 'um'})
    return path
