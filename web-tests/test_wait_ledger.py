"""req/checks/test-waits: what a driver spends asking the browser about its page through DevTools (a collection, the
page's metrics) is told in the wait ledger as its calls into the page, never left as its own steps."""
import json
import os

import pytest

from drivers import run_driver

pytestmark = pytest.mark.chromium_only

HERE = os.path.dirname(os.path.abspath(__file__))

SCRIPT = """
import { pathToFileURL } from "node:url";
const { pw, launch } = await import(pathToFileURL(process.argv[1] + "/harness.mjs"));
const browser = await launch(pw), ctx = await browser.newContext(), page = await ctx.newPage();
await page.setContent("<p>a page</p>");
const cdp = await ctx.newCDPSession(page);
const t = performance.now();
for (let k = 0; k < 20; k++) { await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("Performance.getMetrics"); }
console.log(JSON.stringify({ asked: performance.now() - t }));
await browser.close();
"""


def test_a_drivers_devtools_calls_are_told_as_its_calls_into_the_page(tmp_path, monkeypatch):
    monkeypatch.setenv('WAIT_LEDGER_DIR', str(tmp_path))
    r = run_driver(None, HERE, node_args=['--input-type=module', '-e', SCRIPT], check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    asked = json.loads(r.stdout.strip().splitlines()[-1])['asked']
    [told] = [json.loads(line) for f in os.listdir(tmp_path) for line in open(tmp_path / f, encoding='utf-8')]
    assert told['ms'].get('evaluate', 0) >= 0.9 * asked, (asked, told)
