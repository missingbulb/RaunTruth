"""An element carrying hidden draws nothing, on either page, whatever a stylesheet says of its kind:
each study fresh and with its model on screen, Study Setup on each tab, every dialog, menu and popover open, in each
theme, motion and width (style_sweep_driver.mjs). With STYLE_SNAPSHOT set, each view's computed styles and DOM are
written under it, the recording dev/tools/build/style_diff.py compares, each view in a folder named for it."""
import json
import os
import shutil
import sys

import numpy as np
import pytest
import tifffile
from drivers import run_driver
from PIL import Image

from test_shell_states_page import own_answers
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'studies', 'nor', 'algorithm-tests'))
from synthetic_nor import nor_image  # noqa: E402  (NoR's drawn image, outside the tests' path)
OUT = os.environ.get('STYLE_SNAPSHOT')
SHARDS = 4
# the somata of the Microglia Finder's drawn section, which its stand-in run finds
CELLS = [(40, 30), (90, 60), (200, 40), (180, 120)]


def section(path):
    """A small section for the Microglia Finder: Iba1 somata (the PNG's green) over dim noise."""
    rng = np.random.default_rng(3)
    a = (rng.random((160, 240, 3)) * 30).astype(np.uint8)
    yy, xx = np.mgrid[:160, :240]
    for x, y in CELLS:
        a[..., 1] = np.maximum(a[..., 1], (220 * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / 32)).astype(np.uint8))
    Image.fromarray(a).save(path)
    return path


def test_the_hidden_check_sees_a_hidden_element_shown():
    r = run_driver(os.path.join(HERE, 'style_sweep_driver.mjs'), 'fixture', check=False, timeout=60)
    assert r.returncode == 1 and 'div#shown.row (display: flex)' in r.stderr and '#gone' not in r.stderr and '#kept' not in r.stderr, r.stdout + r.stderr


# the states are forced through Chromium's own devtools, which another engine has none of
@pytest.mark.chromium_only
def test_a_view_is_read_again_under_each_forced_state_where_its_looks_differ(tmp_path):
    r = run_driver(os.path.join(HERE, 'style_sweep_driver.mjs'), 'forced', str(tmp_path), check=False, timeout=60)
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
# the check is of every view a stylesheet draws, which a smaller sweep would leave unread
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
    # a NoR image whose first area holds a candidate the finder finds, so the walk opens on a candidate's card
    a['files']['nor']['image'] = nor_image(str(tmp_path / 'nor.tif'), side=200, n=20, seed=21)
    a['microglia'] = {'image': section(str(tmp_path / 'section.png')),
                      'cells': [{'id': f'c{k + 1}', 'x': x, 'y': y, 'r': 5, 'checked': False} for k, (x, y) in enumerate(CELLS)]}
    (tmp_path / 'answers.json').write_text(json.dumps(a))
    run('style_sweep_driver.mjs', said, answers[1], str(root), f'{shard}/{SHARDS}', *([OUT] if OUT else []), timeout=600)
