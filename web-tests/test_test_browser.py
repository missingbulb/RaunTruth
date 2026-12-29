"""req/checks/test-browser: the page tests' browser keeps what it writes in memory.

How it works: a Node script (an inline script run through run_driver(None, node_args=...)) opens the tests' browser
and reads where it keeps what it writes; another case reads /proc/mounts for the temporary folder's file system and runs
a script written there, in a process.
"""
import json
import os
import subprocess
import tempfile

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))

# the browser the harness launches: the folder its profile is in, named by its command line (Chromium, Firefox) or, where
# the command line carries none (WebKit), by the folder Playwright made for it
SCRIPT = """
import { pathToFileURL } from "node:url";
import fs from "node:fs";
const { pw, launch } = await import(pathToFileURL(process.argv[1] + "/harness.mjs"));
const browser = await launch(pw), ctx = await browser.newContext(), page = await ctx.newPage();
const rows = fs.readdirSync("/proc").filter((p) => /^\\d+$/.test(p)).map((pid) => {
  try { return [null, pid, fs.readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ")[1], fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\\0/g, " ")]; } catch { return null; }
}).filter(Boolean);
const mine = new Set([String(process.pid)]);
for (let grew = true; grew;) { grew = false; for (const [, pid, ppid] of rows) if (mine.has(ppid) && !mine.has(pid)) { mine.add(pid); grew = true; } }
const args = rows.filter(([, pid]) => mine.has(pid) && pid !== String(process.pid)).map((r) => r[3]).filter((a) => !/^\\S*node\\b/.test(a));
const profile = args.map((a) => (a.match(/(?:--user-data-dir=|^\\S*firefox\\S* .*-profile )(\\S+)/) || [])[1]).find(Boolean) || browser._connection.toImpl(browser)._userDataDirForTest;
console.log(JSON.stringify({ profile }));
await browser.close();
"""


def on_tmpfs(path):
    path = os.path.realpath(path)
    best = ('', '')
    for line in open('/proc/mounts'):
        _, point, kind, *_ = line.split()
        if (path == point or path.startswith(point.rstrip('/') + '/')) and len(point) > len(best[0]):
            best = (point, kind)
    return best[1] == 'tmpfs'


def test_a_runs_temporary_files_are_in_memory_and_run_what_a_test_writes_there():
    assert on_tmpfs(tempfile.gettempdir()), tempfile.gettempdir()
    with tempfile.TemporaryDirectory() as d:
        script = os.path.join(d, 'says')
        with open(script, 'w') as f:
            f.write('#!/bin/sh\necho ran\n')
        os.chmod(script, 0o755)
        assert subprocess.run([script], capture_output=True, text=True).stdout == 'ran\n'


def test_the_browser_writes_in_memory():
    r = run_driver(None, HERE, node_args=['--input-type=module', '-e', SCRIPT], check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    got = json.loads(r.stdout.strip().splitlines()[-1])
    assert got['profile'] and on_tmpfs(got['profile']), got
