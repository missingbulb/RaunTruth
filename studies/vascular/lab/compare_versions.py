"""The visual review that closes an algorithm cycle: two vessel models of one stack, the old and the new, drawn over
the whole flattened field side by side with every place they differ circled and numbered, a close-up of each place,
and a table of what changed there.

    python3 studies/vascular/lab/compare_versions.py STACK.tif OLD NEW OUT_DIR [--truth TRUTH.json]

OLD and NEW are answers as the lab caches them (studies/vascular/data/raw/runs/<version>/*.pickle) or saved model
files (.json). With --truth the close-ups add the ground truth as a third panel. Writes field.png, sites.png and
sites.md to OUT_DIR.
"""
import argparse
import json
import os
import pickle
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

STUDY = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path[:0] = [STUDY, os.path.join(STUDY, 'algorithm')]
import scorer  # noqa: E402
import vascular  # noqa: E402
import vessel_model as vm  # noqa: E402

MOVED_UM = 1.0        # a step of one model further than this from the other's centerline is a vessel added or removed
WIDTH_RATIO = 1.15    # a matched step whose radius differs by more than this factor is a width change
SITE_UM = 12.0        # differences this close together are one site
OLD_COL, NEW_COL, TRUTH_COL, MARK_COL = (0, 255, 255), (255, 190, 0), (255, 0, 255), (255, 60, 255)


def load(path):
    with open(path, 'rb') as f:
        return pickle.load(f) if path.endswith('.pickle') else scorer.read(json.load(f))


def font(size):
    try:
        return ImageFont.load_default(size=size)
    except (OSError, TypeError):
        return ImageFont.load_default()


def differences(old, new):
    """The steps of each model, which of them differ, and the sites: (centre µm, kinds, old steps, new steps)."""
    O, N = scorer._model_tubes(old), scorer._model_tubes(new)
    dN, iN = cKDTree(O.xyz[:, :2]).query(N.xyz[:, :2])
    dO, _ = cKDTree(N.xyz[:, :2]).query(O.xyz[:, :2])
    added, removed = dN > MOVED_UM, dO > MOVED_UM
    width = ~added & (np.abs(np.log(N.r / O.r[iN])) > np.log(WIDTH_RATIO))
    old_hi = removed.copy()
    old_hi[iN[width]] = True
    pts = np.vstack([N.xyz[added | width, :2], O.xyz[removed, :2]])
    kind = np.r_[np.where(added[added | width], 'added', 'width'), np.full(removed.sum(), 'removed')]
    sites = []
    if len(pts):
        cell = SITE_UM / 2
        g = (pts / cell).astype(int)
        grid = np.zeros(g.max(0)[::-1] + 3, bool)
        grid[g[:, 1], g[:, 0]] = True
        lab, n = ndi.label(ndi.binary_dilation(grid, np.ones((3, 3))))
        at = lab[g[:, 1], g[:, 0]]
        for k in range(1, n + 1):
            s = at == k
            if s.any():
                sites.append((pts[s].mean(0), sorted(set(kind[s]))))
        sites.sort(key=lambda x: (x[0][1] // 100, x[0][0]))
    return O, N, old_hi, added | width, sites, (N.len[added].sum(), O.len[removed].sum(), N.len[width].sum())


def widest(T, c, reach=15.0):
    near = np.linalg.norm(T.xyz[:, :2] - c, axis=1) < reach
    return float(np.nanmax(T.r[near])) if near.any() else float('nan')


def gray(flat):
    return (255 * np.clip(np.clip(flat, 0, None) / np.percentile(flat, 99.7), 0, 1)).astype(np.uint8)


def draw_tubes(d, T, um, org, scale, col, hi=None, faint=(90, 140, 140)):
    for k, ((x, y, _), r) in enumerate(zip(T.xyz, np.nan_to_num(T.r, nan=1.0))):
        X, Y, R = (x / um - .5 - org[0] + .5) * scale, (y / um - .5 - org[1] + .5) * scale, r / um * scale
        d.ellipse([X - R, Y - R, X + R, Y + R], outline=col if hi is None or hi[k] else faint)


def field(g, O, N, old_hi, new_hi, sites, um, path):
    H, W = g.shape
    halves = []
    for T, col, hi, title in ((O, OLD_COL, old_hi, 'OLD'), (N, NEW_COL, new_hi, 'NEW')):
        im = Image.fromarray(g).convert('RGB')
        d = ImageDraw.Draw(im)
        draw_tubes(d, T, um, (0, 0), 1, col, hi)
        for i, (c, _) in enumerate(sites):
            X, Y = c / um
            d.ellipse([X - 28, Y - 28, X + 28, Y + 28], outline=MARK_COL, width=3)
            d.text((X + 30, Y - 30), str(i + 1), fill=MARK_COL, font=font(28))
        halves.append((im, title))
    out = Image.new('RGB', (2 * W + 20, H + 50), 'white')
    dd = ImageDraw.Draw(out)
    for k, (im, title) in enumerate(halves):
        out.paste(im, (k * (W + 20), 50))
        dd.text((k * (W + 20) + 10, 8), title, fill='black', font=font(32))
    out.save(path)


def closeups(g, models, sites, um, path, half_um=16.0, scale=6):
    n = int(2 * half_um / um)
    rows = []
    for i, (c, kinds) in enumerate(sites):
        x0, y0 = [max(int(v / um - half_um / um), 0) for v in c]
        crop = g[y0:y0 + n, x0:x0 + n]
        panels = []
        for name, T, col in models:
            im = Image.fromarray(crop).convert('RGB').resize((crop.shape[1] * scale, crop.shape[0] * scale), Image.NEAREST)
            d = ImageDraw.Draw(im)
            draw_tubes(d, T, um, (x0, y0), scale, col)
            d.text((4, 4), name, fill=col, font=font(16))
            panels.append(im)
        w = sum(p.width for p in panels) + 6 * (len(panels) - 1)
        row = Image.new('RGB', (w, panels[0].height + 22), 'white')
        ImageDraw.Draw(row).text((4, 2), f'{i + 1}: {" + ".join(kinds)}', fill='black', font=font(16))
        x = 0
        for p in panels:
            row.paste(p, (x, 22)); x += p.width + 6
        rows.append(row)
    if not rows:
        return
    cols = 2 if len(models) < 3 else 1
    w, h = max(r.width for r in rows), max(r.height for r in rows)
    out = Image.new('RGB', (cols * w + 8 * (cols - 1), -(-len(rows) // cols) * (h + 8)), 'white')
    for k, r in enumerate(rows):
        out.paste(r, ((k % cols) * (w + 8), (k // cols) * (h + 8)))
    out.save(path)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('stack'); ap.add_argument('old'); ap.add_argument('new'); ap.add_argument('out')
    ap.add_argument('--truth')
    a = ap.parse_args(argv)
    image = vascular.read(a.stack)
    um = image['um']
    flat, _, _ = vm.flatten(image['cd31'], um)
    g = gray(flat)
    old, new = load(a.old), load(a.new)
    O, N, old_hi, new_hi, sites, (added, removed, width) = differences(old, new)
    os.makedirs(a.out, exist_ok=True)
    field(g, O, N, old_hi, new_hi, sites, um, os.path.join(a.out, 'field.png'))
    models = [('OLD', O, OLD_COL), ('NEW', N, NEW_COL)]
    if a.truth:
        models.append(('truth', scorer._model_tubes(load(a.truth)), TRUTH_COL))
    closeups(g, models, sites, um, os.path.join(a.out, 'sites.png'))
    lines = [f'{added:.1f} µm of vessel added, {removed:.1f} µm removed, {width:.1f} µm whose width moved by over '
             f'{round((WIDTH_RATIO - 1) * 100)}%, at {len(sites)} sites.', '',
             '| # | what changed | widest radius within 15 µm, old → new (µm) | verdict |', '|---|---|---|---|']
    lines += [f'| {i + 1} | {" + ".join(k)} | {widest(O, c):.1f} → {widest(N, c):.1f} | |' for i, (c, k) in enumerate(sites)]
    with open(os.path.join(a.out, 'sites.md'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
