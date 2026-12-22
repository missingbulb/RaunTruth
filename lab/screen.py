"""The crop screen (req/lab/screen): many variants of a study's algorithm scored on crops of its ground truth, and in
full only those the crops do not rule out, at a margin proven on the study's own variants.

    python3 lab/screen.py STUDY prove VARIANTS.json [--base VERSION] [--core 256] [--halo 48] [--n 3] [--workers 4]
    python3 lab/screen.py STUDY run VARIANTS.json [--workers 4]

VARIANTS.json is a list of {"version": "v6", "set": {"module.CONSTANT": value, ...}}: a version with module constants
of the study's algorithm set for the run. `prove` scores each both ways and writes the margin to the study's
data/raw/screen/proof.json; `run` screens with it and writes data/raw/screen/run.json. The screening-many-variants
skill says when a screen pays and how to read it.

What it needs of the study's module beyond the contract (lab/README.md), SEEDED_BY optional:
  size(image) -> (width, height) in pixels
  crop(image, box, seeds) -> the image cut to box (x0, y0, x1, y1), carrying seeds cut to it
  uncrop(model, box, image) -> a model of the crop moved into the whole image's pixels
  seeds(image) -> what the study computes over the whole image (a statistic, a normalised plane), optional
  SEEDED_BY -> the module constants ('module.NAME') seeds depends on, so a variant changing none reuses them
  boxes(truth, image) -> the boxes a ground-truth file marks, optional; random cores where it marks none

How it works: it scores many variants at once in a pool of forked processes, each on cached stages and seeded crops.
"""
import argparse
import contextlib
import importlib
import json
import multiprocessing
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from run import code_hash

MIN_VARIANTS = 20
# variants whose full F1 lie this close are tied
TIE = 0.005
MARGINS = (0.0025, 0.005, 0.01, 0.02, 0.04)


def name(v):
    return v['version'] + ''.join(f' {k.rsplit(".", 1)[-1]}={x}' for k, x in sorted(v.get('set', {}).items()))


@contextlib.contextmanager
def patched(setting):
    old = {}
    try:
        for k, x in setting.items():
            mod, const = k.rsplit('.', 1)
            mod = importlib.import_module(mod)
            if not hasattr(mod, const):
                raise SystemExit(f'{k}: the study\'s algorithm has no such constant')
            old[(mod, const)] = getattr(mod, const)
            setattr(mod, const, x)
        yield
    finally:
        for (mod, const), x in old.items():
            setattr(mod, const, x)


def outside(core, W, H):
    """Damaged polygons covering the image outside the core box (x0, y0, x1, y1), in pixels."""
    x0, y0, x1, y1 = core
    rect = lambda a, b, c, d: [[a, b], [c, b], [c, d], [a, d]]
    return [p for p in (rect(0, 0, W, y0), rect(0, y1, W, H), rect(0, y0, x0, y1), rect(x1, y0, W, y1))
            if p[1][0] > p[0][0] and p[2][1] > p[1][1]]


def plan(study, pairs, images, n=3, core=256, halo=48, seed=0):
    """{ground-truth sha256: [(run box, core box)]}: the boxes the file marks, else n random cores, each run with a halo
    of context around it."""
    rng, boxes_of = np.random.default_rng(seed), getattr(study.module, 'boxes', None)
    out = {}
    for e, t in pairs:
        img = images[e['sha256']]
        W, H = study.module.size(img)
        cores = [tuple(int(v) for v in b) for b in (boxes_of(t['doc'], img) if boxes_of else [])]
        if not cores:
            c = min(core, W, H)
            cores = [(x, y, x + c, y + c) for x, y in ((int(rng.integers(0, W - c + 1)), int(rng.integers(0, H - c + 1)))
                                                      for _ in range(n))]
        out[t['sha256']] = [((max(x0 - halo, 0), max(y0 - halo, 0), min(x1 + halo, W), min(y1 + halo, H)),
                             (max(x0, 0), max(y0, 0), min(x1, W), min(y1, H))) for x0, y0, x1, y1 in cores]
    return out


def on_crop(study, version, image, box, seeded=True, seeds=None):
    """The model of version on the box of image, in the whole image's pixels; seeded, it starts from what the study
    computes over the whole image."""
    m = study.module
    if seeded and seeds is None and hasattr(m, 'seeds'):
        seeds = m.seeds(image)
    answer = study.run(version, m.crop(image, box, seeds if seeded else None), damaged=[])
    return m.uncrop(study.model(answer), box, image)


def add(a, b, w=1.0):
    for k in ('tp', 'fp', 'fn'):
        a[k] = a.get(k, 0) + w * b.get(k, 0)
    return a


def seeds_of(study, variant, images, cache):
    """{image sha256: seeds} under the variant's settings, from cache where the constants the study says feed its seeds
    (`SEEDED_BY`) hold the values they held when cached; a study naming none computes them for every variant."""
    m = study.module
    if not hasattr(m, 'seeds'):
        return {}
    by = getattr(m, 'SEEDED_BY', None)
    feed = tuple((k, getattr(importlib.import_module(k.rsplit('.', 1)[0]), k.rsplit('.', 1)[1])) for k in by) if by is not None \
        else name(variant)
    out = {}
    for sha, img in images.items():
        key = (sha, repr(feed))
        if key not in cache:
            cache[key] = m.seeds(img)
        out[sha] = cache[key]
    return out


def crop_counts(study, variant, pairs, images, boxes, cache=None):
    """{ground-truth sha256: counts} of the variant on the crops, each scored inside its core alone."""
    out = {}
    with patched(variant.get('set', {})):
        seeds = seeds_of(study, variant, images, {} if cache is None else cache)
        for e, t in pairs:
            img = images[e['sha256']]
            W, H = study.module.size(img)
            c = out.setdefault(t['sha256'], {})
            for run_box, core in boxes[t['sha256']]:
                model = on_crop(study, variant['version'], img, run_box, seeds=seeds.get(e['sha256']))
                add(c, study.score(model, t['doc'], list(e.get('damaged') or []) + outside(core, W, H)))
    return out


def full_counts(study, variant, pairs, images):
    """{ground-truth sha256: counts} of the variant on the whole images."""
    out, answers = {}, {}
    with patched(variant.get('set', {})):
        for e, t in pairs:
            if e['sha256'] not in answers:
                answers[e['sha256']] = study.model(study.run(variant['version'], images[e['sha256']], damaged=e.get('damaged') or []))
            out[t['sha256']] = study.score(answers[e['sha256']], t['doc'], e.get('damaged') or [])
    return out


def weights(full, crop):
    """{ground-truth sha256: factor} that makes a file's crop counts add up to as many items as its full ones."""
    n = lambda c: c.get('tp', 0) + c.get('fp', 0) + c.get('fn', 0)
    return {k: n(full[k]) / n(crop[k]) if n(crop.get(k, {})) else 0.0 for k in full}


def f1(counts, w=None):
    s = {}
    for k, c in counts.items():
        add(s, c, 1.0 if w is None else w.get(k, 0.0))
    d = 2 * s.get('tp', 0) + s.get('fp', 0) + s.get('fn', 0)
    return round(2 * s.get('tp', 0) / d, 5) if d else 0.0


_JOB = {}
_SEEDS = {}


def _job(args):
    kind, v = args
    j = _JOB
    t = time.perf_counter()
    c = (crop_counts(j['study'], v, j['pairs'], j['images'], j['boxes'], _SEEDS) if kind == 'crop'
         else full_counts(j['study'], v, j['pairs'], j['images']))
    return c, time.perf_counter() - t


def each(kind, vs, study, pairs, images, boxes, workers=1):
    """[(counts, seconds)] for each variant, on the crops or in full."""
    _JOB.update(study=study, pairs=pairs, images=images, boxes=boxes)
    jobs = [(kind, v) for v in vs]
    if workers <= 1 or len(jobs) <= 1:
        return [_job(a) for a in jobs]
    with multiprocessing.get_context('fork').Pool(workers) as pool:
        return pool.map(_job, jobs, chunksize=1)


def prove(study, variants, pairs, images, base, core=256, halo=48, n=3, workers=1):
    """The proof: every variant's F1 on the crops and in full, and the smallest margin that drops no variant tying or
    beating the base in full."""
    if len(variants) < MIN_VARIANTS:
        raise SystemExit(f'a margin is proven on at least {MIN_VARIANTS} variants; {len(variants)} given')
    vs = [base] + [v for v in variants if name(v) != name(base)]
    boxes = plan(study, pairs, images, n, core, halo)
    crops, fulls = each('crop', vs, study, pairs, images, boxes, workers), each('full', vs, study, pairs, images, boxes, workers)
    w = weights(fulls[0][0], crops[0][0])
    rows = [dict(variant=name(v), crop=f1(c, w), full=f1(f), crop_seconds=round(cs, 2), full_seconds=round(fs, 2))
            for v, (c, cs), (f, fs) in zip(vs, crops, fulls)]
    b = rows[0]
    table = []
    for m in MARGINS:
        dropped = [r for r in rows if r['crop'] < b['crop'] - m]
        table.append(dict(margin=m, worse_dropped=sum(r['full'] < b['full'] - TIE for r in dropped),
                          worse=sum(r['full'] < b['full'] - TIE for r in rows),
                          ties_dropped=sum(r['full'] >= b['full'] - TIE for r in dropped)))
    safe = [t['margin'] for t in table if not t['ties_dropped']]
    return dict(code=code_hash(study), base=base, core=core, halo=halo, n=n, weights=w, rows=rows, table=table,
                margin=min(safe) if safe else None)


def screen(study, variants, pairs, images, proof, workers=1):
    """Every variant on the crops, and those within the proof's margin of the base in full."""
    if not proof or proof.get('code') != code_hash(study):
        raise SystemExit('no proof on the study\'s current code: run `screen.py STUDY prove` first')
    if proof.get('margin') is None:
        raise SystemExit('the proof found no margin that keeps every tie: crops do not screen this study; prove again '
                         'with a larger core or halo, or score in full')
    base, m = proof['base'], proof['margin']
    vs = [base] + [v for v in variants if name(v) != name(base)]
    boxes = plan(study, pairs, images, proof['n'], proof['core'], proof['halo'])
    crops = each('crop', vs, study, pairs, images, boxes, workers)
    rows = [dict(variant=name(v), crop=f1(c, proof['weights']), crop_seconds=round(s, 2)) for v, (c, s) in zip(vs, crops)]
    kept = [v for v, r in zip(vs, rows) if r['crop'] >= rows[0]['crop'] - m]
    fulls = each('full', kept, study, pairs, images, boxes, workers)
    by = {r['variant']: r for r in rows}
    for v, (f, s) in zip(kept, fulls):
        by[name(v)].update(full=f1(f), full_seconds=round(s, 2))
    return dict(margin=m, screened=len(vs), full=len(kept), kept=[name(v) for v in kept], rows=rows)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('study'); ap.add_argument('cmd', choices=['prove', 'run']); ap.add_argument('variants')
    ap.add_argument('--base'); ap.add_argument('--core', type=int, default=256); ap.add_argument('--halo', type=int, default=48)
    ap.add_argument('--n', type=int, default=3); ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--truth', choices=['all', 'drive', 'lab'], default='all')
    a = ap.parse_args(argv)
    import run as R
    from study import Study
    study = Study(a.study)
    for hook in ('size', 'crop', 'uncrop'):
        if not hasattr(study.module, hook):
            raise SystemExit(f'study {a.study} has no `{hook}`, which a crop needs (screen.py says what each hook does)')
    pairs = R.corpus(study, which=a.truth)
    images = {e['sha256']: study.read(e['local']) for e, _ in pairs}
    variants = json.load(open(a.variants))
    out_dir = os.path.join(study.data, 'screen')
    os.makedirs(out_dir, exist_ok=True)
    proof_path = os.path.join(out_dir, 'proof.json')
    t0 = time.time()
    if a.cmd == 'prove':
        base = dict(version=a.base or study.versions[0], set={})
        doc = prove(study, variants, pairs, images, base, a.core, a.halo, a.n, a.workers)
        json.dump(doc, open(proof_path, 'w'), indent=1)
        print(f'{len(doc["rows"])} variants on {sum(len(b) for b in plan(study, pairs, images, a.n, a.core, a.halo).values())} '
              f'crops and in full, base {name(base)}: crop {doc["rows"][0]["crop"]}, full {doc["rows"][0]["full"]}')
        for t in doc['table']:
            print(f'  margin {t["margin"]:.4f}: drops {t["worse_dropped"]} of {t["worse"]} worse, {t["ties_dropped"]} ties')
        print(f'margin: {doc["margin"]}' if doc['margin'] is not None else 'no margin keeps every tie: crops do not screen this study')
    else:
        proof = json.load(open(proof_path)) if os.path.exists(proof_path) else None
        doc = screen(study, variants, pairs, images, proof, a.workers)
        json.dump(doc, open(os.path.join(out_dir, 'run.json'), 'w'), indent=1)
        for r in sorted(doc['rows'], key=lambda r: -r.get('full', -1)):
            print(f'  {r["variant"]:<40} crop {r["crop"]:.4f}' + (f'  full {r["full"]:.4f}' if 'full' in r else '  dropped'))
        print(f'{doc["screened"]} screened on crops, {doc["full"]} scored in full, margin {doc["margin"]}')
    print(f'{time.time() - t0:.0f} s; records in {os.path.relpath(out_dir, study.dir)}/')


if __name__ == '__main__':
    main()
