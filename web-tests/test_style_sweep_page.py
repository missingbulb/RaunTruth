"""With STYLE_SNAPSHOT set, each view's computed styles and DOM written under it, the recording
dev/tools/build/style_diff.py compares, each view in a folder named for it: each study fresh and with its model on screen,
Study Setup on each tab, every dialog, menu and popover open, in each theme, motion and width (style_sweep_driver.mjs),
every element carrying hidden there held to draw nothing as well. Without it the sweep does not run: that an element
carrying hidden draws nothing is the cascade's, test_hidden_rule.py's.

How it works: it lists the studies' folders, draws each world's files in a scratch folder (a picture copied in), and
the driver opens every view in Chromium and writes its computed styles and DOM to disk.
"""
import importlib.util
import json
import os
import shutil

import numpy as np
import pytest
import tifffile
from drivers import run_driver

from test_shell_states_page import own_answers
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('STYLE_SNAPSHOT')
SHARDS = 4
STUDIES = os.path.join(HERE, '..', 'studies')


def swept(out):
    """What each study's sweep samples write, its web-tests/style_sweep.json naming them: {id: {image, ...}}."""
    got = {}
    for i in sorted(os.listdir(STUDIES)):
        spec = os.path.join(STUDIES, i, 'web-tests', 'style_sweep.json')
        if not os.path.exists(spec):
            continue
        with open(spec, encoding='utf-8') as f:
            own = json.load(f).get('samples')
        if not own:
            continue
        m = importlib.util.spec_from_file_location(f'{i}_sweep', os.path.join(STUDIES, i, own))
        mod = importlib.util.module_from_spec(m)
        m.loader.exec_module(mod)
        (out / i).mkdir(parents=True, exist_ok=True)
        got[i] = mod.sweep(str(out / i))
    return got


def test_the_hidden_check_sees_a_hidden_element_shown():
    r = run_driver(os.path.join(HERE, 'style_sweep_driver.mjs'), 'fixture', check=False)
    assert r.returncode == 1 and 'div#shown.row (display: flex)' in r.stderr and '#gone' not in r.stderr and '#kept' not in r.stderr, r.stdout + r.stderr


# the states are forced through Chromium's own devtools, which another engine has none of
@pytest.mark.chromium_only
def test_a_view_is_read_again_under_each_forced_state_where_its_looks_differ(tmp_path):
    r = run_driver(os.path.join(HERE, 'style_sweep_driver.mjs'), 'forced', str(tmp_path), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    after = json.loads(r.stdout.strip().splitlines()[-1])
    assert after == {'motion': None, 'disabled': False, 'border': 'rgb(128, 128, 128)'}, after

    def looks(state):
        rec = json.loads((tmp_path / f'fixture~{state}' / 'styles.json').read_text())
        return {path.rsplit('/', 1)[-1]: dict(l.split(':', 1) for l in read['']) for path, read in rec['elements'].items()}
    hover, active, focus, disabled = (looks(s) for s in ('hover', 'active', 'focus', 'disabled'))
    assert hover['button#b']['border-top-color'] == 'rgb(255, 0, 0)' and 'p#still' not in hover, hover.keys()
    assert active['button#b']['color'] == 'rgb(0, 128, 0)'
    assert focus['button#b']['outline-style'] == 'solid'
    assert disabled['button#b']['opacity'] == '0.5' and 'p#still' not in disabled
    # the browser's own focus ring draws on every element focus is forced on, the meter too
    assert all('span#meter' not in looks for looks in (hover, active, disabled)), 'what changes on its own is no state\'s look'


# past the quick loop's bound: some thirty pages each reached by a person's steps and read at rest in some ten ways, as
# the check is of every view a stylesheet draws, which a smaller sweep would leave unread. A recording, collected only
# when one is asked for: the hidden check itself is the cascade's (test_hidden_rule.py)
if OUT:
    @pytest.mark.parametrize('shard', range(SHARDS))
    def test_every_hidden_element_draws_nothing(answers, png, tmp_path, shard):
        root = tmp_path / 'drive'
        (root / 'sub').mkdir(parents=True)
        y, x = np.mgrid[0:60, 0:80]
        tifffile.imwrite(root / 'one.tif', np.stack([(x * 3).astype(np.uint8), (y * 4).astype(np.uint8)]), imagej=True, metadata={'axes': 'CYX'})
        shutil.copy(png, root / 'two.png')
        z, y, x = np.mgrid[0:6, 0:40, 0:50]
        stack = root / 'stack.tif'
        tifffile.imwrite(stack, np.stack([(x * 5 + z * 10).astype(np.uint8), (y * 6).astype(np.uint8)], axis=1), imagej=True, metadata={'axes': 'ZCYX'})
        said = own_answers(answers[0], png, str(root / 'one.tif'), str(stack), tmp_path / 'answers.json')
        a = json.loads((tmp_path / 'answers.json').read_text())
        a['sweep'] = swept(tmp_path / 'sweep')
        (tmp_path / 'answers.json').write_text(json.dumps(a))
        run('style_sweep_driver.mjs', said, answers[1], str(root), f'{shard}/{SHARDS}', *([OUT] if OUT else []))
