"""Every study that runs Python, met by its id alone: its own module, its scorer, its model's schema and the sample
image its states.json names. What the tests of every study share, so that a study added is tested with nothing of its own.

    @pytest.mark.parametrize('study', STUDIES)
    def test_it_holds(study):
        s = Study(study)
        s.run(s.default, s.image)      the default version's answer on the sample image
"""
import copy
import functools
import importlib
import importlib.util
import inspect
import json
import os
import re
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path[:0] = [os.path.join(REPO, 'lab'), os.path.join(REPO, 'dev', 'tools', 'build')]
import build  # noqa: E402  (the site build, which reads each study's layout)
import study as lab_study  # noqa: E402  (the lab's)
from run import Services  # noqa: E402  (the lab's)

with open(os.path.join(REPO, 'web', 'models', 'truth_actions.js'), encoding='utf-8') as f:
    # what the shell itself keeps in a model's file
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))
DIRS = {os.path.basename(d): d for d in build.study_dirs() if build.study_layout.read(d).get('python')}
# the site's own studies, the tests' own aside: it has no sample of its own, and its run is the shell's tests'
STUDIES = sorted(i for i, d in DIRS.items() if os.path.dirname(os.path.realpath(d)) == os.path.join(REPO, 'studies'))


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def unsaid(value, schema, at=''):
    """The keys of a value its schema does not name, at any depth: a schema leaves an object open unless told not to."""
    if isinstance(value, dict) and 'properties' in schema:
        for k, v in value.items():
            if k in schema['properties']:
                yield from unsaid(v, schema['properties'][k], f'{at}/{k}')
            elif not schema.get('additionalProperties'):
                yield f'{at}/{k}'
    elif isinstance(value, list):
        first = schema.get('prefixItems') or []
        for n, v in enumerate(value):
            of = first[n] if n < len(first) else schema.get('items')
            if isinstance(of, dict):
                yield from unsaid(v, of, f'{at}/{n}')


def _across(a, bare):
    """The axis of an array that runs across the image: an image that is one array is rows, columns and its colours,
    and a plane or stack in a dict of them ends in its rows and columns."""
    return 1 if bare else a.ndim - 1


def remade(x, make, bare=True):
    """The image with each of its planes and stacks made anew by make(array, the axis that runs across it)."""
    if isinstance(x, np.ndarray):
        return make(x, _across(x, bare)) if x.ndim > 1 else x
    if isinstance(x, dict):
        return {k: remade(v, make, False) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return type(x)(remade(v, make, False) for v in x)
    return x


def _top(a):
    return np.iinfo(a.dtype).max if a.dtype.kind in 'iu' else a.dtype.type(1)


def _half_bright(a, across):
    out = np.zeros_like(a)
    out[(slice(None),) * across + (slice(a.shape[across] // 2, None),)] = _top(a)
    return out


def _faint_noise(a, across):
    level = np.random.default_rng(0).random(a.shape) * 0.02
    return np.zeros_like(a) if a.dtype.kind == 'b' else (level * _top(a)).astype(a.dtype)


# the images with nothing in them to find, each made of the study's own sample
NOTHING = {
    'black': lambda a, across: np.zeros_like(a),
    'one level': lambda a, across: np.full_like(a, np.median(a)),
    'saturated': lambda a, across: np.full_like(a, _top(a)),
    'half saturated': _half_bright,
    'faint noise': _faint_noise,
}


class Heard(dict):
    """The services, each answer written down as it is given."""

    def __init__(self, services, heard):
        super().__init__()
        self.services, self.heard = services, heard

    def __missing__(self, name):
        def ask(*args):
            said = self.services[name](*args)
            self.heard.append((name, said))
            return said
        return ask


class Study:
    def __init__(self, i):
        self.id, self.dir = i, DIRS[i]
        self.manifest = build.study_layout.read(self.dir)
        # left on: a study's functions import its own modules as they are called
        for p in self.manifest['python']['paths']:
            at = os.path.normpath(os.path.join(self.dir, p))
            if at not in sys.path:
                sys.path.insert(0, at)
        self.module = importlib.import_module(self.manifest['python']['entry'])
        self.listed = self.own(self.manifest['algorithms']['list'])
        self.default = next(a['key'] for a in self.listed if a.get('default'))

    def own(self, rel):
        with open(os.path.join(self.dir, rel), encoding='utf-8') as f:
            return json.load(f)

    @functools.cached_property
    def schema(self):
        return self.own('model.schema.json')

    @functools.cached_property
    def scorer(self):
        return load(f'scorer_{self.id}', os.path.join(self.dir, 'scorer.py'))

    def sample(self, folder):
        """The path of the study's sample, its image or, for a study of stacks, its stack, written in folder: the one
        its shell states are walked on, or its `found` where nothing is found in that one."""
        m = load(f'{self.id}_samples', os.path.join(self.dir, self.own('states.json')['samples']))
        return next(getattr(m, k) for k in ('found', 'image', 'stack') if hasattr(m, k))(str(folder))

    @functools.cached_property
    def image(self):
        """The sample as the study's own read gives it."""
        with tempfile.TemporaryDirectory() as d:
            return self.module.read(self.sample(d))

    @functools.cached_property
    def size(self):
        """The sample's height and width in pixels."""
        im = self.image
        bare = isinstance(im, np.ndarray)
        a = im if bare else next(v for v in im.values() if isinstance(v, np.ndarray) and v.ndim > 1)
        across = _across(a, bare)
        return a.shape[across - 1], a.shape[across]

    @property
    def um(self):
        """The sample's µm per pixel, None where its file says none."""
        return self.image.get('um') if isinstance(self.image, dict) else None

    @functools.cached_property
    def halves(self):
        """The sample cut in two down its middle, each half an area as a person outlines a damaged one."""
        H, W = self.size
        return [[[[x0, -1], [x1, -1], [x1, H + 1], [x0, H + 1]]] for x0, x1 in ((-1, W / 2), (W / 2, W + 1))]

    def run(self, version, image, damaged=None, heard=None):
        """A version's answer, its services answered as the lab answers them; heard: a list each service's name and
        answer are added to, in the order they were asked."""
        fn = self.module.VERSIONS[version]
        args = {} if damaged is None else {'damaged': damaged}
        lab = lab_study.Study(self.id)
        if 'TEST_DOWNLOADS' in os.environ:
            # the files its services fetch once: in the test image, already there (req/checks/ci-sets/one-image)
            lab.data = os.path.join(os.environ['TEST_DOWNLOADS'], self.id)
        services = Services(lab)
        return lab_study.drive(fn(image, **args), services if heard is None else Heard(services, heard))

    def takes_damaged(self, version):
        ps = inspect.signature(self.module.VERSIONS[version]).parameters.values()
        return any(p.name == 'damaged' or p.kind == p.VAR_KEYWORD for p in ps)

    def output(self, answer):
        """{model, hints} of an answer."""
        out = self.module.model(answer)
        return out if 'hints' in out else {'model': out, 'hints': {}}

    def ids(self, model):
        return list(self.module.ids(model))

    def place(self, model, element):
        """The list of the model that holds the element of that id, and where in it."""
        for key, items in model.items():
            for k in range(len(items) if isinstance(items, list) else 0):
                less = dict(model, **{key: items[:k] + items[k + 1:]})
                try:
                    if set(self.ids(model)) - set(self.ids(less)) == {element}:
                        return key, k
                except (KeyError, IndexError, ValueError):
                    continue
        raise AssertionError(f'{self.id}: no item of the model is the element {element}')

    def without(self, model, *elements):
        """The model with the elements of those ids taken out."""
        out = copy.deepcopy(model)
        for e in elements:
            key, k = self.place(out, e)
            del out[key][k]
        return out


VERSIONS = [(i, v) for i in STUDIES for v in Study(i).module.VERSIONS]


@functools.lru_cache(None)
def study(i):
    return Study(i)


@functools.lru_cache(None)
def answered(i, version):
    """A version's {model, hints} on the study's sample, run once for every case that reads it."""
    s = study(i)
    return s.output(s.run(version, copy.deepcopy(s.image)))
