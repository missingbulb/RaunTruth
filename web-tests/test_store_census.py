"""req/checks/store-matrix: the store matrix's census (dev/tools/build/store_census.py, store_sites.mjs) and a test's
claim on a cell (store_cells.mjs), on a drawn page: each thing the census refuses seen refused, and the same page
without it seen passing.

How it works: it draws a small page in a scratch folder (copying the real outcomes module), runs the census on it (its
lister under Node, in a process, listed once a run under a file lock), and reads what it refuses; each case copies the
drawn page and spoils one thing.
"""
import json
import os
import shutil
import sys

import pytest
from census_listings import listed_once
from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import store_census  # noqa: E402 - found in its folder, once that is on the path

pytestmark = pytest.mark.full

MATRIX = {
    'held': {'id': 'an id', 'copy': 'a copy'},
    'changes': {'deleted': {'says': 'deleted'}, 'edited': {'says': 'edited'}, 'unshared': {'why': 'view', 'says': 'unshared'},
                'offline': {'why': 'offline', 'says': 'offline'}},
    'cells': {'id': {'deleted': 'missing', 'edited': {'silent': 'S1', 'decision': 'unsupported'}, 'unshared': {'read': 'denied', 'write': 'denied'}, 'offline': 'unknown'},
              'copy': {'deleted': 'missing', 'edited': {'read': 'ok', 'write': 'missing'}, 'unshared': 'n/a', 'offline': 'absorbed'}},
    'silent': {'S1': {'decision': 'unsupported'}},
    'operations': {'name': {'door': 'read', 'holds': ['id']}, 'replace': {'door': 'write', 'holds': ['id']}},
}
BUDGET = {'cell_seconds': 1.5, 'total_seconds': 120}
# the layer, drawn: a read by id that answers missing for "gone", a write, and an operation the table does not name
LAYER = '''import { Answer, Pending, ok } from "./outcomes.js";
/** @import { Ok, Missing, Denied, Unknown } from "./outcomes.js" */
/** @template T @typedef {Ok<T> | Missing | Denied | Unknown} Read */
/** @template T @param {T} v @returns {Pending<Read<T>>} */
const answered = (v) => new Pending(Promise.resolve(new Answer(/** @type {Read<T>} */ (v === "gone" ? { kind: "missing", message: "gone", error: null } : v === "cut" ? { kind: "unknown", why: "offline", message: "cut", error: null } : ok(v)))));
export const store = { name: (/** @type {string} */ id) => answered(id), replace: (/** @type {string} */ id) => answered(id), roles: (/** @type {string} */ id) => answered(id) };
export const inside = (/** @type {string} */ id) => store.name(id).orThrow();
'''
PAGE = '''import { store } from "./storage/store.js";
/** @param {string} id */
export const title = (id) => store.name(id).settle("page.title", { ok: (o) => o.value, missing: () => null, denied: () => null, unknown: (o) => o.why });
/** @param {string} id */
export function saved(id) {
  // holds: copy
  return store.replace(id).map((v) => v.length).settle("page.saved", { ok: (o) => o.value, missing: () => 0, denied: () => 0, unknown: () => 0 });
}
'''
# what the census refuses in a page's own code, each on a line of its own
BAD_PAGE = '''import { store } from "./storage/store.js";
const NAME = "page.named";
const onMissing = () => null;
/** @param {string} id */
export const unheld = (id) => store.roles(id).settle("page.unheld", { ok: (o) => o.value, missing: () => null, denied: () => null, unknown: () => null });
/** @param {string} id */
export const first = (id) => store.name(id).settle("page.twice", { ok: (o) => o.value, missing: () => null, denied: () => null, unknown: () => null });
/** @param {string} id */
export const second = (id) => store.name(id).settle("page.twice", { ok: (o) => o.value, missing: () => null, denied: () => null, unknown: () => null });
/** @param {string} id */
export const named = (id) => store.name(id).settle(NAME, { ok: (o) => o.value, missing: () => null, denied: () => null, unknown: () => null });
/** @param {string} id */
export const handed = (id) => store.name(id).settle("page.handed", { ok: (o) => o.value, missing: onMissing, denied: () => null, unknown: () => null });
/** @param {string} id */
export const thrown = (id) => store.name(id).orThrow();
/** @param {string} id */
export const peeked = async (id) => (await store.name(id).answer()).peek();
/** @param {string} id */
export const strange = (id) => store.name(id).settle("page.strange", { ok: (o) => o.value, missing: () => null, denied: () => null, unknown: () => null });
'''
CLAIMS = '''import { covering, unsupportedCell } from "../../store_cells.mjs";
// await covering(page, "page.title", "id", "unshared", async () => {});   a claim a comment shows is none
await covering(page, "page.title", "id", "deleted", async () => {});
await covering(page, "page.title", "id", "offline", async () => {});
await unsupportedCell("page.title", "denied", 12, "the owner will not serve it", async () => {});
await covering(page, "page.saved", "copy", "deleted", async () => {});
await covering(page, 'page.saved', "copy", "edited", async () => {});
'''


def draw(root, page=PAGE, claims=CLAIMS, matrix=MATRIX):
    for rel, text in (('web/storage/store.js', LAYER), ('web/page.js', page), ('web-tests/page_driver.mjs', claims),
                      ('web-tests/store_matrix.json', json.dumps(matrix)), ('web-tests/store_matrix_budget.json', json.dumps(BUDGET))):
        os.makedirs(os.path.dirname(root / rel), exist_ok=True)
        (root / rel).write_text(text)
    shutil.copy(os.path.join(HERE, '..', 'web', 'storage', 'outcomes.js'), root / 'web' / 'storage' / 'outcomes.js')
    return str(root)


@pytest.fixture(scope='session')
def censused(tmp_path_factory):
    """The census of a drawn tree, its sites listed once a run."""
    return lambda root: store_census.census(str(root), sites=listed_once(tmp_path_factory, store_census, str(root)))


@pytest.fixture(scope='module')
def good(tmp_path_factory):
    """The drawn page as the census passes it, its sites listed once: (root, sites)."""
    root = draw(tmp_path_factory.mktemp('good'))
    sites = listed_once(tmp_path_factory, store_census, root)
    assert store_census.main(['--root', root, '--write'], sites=sites) == 0
    return root, sites


@pytest.fixture(scope='module')
def bad(censused, tmp_path_factory):
    c = censused(draw(tmp_path_factory.mktemp('bad'), page=BAD_PAGE, claims=''))
    return [what for _, what in c['fails']], c


@pytest.fixture
def redrawn(good, censused, tmp_path):
    """The census of the good page with its claims or table drawn otherwise: its fails, as rule: what."""
    def redraw(**changed):
        root, sites = good
        shutil.copytree(root, tmp_path, dirs_exist_ok=True)
        draw(tmp_path, **changed)
        c = censused(tmp_path) if 'page' in changed else store_census.census(str(tmp_path), sites=sites)
        return [f'{rule}: {what}' for rule, what in c['fails'] if rule != 'doc' or 'doc' in changed.get('expect', '')]
    return redraw


def test_a_page_whose_every_cell_is_claimed_passes_and_is_counted(good):
    c = store_census.census(good[0], sites=good[1])
    assert c['fails'] == []
    # the title's missing and unknown(offline), the save's missing: claimed; the title's denied: unsupported; the save's denied and
    # unknown, which no change of Table 1 gives for a copy, are no cells
    assert c['summary'] == 'store matrix: 4 cells, 3 claimed, 1 unsupported, 0 kept away; 2 cannot arise'


def test_an_outcome_no_change_gives_is_listed_apart_as_one_that_cannot_arise(good):
    rows = [r for r in store_census.census(good[0], sites=good[1])['doc'].splitlines() if 'cannot arise' in r]
    assert [r.split(' | ')[4] for r in rows if '`page.saved`' in r] == ['denied', 'unknown'], rows


KEPT = PAGE.replace('export const title', '// kept away: denied: the page asks for access before it reads\nexport const title')
UNKEPT = CLAIMS.replace('await unsupportedCell("page.title", "denied", 12, "the owner will not serve it", async () => {});\n', '')


def test_a_cell_the_page_keeps_away_is_owed_no_claim_and_says_why(good, censused, tmp_path):
    root = shutil.copytree(good[0], tmp_path, dirs_exist_ok=True)
    draw(root, page=KEPT, claims=UNKEPT)
    c = censused(root)
    assert [f for f in c['fails'] if f[0] != 'doc'] == [] and c['summary'] == 'store matrix: 4 cells, 3 claimed, 0 unsupported, 1 kept away; 2 cannot arise'
    assert 'kept away: the page asks for access before it reads' in c['doc']


@pytest.mark.parametrize('page, claims, what', [
    (KEPT.replace('kept away: denied:', 'kept away: changed:'), UNKEPT, 'keeps away changed, which is no cell of "page.title"'),
    (KEPT.replace(': the page asks for access before it reads', ':'), UNKEPT, 'gives no reason'),
    (KEPT, CLAIMS, 'page.title / denied is kept away, and recorded unsupported too'),
    (KEPT.replace('kept away: denied:', 'kept away: unknown(offline):'), UNKEPT, 'page.title / unknown(offline) is kept away, and claimed by a test too'),
    (PAGE, CLAIMS + 'await unsupportedCell("page.saved", "unknown", 12, "the owner will not serve it", async () => {});\n', 'names an outcome that cannot arise'),
])
def test_the_census_refuses_a_cell_kept_away_or_recorded_where_it_cannot_be(redrawn, page, claims, what):
    fails = redrawn(page=page, claims=claims)
    assert any(what in f for f in fails), '\n'.join(fails)


def test_a_site_is_read_with_its_operation_its_outcomes_and_what_it_holds(good):
    sites = {s['site']: s for s in good[1]['sites']}
    assert set(sites) == {'page.title', 'page.saved'} and good[1]['escapes'] == []
    assert sites['page.title']['op'] == 'name' and sites['page.title']['kinds'] == ['ok', 'missing', 'denied', 'unknown']
    assert sites['page.title']['readsWhy'] == {'ok': False, 'missing': False, 'denied': False, 'unknown': True}
    assert sites['page.saved']['op'] == 'replace' and sites['page.saved']['holds'] == ['copy']
    start, end = sites['page.title']['handlers']['missing']
    assert PAGE[start:end] == '() => null'


@pytest.mark.parametrize('what', [
    '"page.unheld" (op roles): its operation is none',
    'the site "page.twice" is also at web/page.js:7',
    'settle() names its site with NAME',
    '"page.handed" hands settle() something other than one arrow function per outcome',
    'web/page.js:15: reaches a store answer with .orThrow() outside the storage layer',
    'web/page.js:17: reaches a store answer with .answer() outside the storage layer',
    'web/page.js:17: reaches a store answer with .peek() outside the storage layer',
    'page.strange / missing: no test claims it (by id x deleted)',
    'page.strange / denied: no test claims it (by id x unshared)',
])
def test_the_census_refuses_in_a_pages_code(bad, what):
    assert any(what in f for f in bad[0]), '\n'.join(bad[0])


def test_a_site_the_census_could_not_place_is_not_also_told_uncovered(bad):
    assert not any(f.startswith('page.unheld /') for f in bad[0]), '\n'.join(bad[0])


@pytest.mark.parametrize('line, what', [
    ('', 'page.title / unknown(offline): no test claims it (by id x offline)'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait covering(page, "page.nowhere", "id", "deleted", async () => {});', 'names no site'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait covering(page, "page.title", "token", "deleted", async () => {});', 'names no held thing'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait covering(page, "page.title", "id", "burnt", async () => {});', 'names no change'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait covering(page, "page.title", "copy", "deleted", async () => {});', 'the site holds id, not copy'),
    ('await covering(page, "page.title", "id", "edited", async () => {});', 'Table 1 gives a read of it silent'),
    ('await covering(page, "page.title", "id", change, async () => {});', 'covering() does not name its cell with strings written there'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait unsupportedCell("page.title", "changed", 12, "why", async () => {});', 'names no outcome the site handles past ok'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait unsupportedCell("page.title", "denied", 12, " ", async () => {});', 'names no issue, or no reason'),
    ('await covering(page, "page.title", "id", "offline", async () => {});\nawait unsupportedCell("page.title", "denied", issue, why, async () => {});', 'unsupportedCell() does not name its cell'),
])
def test_the_census_refuses_in_the_tests_claims(redrawn, line, what):
    claims = CLAIMS.replace('await covering(page, "page.title", "id", "offline", async () => {});', line)
    assert claims != CLAIMS
    fails = redrawn(claims=claims)
    assert any(what in f for f in fails), '\n'.join(fails)


def test_an_operation_the_layer_composes_is_placed_by_the_composed_table_and_its_cells_counted(good, censused, tmp_path):
    root, _ = good
    shutil.copytree(root, tmp_path, dirs_exist_ok=True)
    draw(tmp_path, page=BAD_PAGE, claims='', matrix={**MATRIX, 'composed': {'roles': {'door': 'read', 'holds': ['id']}}})
    c = censused(tmp_path)
    fails = [what for _, what in c['fails']]
    assert not any('"page.unheld"' in f for f in fails), '\n'.join(fails)
    assert any(f.startswith('page.unheld / missing: no test claims it (by id x deleted)') for f in fails), '\n'.join(fails)


def test_a_silent_case_with_no_decision_is_refused_and_one_decided_is_not(redrawn):
    fails = redrawn(matrix={**MATRIX, 'silent': {}})
    assert fails == ['silent: the silent case S1 (id x edited) has no decision under "silent"']


def test_a_stale_document_is_refused_and_written_anew_passes(good, tmp_path):
    root = shutil.copytree(good[0], tmp_path, dirs_exist_ok=True)
    doc = os.path.join(root, store_census.DOC)
    with open(doc, 'a', encoding='utf-8') as f:
        f.write('edited by hand\n')
    assert [rule for rule, _ in store_census.census(str(root), sites=good[1])['fails']] == ['doc']
    os.remove(doc)
    assert [rule for rule, _ in store_census.census(str(root), sites=good[1])['fails']] == ['doc']
    assert store_census.main(['--root', str(root), '--write'], sites=good[1]) == 0
    text = open(doc, encoding='utf-8').read()
    assert '| `page.title` | `web/page.js` | name (read) | id | unknown(offline) | id x offline | web-tests/page_driver.mjs |' in text, text
    assert 'unsupported #12 (web-tests/page_driver.mjs)' in text


# a claim made under Node on the drawn page: Drive said to have answered 404, and the title asked of an id that is gone,
# then of one that is there, whose missing handler never runs
CLAIMING = '''import { pathToFileURL } from "node:url";
import path from "node:path";
import { covering, underNode } from %(cells)s;
const { title } = await import(pathToFileURL(path.join(process.env.STORE_MATRIX_ROOT, "web", "page.js")).href);
const drive = { calls: [] }, node = underNode({ drive, signIn: { tokens: new Map() } });
const answered = (status, kind = "details") => drive.calls.push({ method: "GET", kind, fields: "name", status, answered: 1 });
if (process.argv[2] === "cut")
  // the site's own call cut, and a download the page had under way answered after it
  await covering(node, "page.title", "id", "offline", async () => { answered(null); answered(200, "download"); await title("cut"); });
else if (process.argv[2] === "held") {
  // the call held at Drive before the case, which answers it
  const call = { method: "GET", kind: "details", fields: "name" };
  drive.calls.push(call);
  await covering(node, "page.title", "id", "deleted", async () => { Object.assign(call, { status: 404, answered: 1 }); await title("gone"); });
} else if (process.argv[2] === "waits")
  // the case waits longer than the budget, as on a busy machine, doing nothing itself meanwhile
  await covering(node, "page.title", "id", "deleted", async () => { await new Promise((r) => setTimeout(r, 2000)); answered(404); await title("gone"); }); // waits on purpose (no event): the case is time passing past the budget with no work in it
else if (process.argv[2] === "works") {
  // the case works longer than the budget: two seconds of CPU time, however busy the machine
  await covering(node, "page.title", "id", "deleted", async () => { const from = process.cpuUsage(); while (((d) => d.user + d.system)(process.cpuUsage(from)) < 2e6); answered(404); await title("gone"); });
} else await covering(node, "page.title", "id", "deleted", async () => { answered(404); await title(process.argv[2]); });
'''


def claimed(good, tmp_path, id):
    script = tmp_path / 'claiming.mjs'
    script.write_text(CLAIMING % {'cells': json.dumps('file://' + os.path.join(HERE, 'instruments', 'store_cells.mjs'))})
    r = run_driver(str(script), id, env={**os.environ, 'STORE_MATRIX_ROOT': good[0]}, check=False)
    return r.returncode, r.stdout + r.stderr


def test_a_claim_whose_handler_ran_after_drives_answer_holds_and_says_its_time(good, tmp_path):
    code, out = claimed(good, tmp_path, 'gone')
    assert code == 0 and 'the missing handler of "page.title" ran' in out and 'FAILED' not in out, out
    line = next(l for l in out.splitlines() if l.startswith('store-cells: '))
    assert list(json.loads(line[len('store-cells: '):])['cells']) == ['page.title/id/deleted']


def test_a_cell_is_held_to_the_budget_by_its_own_work_never_by_its_waiting(good, tmp_path):
    code, out = claimed(good, tmp_path, 'waits')
    assert code == 0 and 'FAILED' not in out, out
    code, out = claimed(good, tmp_path, 'works')
    assert code != 0 and 'within 1.5 s' in out, out


def test_an_offline_claim_holds_whatever_call_was_answered_last(good, tmp_path):
    code, out = claimed(good, tmp_path, 'cut')
    assert code == 0 and 'the unknown handler of "page.title" ran' in out and 'FAILED' not in out, out


def test_a_claim_holds_on_a_call_made_before_it_and_answered_in_it(good, tmp_path):
    code, out = claimed(good, tmp_path, 'held')
    assert code == 0 and 'the missing handler of "page.title" ran' in out and 'FAILED' not in out, out


def test_a_claim_whose_handler_did_not_run_fails(good, tmp_path):
    code, out = claimed(good, tmp_path, 'here')
    assert code == 1 and 'FAILED: store cell page.title / id x deleted: the missing handler of "page.title" ran' in out, out
