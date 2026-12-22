"""A small made-up microglia image for the tests, so none of them needs the study's own sections: a cellSens pair as
the microscope writes it (web-tests/cellsens_fixture.py: DAPI, Iba1, CD68, uint16, the sections' pixel size), holding
drawn cells, each a round Iba1 soma with a DAPI nucleus at its centre, a few thin processes running out of it and CD68
puncta in its soma, over a haze and camera noise; and CD68 puncta between the cells. It
stands in for a section's shapes, not its numbers: nothing measured on it says anything about the finder's quality.

Everything is drawn in µm, so the same cells can be drawn at any pixel size.

How it works: the cells are drawn with numpy as Gaussians over haze and noise, at a seeded random spacing, and written
as a cellSens pair through cellsens_fixture, which packs the format's bytes by hand.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'web-tests'))
from cellsens_fixture import write_pair, zipped  # noqa: E402  (found once its folder is on the path)

# the sections' own pixel size, µm per pixel
UM = 0.338166
# a soma's Gaussian sigma (a 6.8 µm half-maximum diameter, as the sections' median), a process's, and the haze and
# noise around them, in counts near the sections' own
SOMA_UM, PROCESS_UM = 2.9, 0.8
HAZE, NOISE, SOMA, PROCESS = 900.0, 50.0, 1500.0, 500.0
# a nucleus's Gaussian sigma and height in DAPI; a CD68 punctum's sigma and height, how many sit in each soma and how
# many lie between the cells
NUCLEUS_UM, NUCLEUS = 2.0, 1200.0
PUNCTUM_UM, PUNCTUM, PUNCTA_IN, PUNCTA_OUT = 0.5, 1500.0, 3, 6
# a process runs this far from the soma's centre, and each cell has this many
REACH_UM, PROCESSES = 15.0, 3
# the least distance between two somata, and from one to the image's edge, in µm
SPACING_UM, EDGE_UM = 25.0, 12.0
# the smallest field two cells fit, apart and clear of its edge
SMALL_UM = 2 * EDGE_UM + SPACING_UM + 12


def cells(side_um=120.0, n=10, seed=0):
    """n soma centres (x, y) in µm, no two closer than SPACING_UM, none near the edge."""
    rng = np.random.default_rng(seed)
    at = []
    while len(at) < n:
        p = rng.uniform(EDGE_UM, side_um - EDGE_UM, 2)
        if all(np.hypot(*(p - q)) >= SPACING_UM for q in at):
            at.append(p)
    return np.array(at)


def puncta(at, side_um, seed=0):
    """The CD68 puncta's centres (µm): PUNCTA_IN in each soma, up to PUNCTA_OUT well clear of every cell's reach (fewer,
    or none, on a field too small to hold them)."""
    rng = np.random.default_rng(seed + 2)
    inside = [p + rng.uniform(-1.5, 1.5, 2) for p in at for _ in range(PUNCTA_IN)]
    tried = rng.uniform(3, side_um - 3, (200 * PUNCTA_OUT, 2)) if side_um > 6 else np.zeros((0, 2))
    outside = [p for p in tried if all(np.hypot(*(p - q)) > REACH_UM + 4 for q in at)][:PUNCTA_OUT]
    return np.array(inside).reshape(-1, 2), np.array(outside).reshape(-1, 2)


def planes(at, side_um=120.0, um=UM, seed=0, nuclei=True):
    """The three planes [C, H, W] of the drawn cells at `at` (µm), at um µm per pixel; nuclei False draws no DAPI
    nucleus under them."""
    rng = np.random.default_rng(seed + 1)
    side = int(round(side_um / um))
    yy, xx = (np.mgrid[0:side, 0:side] + 0.5) * um
    iba1 = np.full((side, side), HAZE)
    for cx, cy in at:
        iba1 += SOMA * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * SOMA_UM ** 2))
        # three processes, evenly spread from a random start, so each stays its own
        for angle in rng.uniform(0, 2 * np.pi) + 2 * np.pi * np.arange(PROCESSES) / PROCESSES:
            # a process: a thin line from the soma's edge out to 15 µm, fading as it goes, as a section's do
            ux, uy = np.cos(angle), np.sin(angle)
            t = np.clip((xx - cx) * ux + (yy - cy) * uy, 3.0, REACH_UM)
            d = np.hypot(xx - (cx + t * ux), yy - (cy + t * uy))
            iba1 += PROCESS * (REACH_UM - t) / (REACH_UM - 3) * np.exp(-d ** 2 / (2 * PROCESS_UM ** 2))
    dapi = np.full((side, side), 300.0)
    if nuclei:
        for cx, cy in at:
            dapi += NUCLEUS * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * NUCLEUS_UM ** 2))
    cd68 = np.full((side, side), 400.0)
    for group in puncta(at, side_um, seed):
        for px, py in group:
            cd68 += PUNCTUM * np.exp(-((xx - px) ** 2 + (yy - py) ** 2) / (2 * PUNCTUM_UM ** 2))
    out = [rng.normal(p, NOISE) for p in (dapi, iba1, cd68)]
    return np.clip(np.stack(out), 0, 65535).astype(np.uint16)


def write(folder, name, at, side_um=120.0, um=UM, seed=0):
    """Writes the pair to folder and returns the .vsi's path."""
    write_pair(folder, name, planes(at, side_um, um, seed)[None], um=um, zstep=1.0, names=['DAPI', 'GFP', 'Cy3'],
               colours=[(0, 0, 255), (0, 255, 0), (255, 0, 0)])
    return os.path.join(folder, name + '.vsi')


__all__ = ['cells', 'planes', 'puncta', 'write', 'zipped', 'UM']
