"""req/checks/shell-states, req/checks/shell-states/renders: every state the paths reach, walked in a browser on the study
each opens against a stand-in Google (shell_states_driver.mjs), each element what the rules say there. A stand-in
worker answers for each study what its own Python answers on loading and on opening the image. With
SHELL_STATES_RENDERS set every state is pictured there; with SHELL_STATES_REVIEW, each state where a case not the
owner's decides an element, those elements marked, and review.json of them, for the owner's review; without either,
only a state that is not what the rules say, in the test's own temporary directory. The shell's paths are walked in
shards, and beside them the paths of the studies walking paths of their own, each from its own expectations
(req/checks/shell-states/per-study), all of them together in shards of their own, one browser each; with
SHELL_STATES_RENDERS set, every path in one, so its index.html shows them all. With SHELL_STATES_STYLES set, each
state's computed styles and DOM are written under it, for dev/tools/build/style_diff.py, in one case too: a path's page differs with the paths its browser walked before it, so
only the whole walk in one order records the same each time.

How it works: the worlds' files are drawn in a scratch folder (a picture copied in) and shell_states_driver.mjs walks
every path the rules reach in Chromium; the rules and the study's layout are read from the repo.
"""
import importlib
import importlib.util
import json
import os
import shutil
import sys

import numpy as np
import pytest
import tifffile

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lab'))
import study_layout  # noqa: E402  (the lab's, which knows where a study keeps its files)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dev', 'tools', 'build'))
import shell_states  # noqa: E402  (the build tool's, which computes each study's expectations)

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
WHOLE = bool(os.environ.get('SHELL_STATES_RENDERS') or os.environ.get('SHELL_STATES_STYLES') or os.environ.get('SHELL_STATES_REVIEW'))
# {id: expectations}, the shell's study's first: computed from the tracked rules
EXPECTS = shell_states.expectations()
SHELL = next(iter(EXPECTS))
# {kind: how many shards walk its paths}: each a browser walking its paths one after another
SHARDS = {'shell': 2, 'studies': 2}
CASES = ['every path'] if WHOLE else [f'{kind}-{k}' for kind, n in SHARDS.items() for k in range(n)]


def samples(i, d, out):
    """{image, stack}: the files a study's paths load, written by its states.json's samples where it names its own
    (a module of the study's, its image(dir) and stack(dir) each writing one and returning its path)."""
    with open(os.path.join(HERE, '..', 'studies', i, 'states.json'), encoding='utf-8') as f:
        own = json.load(f).get('samples')
    if not own:
        return {}
    spec = importlib.util.spec_from_file_location(f'{i}_samples', os.path.join(HERE, '..', 'studies', i, own))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    out = out / i
    out.mkdir(exist_ok=True)
    return {k: getattr(m, k)(str(out)) for k in ('image', 'stack') if hasattr(m, k)}


def large(out):
    """An image wider and taller than the view: it opens below 100%."""
    import numpy as np
    from PIL import Image
    path = str(out / 'large.png')
    Image.fromarray((np.indices((1500, 2400)).sum(0) % 256).astype(np.uint8)).save(path)
    return path


def own_answers(answers, png, tif, stack, out, expects=None):
    """The answers, with what each study walked other than TestStudy says on loading, from its own Python as its
    study.json names it, and the files each loads (the page reads them itself): its own samples where its states.json
    names them, else the PNG where the study accepts one, the TIFF where not, and the z-stack where its paths load one. Each study that takes its
    first step has the stand-in worker answer its calls from its own Python (study_calls.py). expects: the
    expectations whose paths are walked, every study's when None."""
    with open(answers, encoding='utf-8') as f:
        a = json.load(f)
    paths = [p for e in (expects or EXPECTS.values()) for p in e['paths']]
    # TestStudy opens a z-stack from its Drive folder, as the Image Viewer does
    zfixture = any(p['study'] == 'teststudy' and 'zpreview' in p['actions'] for p in paths)
    walked = sorted({p['study'] for p in paths} - {'teststudy'} | ({'viewer'} if zfixture else set()))
    stacked = {p['study'] for p in paths if 'stack' in p['actions']} | ({'viewer'} if zfixture else set())
    a['studies'], a['files'] = {}, {'teststudy': {'image': png, 'stack': stack}}
    if any('large' in p['actions'] for p in paths):
        a['files']['teststudy']['large'] = large(out.parent)
    # what they do after loading, their own Python answers as the page asks
    a['live'] = sorted({p['study'] for p in paths if 'count' in p['actions']} - {'teststudy'})
    for i in walked:
        base = os.path.join(HERE, '..', 'studies', i)
        d = study_layout.read(base)
        files = {'image': png if '.png' in d['files']['accept'] else tif, **({'stack': stack} if i in stacked else {}), **samples(i, d, out.parent)}
        a['files'][i] = files
        py = d.get('python')
        if not py:
            a['ready'][i] = {}
            continue
        sys.path[:0] = [os.path.join(base, d) for d in py['paths']]
        try:
            study = importlib.import_module(py['entry'])
            a['ready'][i] = json.loads(study.ready()) if hasattr(study, 'ready') else {}
        finally:
            del sys.path[:len(py['paths'])]
    out.write_text(json.dumps(a))
    return str(out)


def together(expects):
    """Several studies' expectations as one file's: each study's elements, and their paths one after another."""
    expects = list(expects)
    return {'elements': {k: v for e in expects for k, v in e['elements'].items()}, 'paths': [p for e in expects for p in e['paths']]}


def walked(case, out):
    """(the expectations file the case walks, its shard), written to out: a shard of the shell's paths, a shard of
    the studies walking their own, each study's paths whole in one, so the run its two paths ask of the same file is
    made once by one Python, or every study's paths in one."""
    if case == 'every path':
        expect, shard = together(EXPECTS.values()), '0/1'
    elif case.startswith('shell-'):
        expect, shard = EXPECTS[SHELL], f'{case.rsplit("-", 1)[1]}/{SHARDS["shell"]}'
    else:
        k, n = int(case.rsplit('-', 1)[1]), SHARDS['studies']
        expect, shard = together(EXPECTS[i] for j, i in enumerate(sorted(set(EXPECTS) - {SHELL})) if j % n == k), '0/1'
    out.write_text(json.dumps(expect))
    return expect, str(out), shard


@pytest.mark.parametrize('case', CASES)
def test_every_state_is_what_the_rules_say(answers, png, tmp_path, case):
    root = tmp_path / 'drive'
    (root / 'sub').mkdir(parents=True)
    y, x = np.mgrid[0:60, 0:80]
    tifffile.imwrite(root / 'one.tif', np.stack([(x * 3).astype(np.uint8), (y * 4).astype(np.uint8)]), imagej=True, metadata={'axes': 'CYX'})
    # and one TestStudy opens, from its Drive folder
    shutil.copy(png, root / 'two.png')
    # a z-stack of two channels, in the Drive folder too
    z, y, x = np.mgrid[0:6, 0:40, 0:50]
    stack = root / 'stack.tif'
    tifffile.imwrite(stack, np.stack([(x * 5 + z * 10).astype(np.uint8), (y * 6).astype(np.uint8)], axis=1), imagej=True, metadata={'axes': 'ZCYX'})
    # every state pictured where asked for, or each a case not the owner's decides, else only one not as the rules say
    every, review = os.environ.get('SHELL_STATES_RENDERS'), os.environ.get('SHELL_STATES_REVIEW')
    renders = every or review or str(tmp_path / 'renders')
    pictured = 'every' if every else 'unapproved' if review else 'wrong'
    looks = os.environ.get('SHELL_STATES_STYLES')
    expect, file, shard = walked(case, tmp_path / 'expect.json')
    run('shell_states_driver.mjs', own_answers(answers[0], png, str(root / 'one.tif'), str(stack), tmp_path / 'answers.json', [expect]),
        answers[1], str(root), png, str(stack), file, shard, renders, pictured,
        *([looks] if looks else []))
