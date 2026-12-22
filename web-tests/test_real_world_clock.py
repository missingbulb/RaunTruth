"""req/checks/test-waits/clock: the page's pacing on the test's clock (fakes/real_world_clock.mjs), under Node: the fake
serves every name the page's pacing exports, a held quiet spell answers a burst once, when the clock reaches its
end, counted as the page's work until then, and a cadence keeps real time until a test holds it still.

How it works: the page's pacing modules are copied into a scratch folder beside the clock fake and run under Node by
an inline script (an inline script run through run_driver(None, node_args=...)), which drives the clock and reads what
the pacing did.
"""
import json
import os
import shutil

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
PACING_DIR = os.path.join(HERE, '..', 'web', 'base')
FAKE = os.path.join(HERE, 'fakes', 'real_world_clock.mjs')

SCRIPT = """
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const [fake, real, held] = process.argv.slice(1);
const { CLOCK, PRELUDE, HELD, REAL } = await import(pathToFileURL(fake));
globalThis.window = globalThis;
CLOCK();
fs.writeFileSync(held, PRELUDE + fs.readFileSync(real, "utf8"));
const { settle } = await import(pathToFileURL(held));
const { work } = await import(pathToFileURL(held.replace(/[^/]+$/, "pending.js")));
const exported = Object.keys(await import(pathToFileURL(real))).sort();
const calls = [];
const quiet = settle(500, (v) => { calls.push(v); });
quiet("a"); quiet("b");
realWorldClock.tick(300);
quiet("c");
realWorldClock.tick(499);
const before = { calls: calls.length, pending: work.pending };
realWorldClock.tick(1);
await null; await null;
const { every } = await import(pathToFileURL(held));
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
const native = globalThis.setInterval, beats = [];
globalThis.setInterval = (fn, ms, ...a) => { beats.push(fn); return native(fn, ms, ...a); };
let ticks = 0, ticked;
const first = new Promise((ok) => { ticked = ok; });
const stop = every(10, () => { ticks++; ticked(); });
await first;
const ticking = ticks;
realWorldClock.stillCadences();
for (const beat of beats) beat();
stop();
globalThis.setInterval = native;
const cadence = { ticking: ticking > 0, beats: beats.length > 0, still: ticks - ticking };
console.log(JSON.stringify({ exported, served: [...HELD, ...REAL].sort(), before, calls, pending: work.pending, cadence }));
"""


@pytest.fixture(scope='module')
def out(tmp_path_factory):
    d = tmp_path_factory.mktemp('pacing')
    shutil.copy(os.path.join(PACING_DIR, 'pending.js'), d / 'pending.js')
    r = run_driver(None, FAKE, os.path.join(PACING_DIR, 'pacing.js'), d / 'pacing.js', node_args=['--input-type=module', '-e', SCRIPT], check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_the_fake_serves_every_name_the_pages_pacing_exports(out):
    assert out['served'] == out['exported']


def test_a_burst_is_answered_once_when_the_clock_reaches_its_last_calls_rest(out):
    assert out['before'] == {'calls': 0, 'pending': 1}
    assert out['calls'] == ['c'] and out['pending'] == 0


def test_a_cadence_keeps_real_time_and_ticks_no_more_once_held_still(out):
    assert out['cadence'] == {'ticking': True, 'beats': True, 'still': 0}
