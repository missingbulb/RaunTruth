"""req/checks/test-waits/motion: in a page test's Chromium, the page's motions run faster than a person's
(fakes/motion_pace.mjs): a transition starts and ends as ever, in a fraction of its time.

How it works: a Node script (an inline script run through run_driver(None, node_args=...)) opens a drawn page in the
tests' Chromium with the motion pace fake and times a transition from start to end.
"""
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
await page.setContent('<div id="box" style="width: 10px; transition: width 1s linear"></div>');
const took = await page.evaluate(() => new Promise((ended) => {
  const box = document.getElementById("box"), t = performance.now();
  box.addEventListener("transitionend", () => ended(performance.now() - t));
  requestAnimationFrame(() => { box.style.width = "100px"; });
}));
console.log(JSON.stringify({ took }));
await browser.close();
"""


def test_a_second_long_transition_ends_in_a_fraction_of_it():
    r = run_driver(None, HERE, node_args=['--input-type=module', '-e', SCRIPT], check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    took = json.loads(r.stdout.strip().splitlines()[-1])['took']
    assert took < 300, took
