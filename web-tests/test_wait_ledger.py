"""req/checks/test-waits: what a driver spends asking the browser about its page through DevTools (a collection, the
page's metrics) is told in the wait ledger as its calls into the page, never left as its own steps.

How it works: a Node script (an inline script run through run_driver(None, node_args=...)) opens a drawn page with the
wait ledger on, and the test lists the folder the ledger wrote to and reads each line it told.
"""
import json
import os

import pytest

from drivers import run_driver

pytestmark = [pytest.mark.chromium_only, pytest.mark.full]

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


WHERE = """
import { pathToFileURL } from "node:url";
const { pw, launch } = await import(pathToFileURL(process.argv[2] + "/harness.mjs"));
const { serveSite } = await import(pathToFileURL(process.argv[2] + "/site_server.mjs"));
const { origin, server } = await serveSite({ "/": () => ({ type: "text/html", body: "<!doctype html><button>b</button>" }) });
const browser = await launch(pw), ctx = await browser.newContext(), page = await ctx.newPage();
await page.goto(origin + "/");
async function readTheTitle() { return page.evaluate(() => document.title); }
await readTheTitle();
await page.click("button");
// the page's own work, named as it begins, under way while the driver waits
await page.evaluate(() => {
  window.shellForTests = { work: { pending: 0, started: 0, begin(what) { this.pending++; this.started++; return () => { this.pending--; }; } } };
  const end = shellForTests.work.begin("a named job");
  setTimeout(() => { end(); window.done = true; }, 300); // waits on purpose (no event): work the page holds a while
});
await page.waitForFunction(() => window.done);
await browser.close();
server.close();
"""


def told_where(tmp_path, monkeypatch, where):
    # a driver of its own file, as the tests' drivers are, so that its calls have a place to be told by
    driver = tmp_path / 'where_driver.mjs'
    driver.write_text(WHERE)
    ledger = tmp_path / 'ledger'
    monkeypatch.setenv('WAIT_LEDGER_DIR', str(ledger))
    if where:
        monkeypatch.setenv('WAIT_LEDGER_WHERE', '1')
    else:
        monkeypatch.delenv('WAIT_LEDGER_WHERE', raising=False)
    r = run_driver(str(driver), HERE, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    [told] = [json.loads(line) for f in os.listdir(ledger) for line in open(ledger / f, encoding='utf-8')]
    return told


def test_asked_for_each_reason_is_told_by_its_call_site_and_the_pages_work_by_its_name(tmp_path, monkeypatch):
    where = told_where(tmp_path, monkeypatch, True)['where']
    assert any(k.startswith('evaluate|evaluate|') and 'readTheTitle' in k for k in where), where
    assert any(k.startswith('act|click|') for k in where), where
    assert any(k.startswith('page-wait>work:') and '#a named job|waitForFunction|' in k for k in where), where


def test_unasked_the_ledger_tells_no_call_sites(tmp_path, monkeypatch):
    assert 'where' not in told_where(tmp_path, monkeypatch, False)
