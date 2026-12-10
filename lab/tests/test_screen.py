"""The crop screen (req/lab/screen) on a stand-in study that finds bright dots above a multiple of the image's median:
a statistic of the whole image, so a crop sees it only when it is seeded."""
import os
import sys

import numpy as np
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import screen

ALG = '''
import numpy as np
from scipy import ndimage as ndi

THRESH = 2.0
SCALE = 1.0
SEEDED_BY = ['dots_alg.SCALE']
CALLS = []


def seeds(image):
    CALLS.append(SCALE)
    return {'median': SCALE * float(np.median(image['img']))}


def crop(image, box, seeds):
    x0, y0, x1, y1 = box
    return dict(image, img=image['img'][y0:y1, x0:x1], seeds=seeds)


def uncrop(model, box, image):
    return dict(points=[[x + box[0], y + box[1]] for x, y in model['points']])


def size(image):
    return image['img'].shape[1], image['img'].shape[0]


def boxes(truth, image):
    return [tuple(b) for b in truth.get('boxes', [])]


def find(image):
    img = image['img']
    med = image['seeds']['median'] if image.get('seeds') else float(np.median(img))
    peak = (img == ndi.maximum_filter(img, 3)) & (img > THRESH * med)
    ys, xs = np.nonzero(peak)
    return dict(points=[[int(x), int(y)] for x, y in zip(xs, ys)])
'''


def inside(p, polys):
    return any(min(q[0] for q in r) <= p[0] < max(q[0] for q in r) and min(q[1] for q in r) <= p[1] < max(q[1] for q in r)
               for r in polys)


class Dots:
    """The study as the lab sees one: run, model and score, its module carrying the crop hooks."""

    def __init__(self, module, path):
        self.id, self.module, self.paths, self.versions = 'dots', module, [path], ['v1']

    def run(self, version, image, services=None, damaged=None, **params):
        return self.module.find(image)

    def model(self, answer):
        return answer

    def score(self, answer, truth, damaged=None):
        found = [p for p in answer['points'] if not inside(p, damaged or [])]
        real = [p for p in truth['points'] if not inside(p, damaged or [])]
        tp = sum(1 for p in found if any(abs(p[0] - q[0]) <= 1 and abs(p[1] - q[1]) <= 1 for q in real))
        return dict(tp=tp, fp=len(found) - tp, fn=max(len(real) - tp, 0))


@pytest.fixture
def dots(tmp_path, monkeypatch):
    (tmp_path / 'dots_alg.py').write_text(ALG)
    monkeypatch.syspath_prepend(str(tmp_path))
    import importlib
    mod = importlib.import_module('dots_alg')
    importlib.reload(mod)
    rng = np.random.default_rng(1)
    # dim on the left, bright on the right, so the right half's own median is twice the image's
    img = rng.integers(8, 12, (160, 240)).astype(float)
    img[:, 120:] += 30
    points = []
    for i, (y, x) in enumerate((y, x) for y in range(8, 160, 16) for x in range(8, 240, 16)):
        img[y, x] = 60 + (i * 37) % 140
        points.append([x, y])
    truth = dict(points=points, boxes=[(130, 20, 230, 120)])
    entry = dict(sha256='img1', damaged=[])
    pairs = [(entry, dict(sha256='gt1', doc=truth))]
    return Dots(mod, str(tmp_path)), pairs, {'img1': dict(img=img)}


def variants(n):
    return [dict(version='v1', set={'dots_alg.THRESH': round(1.0 + 0.25 * k, 2)}) for k in range(n)]


def test_a_seeded_crop_answers_as_the_whole_image_does_inside_its_core_and_an_unseeded_one_does_not(dots):
    study, pairs, images = dots
    (run_box, core), = screen.plan(study, pairs, images, core=100, halo=10)[pairs[0][1]['sha256']]
    assert core == (130, 20, 230, 120) and run_box == (120, 10, 240, 130)
    full = study.score(study.run('v1', images['img1']), pairs[0][1]['doc'], screen.outside(core, 240, 160))
    seeded = study.score(screen.on_crop(study, 'v1', images['img1'], run_box, seeded=True), pairs[0][1]['doc'],
                         screen.outside(core, 240, 160))
    unseeded = study.score(screen.on_crop(study, 'v1', images['img1'], run_box, seeded=False), pairs[0][1]['doc'],
                           screen.outside(core, 240, 160))
    assert seeded == full and unseeded != full


def test_each_truth_s_crop_counts_are_weighted_to_its_share_of_the_full_score():
    full = {'a': dict(tp=80, fp=10, fn=10), 'b': dict(tp=5, fp=3, fn=2)}
    crop = {'a': dict(tp=8, fp=1, fn=1), 'b': dict(tp=5, fp=3, fn=2)}
    w = screen.weights(full, crop)
    assert w == {'a': 10.0, 'b': 1.0}
    assert screen.f1(crop, w) == pytest.approx(screen.f1(full))


def test_prove_needs_20_variants_and_picks_the_smallest_margin_that_drops_no_tie(dots):
    study, pairs, images = dots
    with pytest.raises(SystemExit, match='20'):
        screen.prove(study, variants(19), pairs, images, base=variants(5)[4], core=100, halo=10)
    proof = screen.prove(study, variants(21), pairs, images, base=variants(5)[4], core=100, halo=10)
    assert proof['code'] == screen.code_hash(study) and len(proof['rows']) == 21
    m = proof['margin']
    base = next(r for r in proof['rows'] if r['variant'] == screen.name(variants(5)[4]))
    for r in proof['rows']:
        if r['full'] >= base['full'] - screen.TIE:
            assert r['crop'] >= base['crop'] - m, r
    assert m == min(x for x in screen.MARGINS if all(
        r['crop'] >= base['crop'] - x for r in proof['rows'] if r['full'] >= base['full'] - screen.TIE))


def test_run_needs_a_proof_on_the_current_code_and_full_scores_only_what_the_crops_keep(dots):
    study, pairs, images = dots
    base = variants(5)[4]
    with pytest.raises(SystemExit, match='prove'):
        screen.screen(study, variants(21), pairs, images, None)
    proof = screen.prove(study, variants(21), pairs, images, base=base, core=100, halo=10)
    with pytest.raises(SystemExit, match='prove'):
        screen.screen(study, variants(21), pairs, images, dict(proof, code='other'))
    out = screen.screen(study, variants(21), pairs, images, proof)
    assert out['screened'] == 21 and out['full'] == len(out['kept']) < 21
    base_crop = next(r for r in out['rows'] if r['variant'] == screen.name(base))['crop']
    for r in out['rows']:
        assert (r['variant'] in out['kept']) == (r['crop'] >= base_crop - proof['margin'])
        assert ('full' in r) == (r['variant'] in out['kept'])


def test_seeds_are_computed_once_per_image_and_per_value_of_what_feeds_them(dots):
    study, pairs, images = dots
    boxes = screen.plan(study, pairs, images, core=100, halo=10)
    cache = {}
    vs = variants(3) + [dict(version='v1', set={'dots_alg.SCALE': 1.5})]
    for v in vs:
        screen.crop_counts(study, v, pairs, images, boxes, cache)
    assert study.module.CALLS == [1.0, 1.5]
