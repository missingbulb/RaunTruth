"""A study as the lab sees it: its study.json, and its algorithm module imported from the folders the page imports
it from, so the lab runs exactly the code the page runs."""
import importlib
import importlib.util
import inspect
import os
import sys

import hints
import study_layout

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
STUDIES = os.path.join(ROOT, 'studies')


class Study:
    def __init__(self, sid):
        self.id = sid
        self.dir = os.path.join(STUDIES, sid)
        self.manifest = study_layout.read(self.dir)
        py = self.manifest.get('python')
        if not py:
            raise ValueError(f'study {sid} has no Python')
        self.paths = [os.path.normpath(os.path.join(self.dir, p)) for p in py['paths']]
        for p in reversed(self.paths):
            if p not in sys.path:
                sys.path.insert(0, p)
        self.module = importlib.import_module(py['entry'])
        spec = importlib.util.spec_from_file_location(f'scorer_{sid}', os.path.join(self.dir, 'scorer.py'))
        self.scorer = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.scorer)
        self.data = os.path.join(self.dir, 'data', 'raw')

    @property
    def versions(self):
        return list(self.module.VERSIONS)

    def read(self, path):
        return self.module.read(path)

    def run(self, version, image, services=None, damaged=None, **params):
        """damaged: the image's damaged areas, handed to a version that takes them, as the page hands them."""
        fn = self.module.VERSIONS[version]
        if takes(fn, 'damaged'):
            params = dict(params, damaged=damaged or [])
        return drive(fn(image, **params), {} if services is None else services)

    def stage(self, name, image, answer, services=None, **args):
        return drive(self.module.STAGES[name](image, answer, **args), {} if services is None else services)

    def model(self, answer):
        """A version's answer as the model the page would save of it (req/shell/study/scorer), its hints aside."""
        return hints.split(self.module.model(answer), getattr(self.module, 'ids', None))[0]

    def hints(self, answer):
        """A version's hints on its answer's model (req/shell/study/model-schema), by element id; none for a study
        whose model has none."""
        return hints.split(self.module.model(answer), getattr(self.module, 'ids', None))[1]

    def score(self, answer, truth, damaged=None):
        """A version's answer, as its model, against a ground-truth file; damaged: the image's damaged areas, handed to
        a scorer that takes them."""
        if takes(self.scorer.score, 'damaged'):
            return self.scorer.score(self.model(answer), truth, damaged=damaged or [])
        return self.scorer.score(self.model(answer), truth)

    def items(self, answer, truth, damaged=None):
        """The graded items of a version's answer on one ground-truth file: the scorer's, and the ones the file marks
        false, which no model holds, where the study's module grades them (its refused_items)."""
        model = self.model(answer)
        out = list(self.score(answer, truth, damaged)['items'])
        refused = getattr(self.module, 'refused_items', None)
        return out + (refused(model, truth, damaged or []) if refused else [])

    @property
    def scoring(self):
        return self.scorer.SCORING

    def metrics_path(self):
        return os.path.join(self.dir, self.manifest['algorithms']['metrics'])


def takes(fn, name):
    """Whether fn takes a keyword argument of that name, as the page's bridge asks it."""
    try:
        ps = inspect.signature(fn).parameters.values()
    except (TypeError, ValueError):
        return False
    return any(p.name == name or p.kind == p.VAR_KEYWORD for p in ps)


def drive(result, services):
    """A version's answer: its return value, or, for a version that is a generator, what it returns once every
    request it yields, (service, *args), has been answered by that service."""
    if not inspect.isgenerator(result):
        return result
    try:
        request = next(result)
        while True:
            name, *args = request
            try:
                serve = services[name]
            except KeyError:
                raise RuntimeError(f'the version asks for {name!r}, which this run does not serve') from None
            request = result.send(serve(*args))
    except StopIteration as done:
        return done.value
