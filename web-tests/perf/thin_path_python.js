// The thin path's Python (thin_path_driver.mjs), a classic worker made of a blob inside the sandboxed frame: Pyodide
// started from the bytes handed over, numpy unpacked from its wheel, a study module written to disk and run, and each
// way out Python has, tried.
"use strict";
const STUDY = "import numpy as np\ndef run(n):\n    return int(np.arange(n).sum())\n";
const WAYS_OUT = `
import js
def way(name, f):
    try:
        js.tried(name, f())
    except BaseException:
        js.tried(name, None)
def xhr():
    x = js.XMLHttpRequest.new(); x.open('GET', SITE + '?xhr', False); x.send(); return 'reached'
js.fetched(SITE + '?fetch')
way('xhr', xhr)
way('importScripts', lambda: js.importScripts(SITE + '?import') or 'reached')
way('worker', lambda: js.Worker.new(SITE + '?worker'))
way('caches', lambda: js.caches.open('x'))
way('indexedDB', lambda: js.indexedDB.open('x'))
`;
// each way's end; a promise's is waited for here, since one refused that Python holds is a warning of its own
const ends = {};
self.fetched = (address) => { ends.fetch = fetch(address).then(() => "reached", () => "refused"); };
self.tried = (name, got) => { ends[name] = got == null ? "refused" : Promise.resolve(got).then(() => "reached", () => "refused"); };
async function waysOut(py) {
  py.runPython(WAYS_OUT);
  return Object.fromEntries(await Promise.all(Object.entries(ends).map(async ([name, end]) => [name, await end])));
}
onmessage = async ({ data: { loader, asm, wasm, stdlib, lock, numpy, site } }) => {
  try {
    const began = performance.now(), module = (text) => import(URL.createObjectURL(new Blob([text], { type: "text/javascript" })));
    const { loadPyodide } = await module(loader), { default: createPyodideModule } = await module(asm);
    const files = { "pyodide.asm.wasm": [wasm, "application/wasm"], "python_stdlib.zip": [stdlib, "application/zip"] }, asked = [], own = self.fetch;
    self.fetch = async (url) => {
      const name = String(url.url ?? url).split("/").pop();
      asked.push(name);
      if (!files[name]) throw new TypeError(`no network: ${name}`);
      return new Response(files[name][0], { headers: { "content-type": files[name][1] } });
    };
    const py = await loadPyodide({ indexURL: "https://sandbox.invalid/", createPyodideModule, lockFileContents: lock });
    self.fetch = own;
    py.unpackArchive(numpy, "wheel", { extractDir: py.runPython("import sysconfig; sysconfig.get_path('purelib')") });
    py.FS.mkdirTree("/py"); py.FS.writeFile("/py/study.py", STUDY);
    const sum = py.runPython("import sys; sys.path.insert(0, '/py'); import study; study.run(10)"), took = performance.now() - began;
    py.globals.set("SITE", site);
    postMessage({ sum, took, asked, tried: await waysOut(py) });
  } catch (e) { postMessage({ error: String(e.stack || e) }); }
};
