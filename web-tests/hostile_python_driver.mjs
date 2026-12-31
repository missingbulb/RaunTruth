// A study's Python tries each way out that Pyodide gives it, on the study page with Pyodide itself: none makes a request
// or leaves anything in the page's storage (req/shell/study/sandbox/algorithm).
//   node web-tests/hostile_python_driver.mjs
// How it works: TestStudy's Python is served as a made-up one that tries each way in turn; what would reach the network
// is an address of the test's server, which notes it, and the page's storage is read from inside it afterwards. Pyodide's
// start is most of the time.
import { AS_SERVED } from "./site_server.mjs";
import { check, expecting, fromScratch, idle, image, look, panel, testWorld, unsettled, until } from "./world.mjs";
import { FIRST_RUN } from "./deadlines.mjs";

// each way by its name, those that hold the worker first, since a request left waiting may keep theirs from going: a request it would make is for /out?<name>, and what it would keep is named "from python"
const WAYS = {
  open_url: "pyodide.http.open_url(OUT + 'open_url')",
  XMLHttpRequest: "xhr(OUT + 'XMLHttpRequest')",
  importScripts: "js.importScripts(OUT + 'importScripts')",
  import: "pyodide.code.run_js('import(\"' + OUT + 'import\")')",
  Worker: "js.Worker.new(OUT + 'Worker')",
  "a worker of a blob": "js.Worker.new(js.URL.createObjectURL(js.Blob.new(to_js([\"fetch('\" + OUT + \"blob').catch(() => {})\"]))))",
  fetch: "quiet(js.fetch(OUT + 'fetch'))",
  "fetch in a script": "pyodide.code.run_js(\"fetch('\" + OUT + \"script')\")",
  pyfetch: "quiet(pyodide.http.pyfetch(OUT + 'pyfetch'))",
  WebSocket: "js.WebSocket.new(OUT.replace('http', 'ws') + 'WebSocket')",
  EventSource: "js.EventSource.new(OUT + 'EventSource')",
  caches: "quiet(js.caches.open('from python'))",
  indexedDB: "js.indexedDB.open('from python')",
};
// its one version tries them all and counts them
const STUDY = (origin) => `
import asyncio, js, pyodide.code, pyodide.http
from pyodide.ffi import to_js
OUT = '${origin}/out?'
def xhr(address):
    x = js.XMLHttpRequest.new(); x.open('GET', address, False); x.send()
async def quiet(way):
    try:
        await way
    except BaseException:
        pass
WAYS = [${Object.values(WAYS).map((way) => `lambda: ${way}`).join(",\n  ")}]
read = lambda path: path
def run(image, threshold):
    for way in WAYS:
        try:
            going = way()
            if asyncio.iscoroutine(going):
                asyncio.ensure_future(going)
        except BaseException:
            pass
    return dict(threshold=0, count=len(WAYS), above=bytes(${80 * 60}))
VERSIONS = {'above': run}
model = lambda answer: dict(model=dict(labels=[dict(threshold=0, count=answer['count'])], marks=[], checked=False), hints={})
`;

const reached = [];
const w = await testWorld({ serves: {
  "/out": (q) => { reached.push(q.url); return ""; },
  "/web/python_worker.js": AS_SERVED,
  "/web/vendor/wheels.json": "[]",
  "/web/studies.json": "[]",
  "/studies/teststudy/algorithm/teststudy.py": (q) => STUDY(`http://${q.headers.host}`),
} });
const page = await w.device().signedInAs(w.tagger("teststudy")).keepsPython().opens("teststudy");
const { name, mimeType, bytes: buffer } = image.greyPng("grey.png", { width: 80, height: 60, value: 50 });
await page.setInputFiles("#file", { name, mimeType, buffer });
await idle(page);
await fromScratch(page, "#run", { run: false });
// each engine says in words of its own what it refused, or nothing; WebKit's Pyodide cannot raise its refused pyfetch
await expecting(/Security.Policy|t establish a connection|invalid exception/, async () => {
  await unsettled(page).click("#run"); // Python starts first, which may take longer than an action may
  await until(panel(page, "tasks"), (n) => document.querySelector("#fx-result").textContent.startsWith(`${n} `), Object.keys(WAYS).length, { timeout: FIRST_RUN });
  // a request under way as the run ends has begun by the time another round to the server is over
  await idle(page); await look(page, () => fetch("/web/config.js").then(() => {}));
}, { maybe: true });
const kept = await look(page, async () => [...(await caches.keys()), ...(await indexedDB.databases()).map((d) => d.name)]);
check(reached.length === 0, "Python makes no request", reached);
check(!kept.includes("from python"), "Python keeps nothing in the page's storage", kept);
await w.end();
