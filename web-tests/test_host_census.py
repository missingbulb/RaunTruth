"""req/checks/host-matrix: the package host's census (dev/tools/build/host_census.py, host_sites.mjs) on a drawn shell:
each thing the census refuses seen refused, and the same shell without it seen passing; and the real tree passing.

How it works: it draws a small shell in a scratch folder (copying the real package host), runs the census on it (its
lister under Node, in a process, listed once a run under a file lock) and on the real tree, and reads what it refuses.
"""
import json
import os
import shutil
import sys

import pytest
from census_listings import listed_once

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import host_census  # noqa: E402 - found in its folder, once that is on the path

pytestmark = pytest.mark.full

MATRIX = {
    'held': {'cached': 'kept by the service worker', 'uncached': 'nothing kept'},
    'changes': {'offline': {'knob': 'offline'}, 'down': {'knob': 'down'}, 'blocked': {'knob': 'blocked'}, 'slow': {'knob': 'slow'}},
    'cells': {'cached': {'offline': 'ok', 'down': 'ok', 'blocked': 'ok', 'slow': 'ok'},
              'uncached': {'offline': 'fails', 'down': 'fails', 'blocked': 'fails', 'slow': 'ok'}},
}
# two places the shell loads from the host, one by a constant made from another, and a cell the page keeps away
PAGE = '''import { hostLoad } from "./formats/package_host.js";
const CDN = "https://cdn.jsdelivr.net/npm/";
const LIB = CDN + "lib.json";
export const decoder = () => hostLoad("dec", () => import(CDN + "dec.mjs"));
// kept away: uncached x blocked: the page asks for it only once the host answered
export const listing = () => hostLoad("lib", () => fetch(LIB));
'''
CLAIMS = '''import { hostCovering, unsupportedHostCell } from "./host_cells.mjs";
// await hostCovering(page, "lib", "uncached", "slow", async () => {});   a claim a comment shows is none
await hostCovering(page, "dec", "uncached", "offline", async () => {});
await hostCovering(page, "dec", "uncached", "down", async () => {});
await unsupportedHostCell("dec", "uncached", "blocked", 12, "the owner will not serve it", async () => {});
await hostCovering(page, "lib", "uncached", "offline", async () => {});
await hostCovering(page, 'lib', "uncached", "down", async () => {});
'''


def draw(root, page=PAGE, claims=CLAIMS, more=None, matrix=MATRIX):
    files = {'web/page.js': page, 'web-tests/page_driver.mjs': claims, 'web-tests/host_matrix.json': json.dumps(matrix), **(more or {})}
    for rel, text in files.items():
        os.makedirs(os.path.dirname(os.path.join(root, rel)), exist_ok=True)
        with open(os.path.join(root, rel), 'w') as f:
            f.write(text)
    os.makedirs(os.path.join(root, 'web', 'formats'), exist_ok=True)
    shutil.copy(os.path.join(HERE, '..', 'web', 'formats', 'package_host.js'), os.path.join(root, 'web', 'formats', 'package_host.js'))
    return str(root)


@pytest.fixture(scope='session')
def fails(tmp_path_factory):
    """The census's fails on a drawn shell, as rule: what; its sites listed once a run."""
    return lambda root: [f'{rule}: {what}' for rule, what in host_census.census(root, sites=listed_once(tmp_path_factory, host_census, root))['fails']
                         if rule != 'doc']


def test_a_shell_whose_every_cell_is_claimed_passes_and_is_counted(tmp_path, tmp_path_factory):
    root = draw(tmp_path)
    sites = listed_once(tmp_path_factory, host_census, root)
    assert host_census.main(['--root', root, '--write'], sites=sites) == 0
    c = host_census.census(root, sites=sites)
    assert c['fails'] == [] and c['summary'] == 'host matrix: 2 sites, 6 cells, 4 claimed, 1 unsupported, 1 kept away'
    assert 'kept away: the page asks for it only once the host answered' in c['doc']


ELSEWHERE = 'import { hostLoad } from "./formats/package_host.js";\nexport const again = () => hostLoad("dec", () => import("https://cdn.jsdelivr.net/npm/x.mjs"));\n'


@pytest.mark.parametrize('page, claims, more, what', [
    (PAGE + 'export const stray = () => fetch(CDN + "x.json");\n', CLAIMS, None, 'escape: web/page.js:7:'),
    (PAGE + 'const NAME = "dec";\nexport const named = () => hostLoad(NAME, () => import(LIB));\n', CLAIMS, None, 'hostLoad() names its site with NAME'),
    (PAGE, CLAIMS, {'web/other.js': ELSEWHERE}, 'duplicate: the site "dec" is named in more than one file'),
    (PAGE, CLAIMS.replace('await hostCovering(page, "dec", "uncached", "down", async () => {});\n', ''), None, 'uncovered: dec / uncached x down'),
    (PAGE, CLAIMS + 'await hostCovering(page, "dec", "cached", "down", async () => {});\n', None, 'Table 1 says the load is ok there'),
    (PAGE, CLAIMS + 'await hostCovering(page, "gone", "uncached", "down", async () => {});\n', None, 'names no site of the shell\'s'),
    (PAGE, CLAIMS + 'const change = "down";\nawait hostCovering(page, "dec", "uncached", change, async () => {});\n', None, 'page_driver.mjs:9: hostCovering() does not name its cell'),
    (PAGE.replace(': the page asks for it only once the host answered', ':'), CLAIMS, None, 'keeps away uncached x blocked and gives no reason'),
    (PAGE.replace('uncached x blocked', 'cached x blocked'), CLAIMS, None, 'keeps away cached x blocked, on which Table 1 says no load fails'),
    (PAGE, CLAIMS + 'await hostCovering(page, "lib", "uncached", "blocked", async () => {});\n', None, 'lib / uncached x blocked is kept away, and claimed'),
], ids=['escape', 'unnamed-site', 'duplicate', 'uncovered', 'ok-cell', 'no-site', 'unnamed-cell', 'kept-no-reason', 'kept-ok-cell', 'kept-and-claimed'])
def test_what_the_census_refuses(fails, tmp_path, page, claims, more, what):
    found = fails(draw(tmp_path, page, claims, more))
    assert any(what in f for f in found), found


def test_the_table_decides_each_pair(fails, tmp_path):
    undecided = dict(MATRIX, cells={**MATRIX['cells'], 'uncached': {**MATRIX['cells']['uncached'], 'slow': 'maybe'}})
    assert any(f.startswith("table: Table 1 gives uncached x slow 'maybe'") for f in fails(draw(tmp_path, matrix=undecided)))


def test_the_shell_itself_passes_with_its_doc_current():
    c = host_census.census()
    assert c['fails'] == [], c['fails']
    assert c['cells'] >= 18 and c['kept'] + c['claimed'] + c['unsupported'] == c['cells']
