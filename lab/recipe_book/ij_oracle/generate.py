"""Record ImageJ's own answers on small drawn images, so the dictionary's Python is tested against ImageJ itself.

Run by hand, once per ImageJ version the dictionary pins; the tests read only the recorded fixtures and need no Java:

    python3 lab/recipe_book/ij_oracle/generate.py --ij-source <checkout of imagej/ImageJ at the pinned commit> \
        [--plugins-dir <folder holding the plugin jars a case names, e.g. MorphoLibJ_-1.6.5.jar and jama-1.0.3.jar>] \
        [--case <name of a case to record, the others kept as they were; may be repeated>]

It compiles ImageJ from that checkout, runs one macro of ours per case under a virtual display (xvfb-run; plain ImageJ
cannot build its menus headless), and writes fixtures/<case>.npz plus fixtures/manifest.json. A case that names a plugin
runs only when its jar is in --plugins-dir; otherwise its recorded fixture is kept as it was.
No third-party macro is ever run here.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from ij_semantics import load_tables
FIXTURES = os.path.join(HERE, 'fixtures')
SIZE = 64
DTYPES = {8: ('8-bit', np.dtype('u1')), 16: ('16-bit Unsigned', np.dtype('>u2')), 32: ('32-bit Real', np.dtype('>f4'))}


def _discs():
    yy, xx = np.mgrid[:SIZE, :SIZE]
    m = np.zeros((SIZE, SIZE), np.uint8)
    for cy, cx, r in [(12, 12, 3), (12, 40, 5.5), (40, 14, 8), (44, 46, 12.3)]:
        m[(yy - cy) ** 2 + (xx - cx) ** 2 <= r * r] = 255
    return m


def _bimodal(rng):
    v = np.where(rng.random((SIZE, SIZE)) < 0.25, rng.normal(180, 10, (SIZE, SIZE)), rng.normal(60, 8, (SIZE, SIZE)))
    return v.clip(0, 255).astype(np.uint8)


def _peaks(rng):
    yy, xx = np.mgrid[:SIZE, :SIZE]
    v = rng.normal(20, 2, (SIZE, SIZE))
    for cy, cx, a, s in [(10, 10, 100, 2), (10, 30, 30, 3), (30, 20, 60, 2.5), (50, 50, 15, 2), (52, 12, 45, 4)]:
        v += a * np.exp(-((yy - cy) ** 2 + (xx - cx) ** 2) / (2 * s * s))
    return v.astype(np.float32)


def _blobs(rng):
    yy, xx = np.mgrid[:SIZE, :SIZE]
    m = np.zeros((SIZE, SIZE), np.uint8)
    m[(abs(yy - 20) < 6) & (xx > 6) & (xx < 58)] = 255
    m[((yy - 45) ** 2 / 100 + (xx - 30) ** 2 / 400) < 1] = 255
    m[(abs(xx - 50) < 4) & (yy > 10) & (yy < 60)] = 255
    return m


def _labels(rng, shape, n):
    """A Voronoi label image of n random seeds, with a few labels zeroed to leave background."""
    seeds = np.stack([rng.integers(0, d, n) for d in shape], 1)
    grid = np.stack(np.meshgrid(*[np.arange(d) for d in shape], indexing='ij'), -1)
    lab = (np.argmin(((grid[..., None, :] - seeds) ** 2).sum(-1), -1) + 1).astype(np.uint16)
    lab[np.isin(lab, rng.choice(np.arange(1, n + 1), n // 4, replace=False))] = 0
    return lab


def _morpholibj_cases():
    rng = np.random.default_rng(16)
    lab = _labels(rng, (SIZE, SIZE), 24)
    sparse = lab.copy()
    sparse[np.isin(sparse, rng.choice(np.arange(1, 25), 14, replace=False))] = 0
    lab3 = _labels(rng, (12, 32, 32), 20)
    vol = ndi.gaussian_filter(rng.random((12, 32, 32)), 1.5).astype(np.float32)
    mask = (_blobs(rng) > 0).astype(np.uint8) * 255
    table = lambda title, cols: (' for (i=0; i<Table.size("%s"); i++) print("@@"+%s);'
                                 % (title, '+" "+'.join('d2s(Table.get("%s", i, "%s"), 9)' % (c, title) for c in cols)))
    return [
        ('mlj_remove_border_labels', lab, 16, 'run("Remove Border Labels", "left right top bottom");', 'image', 'MorphoLibJ_'),
        ('mlj_keep_largest_label', lab, 16, 'run("Keep Largest Label");', 'image', 'MorphoLibJ_'),
        ('mlj_label_boundaries', lab, 16, 'run("Label Boundaries");', 'image', 'MorphoLibJ_'),
        ('mlj_dilate_labels_r2', sparse, 16, 'run("Dilate Labels", "radius=2");', 'image', 'MorphoLibJ_'),
        ('mlj_geodesic_distance_map', mask, 8,
         'rename("k"); newImage("m", "8-bit black", %d, %d, 1); setPixel(10, 20, 255);'
         ' run("Geodesic Distance Map", "marker=m mask=k distances=[Chessknight (5,7,11)] output=[32 bits] normalize");'
         % (SIZE, SIZE), 'image', 'MorphoLibJ_'),
        ('mlj_regional_max_3d', vol, 32, 'run("Regional Min & Max 3D", "operation=[Regional Maxima] connectivity=26");',
         'image', 'MorphoLibJ_'),
        ('mlj_region_adjacency_graph', lab, 16,
         'rename("lbl"); run("Region Adjacency Graph", "image=lbl");' + table('lbl-RAG', ['Label 1', 'Label 2']),
         'numbers', 'MorphoLibJ_'),
        ('mlj_analyze_regions_3d', lab3, 16,
         'rename("l3"); run("Properties...", "pixel_width=0.5 pixel_height=0.5 voxel_depth=2");'
         ' run("Analyze Regions 3D", "volume centroid surface_area_method=[Crofton (13 dirs.)] euler_connectivity=6");'
         + table('l3-morpho', ['Label', 'Volume', 'Centroid.X', 'Centroid.Y', 'Centroid.Z']), 'numbers', 'MorphoLibJ_'),
    ]


def cases():
    """(name, input array, bit depth, macro body acting on the opened input, what is recorded[, plugin jar])."""
    rng = np.random.default_rng(20261209)
    noise8 = rng.integers(0, 256, (SIZE, SIZE), dtype=np.uint8)
    ramp16 = (np.add.outer(np.arange(SIZE), np.arange(SIZE)) * 31 + rng.integers(0, 40, (SIZE, SIZE))).astype(np.uint16)
    bim = _bimodal(rng)
    return [
        ('gaussian_32bit_sigma2', noise8.astype(np.float32), 32, 'run("Gaussian Blur...", "sigma=2");', 'image'),
        ('gaussian_32bit_sigma1', noise8.astype(np.float32), 32, 'run("Gaussian Blur...", "sigma=1");', 'image'),
        ('gaussian_8bit_sigma2', noise8, 8, 'run("Gaussian Blur...", "sigma=2");', 'image'),
        ('median_8bit_r2', noise8, 8, 'run("Median...", "radius=2");', 'image'),
        ('mean_32bit_r2', noise8.astype(np.float32), 32, 'run("Mean...", "radius=2");', 'image'),
        ('minimum_8bit_r1_5', noise8, 8, 'run("Minimum...", "radius=1.5");', 'image'),
        ('threshold_default', bim, 8, 'setAutoThreshold("Default dark"); getThreshold(lo, hi); print("@@"+lo+" "+hi);', 'numbers'),
        ('threshold_default_light', bim, 8, 'setAutoThreshold("Default"); getThreshold(lo, hi); print("@@"+lo+" "+hi);', 'numbers'),
        ('find_maxima_prominence10', _peaks(rng), 32,
         'run("Find Maxima...", "prominence=10 output=[Point Selection]"); getSelectionCoordinates(xs, ys);'
         ' for (i=0; i<xs.length; i++) print("@@"+ys[i]+" "+xs[i]);', 'numbers'),
        ('find_maxima_prominence10_strict_exclude', _peaks(rng), 32,
         'run("Find Maxima...", "prominence=10 strict exclude output=[Point Selection]"); getSelectionCoordinates(xs, ys);'
         ' for (i=0; i<xs.length; i++) print("@@"+ys[i]+" "+xs[i]);', 'numbers'),
        ('skeletonize', _blobs(rng), 8,
         'setOption("BlackBackground", true); run("Convert to Mask"); run("Skeletonize");', 'image'),
        ('particle_perimeters', _discs(), 8,
         'setOption("BlackBackground", true); run("Convert to Mask"); run("Set Measurements...", "area perimeter shape redirect=None decimal=9");'
         ' run("Analyze Particles...", "display clear"); for (i=0; i<nResults; i++)'
         ' print("@@"+d2s(getResult("Area", i), 9)+" "+d2s(getResult("Perim.", i), 9)+" "+d2s(getResult("Circ.", i), 9));', 'numbers'),
        ('to_8bit_display_range', ramp16, 16, 'setMinAndMax(500, 3000); run("8-bit");', 'image'),
        ('bin_median_8bit', noise8, 8, 'run("Bin...", "x=2 y=2 bin=Median");', 'image'),
        ('bin_median_8bit_x3_y3', noise8, 8, 'run("Bin...", "x=3 y=3 bin=Median");', 'image'),
        ('bin_average_8bit', noise8, 8, 'run("Bin...", "x=2 y=2 bin=Average");', 'image'),
    ] + _morpholibj_cases()


def build_jar(src, work):
    classes = os.path.join(work, 'classes')
    os.makedirs(classes)
    javas = [os.path.join(d, f) for d, _, fs in os.walk(os.path.join(src, 'ij')) for f in fs if f.endswith('.java')]
    with open(os.path.join(work, 'srcs.txt'), 'w') as fh:
        fh.write('\n'.join(javas))
    subprocess.run(['javac', '-nowarn', '-encoding', 'UTF-8', '-d', classes, '@' + os.path.join(work, 'srcs.txt')],
                   check=True, cwd=src, capture_output=True)
    subprocess.run(['cp', os.path.join(src, 'IJ_Props.txt'), classes], check=True)
    jar = os.path.join(work, 'ij.jar')
    subprocess.run(['jar', 'cfe', jar, 'ij.ImageJ', '.'], check=True, cwd=classes, capture_output=True)
    return jar


def run_case(jar, plugins_dir, work, name, arr, depth, body):
    kind, dt = DTYPES[depth]
    n, h, w = (1,) + arr.shape if arr.ndim == 2 else arr.shape
    inp = os.path.join(work, name + '.in.raw')
    out = os.path.join(work, name + '.out.raw')
    arr.astype(dt).tofile(inp)
    macro = os.path.join(work, name + '.ijm')
    with open(macro, 'w') as fh:
        fh.write('run("Raw...", "open=[%s] image=[%s] width=%d height=%d number=%d");\n' % (inp, kind, w, h, n))
        fh.write(body + '\n')
        fh.write('getDimensions(w, h, c, z, t); print("@@depth "+bitDepth()+" "+nSlices+" "+h+" "+w);'
                 ' saveAs("Raw Data", "%s");\n' % out)
    java = ['java'] + (['-Dplugins.dir=' + plugins_dir] if plugins_dir else []) + ['-jar', jar, '-batch', macro]
    p = subprocess.run(['xvfb-run', '-a'] + java, capture_output=True, text=True, timeout=120)
    lines = [l[2:] for l in p.stdout.splitlines() if l.startswith('@@')]
    out_depth, *shape = [int(x) for x in [l for l in lines if l.startswith('depth ')][-1].split()[1:]]
    numbers = [[float(x) for x in l.split()] for l in lines if not l.startswith('depth ')]
    image = np.fromfile(out, DTYPES[out_depth][1]).reshape(shape)
    if image.shape[0] == 1 and arr.ndim == 2:
        image = image[0]
    return image, numbers


def ij_version(src):
    m = re.search(r'VERSION\s*=\s*"([^"]+)"', open(os.path.join(src, 'ij', 'ImageJ.java')).read())
    b = re.search(r'BUILD\s*=\s*"([^"]*)"', open(os.path.join(src, 'ij', 'ImageJ.java')).read())
    commit = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=src, capture_output=True, text=True).stdout.strip()
    return '%s%s (imagej/ImageJ@%s)' % (m.group(1), b.group(1) if b else '', commit[:7])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ij-source', required=True)
    ap.add_argument('--plugins-dir')
    ap.add_argument('--case', action='append')
    a = ap.parse_args()
    os.makedirs(FIXTURES, exist_ok=True)
    path = os.path.join(FIXTURES, 'manifest.json')
    old = json.load(open(path))['cases'] if os.path.exists(path) else {}
    jars = sorted(os.listdir(a.plugins_dir)) if a.plugins_dir else []
    manifest = {'ij_version': ij_version(a.ij_source), 'cases': {}}
    with tempfile.TemporaryDirectory() as work:
        jar = build_jar(a.ij_source, work)
        for name, arr, depth, body, kind, *plugin in cases():
            if a.case and name not in a.case:
                if name in old:
                    manifest['cases'][name] = old[name]
                continue
            plugin_jars = [j for j in jars if plugin and j.startswith(plugin[0] + '-')]
            if plugin and not plugin_jars:
                if name in old:
                    manifest['cases'][name] = old[name]
                print(name, 'kept: no %s jar given' % plugin[0], file=sys.stderr)
                continue
            image, numbers = run_case(jar, a.plugins_dir, work, name, arr, depth, body)
            rec = {'input': arr, 'output': image}
            if name == 'skeletonize':
                rec['tables'] = np.array(load_tables(os.path.join(a.ij_source, 'ij', 'process', 'BinaryProcessor.java')))
            if kind == 'numbers':
                rec['numbers'] = np.array(numbers, dtype=float).reshape(-1, max((len(n) for n in numbers), default=0))
            np.savez_compressed(os.path.join(FIXTURES, name + '.npz'), **rec)
            manifest['cases'][name] = {'input_depth': depth, 'macro': body, 'recorded': kind}
            if plugin:
                manifest['cases'][name]['plugin'] = plugin_jars[0][:-len('.jar')]
            print(name, 'recorded', file=sys.stderr)
    with open(path, 'w') as fh:
        json.dump(manifest, fh, indent=1)
        fh.write('\n')


if __name__ == '__main__':
    main()
