"""The study's one render (image-algorithm-development, State 2): a stack and a version's answer drawn for the owner to
judge, and the answer's numbers.

  python3 studies/bbb/lab/render.py STACK.tif [VERSION] [OUT_DIR] [--plane Z]

Writes OUT_DIR/<version>.png: left the merge of one plane (CD31 green, IgG magenta), right the same plane in grey with
V's outline in cyan, IgG-positive voxels inside V in yellow and outside it in red; and OUT_DIR/<version>.json, the
answer's metrics and fragments. One plane, never a projection: a projection sums sparse IgG voxels over every plane
into a carpet the 3D masks do not hold. Prints one summary line."""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm'))
import bbb  # noqa: E402  the algorithm folder joins the path just above, as the page loads it
import compartments as C  # noqa: E402  as above


def stretch(p, lo=1, hi=99.7):
    a, b = np.percentile(p, [lo, hi])
    return np.clip((p.astype(np.float32) - a) / max(b - a, 1e-6), 0, 1)


def plane_masks(image, answer, z, version):
    """V and G on plane z, recomputed with the answer's own levels (the answer carries projections, not 3D masks)."""
    lv = answer['levels']
    if version == 'mip':
        raise SystemExit('the mip version has no planes; render v1 or v2')
    cd31 = C.unmix(image['cd31'], image['igg'])[0] if lv.get('bleed_alpha') is not None else image['cd31']
    lo = max(0, z - 2)
    contrast = C.cd31_contrast(cd31[lo:z + 3], image['um'])
    e = C.hysteresis(contrast, lv['cd31_low'], lv['cd31_high'])
    v = C.fill_lumens(e, image['um'], max_lumen_um=lv['max_lumen_um'])[z - lo]
    g = C.igg_positive(image['igg'][z:z + 1], image['um'], k=lv['igg_k'])[0][0]
    return v, g


def draw(image, answer, z, version):
    from scipy import ndimage as ndi
    cd, ig = stretch(image['cd31'][z]), stretch(image['igg'][z], 1, 99.9)
    merge = np.stack([ig, cd, ig], -1)
    v, g = plane_masks(image, answer, z, version)
    out = np.stack([cd * 0.8] * 3, -1)
    for m, col in ((g & ~v, (1, 0.15, 0.15)), (g & v, (1, 0.85, 0))):
        out[m] = 0.45 * out[m] + 0.55 * np.array(col)
    out[v & ~ndi.binary_erosion(v)] = (0, 0.9, 1)
    gap = np.ones((cd.shape[0], 8, 3))
    return (np.concatenate([merge, gap, out], 1) * 255).astype(np.uint8)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('stack')
    ap.add_argument('version', nargs='?', default='v1')
    ap.add_argument('out', nargs='?', default='.')
    ap.add_argument('--plane', type=int)
    a = ap.parse_args(argv)
    from PIL import Image
    image = bbb.read(a.stack)
    answer = bbb.VERSIONS[a.version](image)
    z = a.plane if a.plane is not None else answer['planes'][len(answer['planes']) // 2]
    os.makedirs(a.out, exist_ok=True)
    Image.fromarray(draw(image, answer, z, a.version)).save(os.path.join(a.out, f'{a.version}.png'))
    keep = {k: answer[k] for k in ('format', 'um', 'z_step', 'planes', 'levels', 'fragments', 'metrics', 'seconds')}
    json.dump(keep, open(os.path.join(a.out, f'{a.version}.json'), 'w'), indent=1)
    p = answer['metrics']['primary']
    print(f"{a.version} · plane {z} · IgG+ inside {p['igg_positive_pct_inside']}% outside {p['igg_positive_pct_outside']}% "
          f"· mean inside {p['igg_mean_inside']} outside {p['igg_mean_outside']} · {len(answer['fragments'])} fragments "
          f"· {answer['seconds']} s")


if __name__ == '__main__':
    main()
