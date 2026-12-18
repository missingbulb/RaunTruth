// Runs a study's Python under Pyodide, off the page's thread: the study its address names (worker.js?study=<id>),
// with the packages, module folders and entry module its study.json names, and then any other the page swaps
// in (study {id}) in the same Python.
// Messages out while a study loads: progress {text}, ready {info}, error {text}; the rest are the bridge's.
// A module worker: its imports are fetched with CORS, so the service worker can cache them.
import { bridge } from "./study/bridge.js";
import { hostLoad } from "./formats/package_host.js";
import { CORE, PYODIDE, NOT_HERE, NOT_ANSWERED, packagesOf, studyModules, codeHash } from "./study/python_files.js";
import { tiffCodecs } from "./formats/tiff_codecs.js";
import { complete } from "./storage/study_layout.js";
import { describeError, installErrorCapture } from "./base/error_capture.js";
/** @import { PyodideAPI } from "pyodide" */
/** @import { CompletedStudy, PythonPlaces } from "./storage/study_layout.js" */
/** @import { OfflineListing, PackageFile, PythonNeeds } from "./study/python_files.js" */

/**
 * The running Python, with the Emscripten module whose memory the page is told of
 * @typedef {PyodideAPI & { _module: { HEAPU8: Uint8Array } }} Python
 */
/**
 * The parts of a study.json this worker reads, and the study once its folder's places are filled in
 * @typedef {{ python: PythonNeeds & { entry: string }, progress?: { readonly [action: string]: string } }} PythonStudyJson
 */
/** @typedef {CompletedStudy<PythonStudyJson> & { python: PythonStudyJson["python"] & PythonPlaces }} LoadedStudy */
/**
 * A message to the page: progress, ready, error, busy, or the bridge's
 * @typedef {{ type: string, [key: string]: unknown }} WorkerMessage
 */
/**
 * A message from the page: a study to load, or one for the bridge
 * @typedef {{ type: "study", id: string }} StudyRequest
 */
/** @typedef {ReturnType<typeof bridge>} Answer */

const say = (/** @type {string} */ text) => post({ type: "progress", text });
let /** @type {Python | undefined} */ py, /** @type {LoadedStudy | undefined} */ manifest, /** @type {string | null | undefined} */ current;
const first = new URL(self.location.href).searchParams.get("study");
// Python itself starts once, while the first study's packages download
/** @type {Promise<Python>} */
const python = hostLoad("python", () => import(PYODIDE + "pyodide.mjs").then(({ loadPyodide }) => loadPyodide({ indexURL: PYODIDE })));
python.catch(() => {}); // reported where it is awaited
const unpacked = new Set(); // the wheels already in Python's site-packages, by URL
// the release's files, from which the importer knows the study's modules; none where the site has no list
/** @type {Promise<OfflineListing | null>} */
const listing = fetch(new URL("offline.json", self.location.href)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
// whether these files are on this device already, so their reading is not told as a download
const kept = (/** @type {string[]} */ urls) => Promise.all(urls.map((u) => caches.match(u))).then((hits) => hits.every(Boolean), () => false);

// A study into the running Python: the packages it names that are not there yet, then its entry module, with
// the modules the study before it imported from its own folders forgotten, so a name two studies share
// imports the new one's.
/** @param {string | null} id */
async function loadStudy(id) {
  try { unloaded = null; await loading(id); } catch (e) { unloaded = e; throw e; }
}
/** @param {string | null} id */
async function loading(id) {
  const t0 = performance.now();
  if (!/^[\w-]+$/.test(id || "")) throw new Error(`no study "${id}"`);
  const studyBase = new URL(`../studies/${id}/`, self.location.href).href;
  const m = /** @type {LoadedStudy} */ (complete(await (await fetch(studyBase + "study.json")).json(), /** @type {string} */ (id)));
  current = id; manifest = m; answer = null;
  say(py ? "Downloading packages…" : (await kept(CORE)) ? "Starting Python…" : "Downloading Python…");
  // Only the packages the study imports are unpacked, and each native module loads the first time
  // Python imports it: loadPackage would load every module of every package and of its dependencies
  // up front, about 100 MB more memory. A package missing here fails loudly as an ImportError.
  // They download while Python itself downloads and starts.
  stage = "Downloading Python and packages"; expected = Infinity; heads = 0; sized = true; got = 0; total = 0;
  const wheels = hostLoad("python", async () => {
    const [lock, vendored] = await Promise.all([fetch(PYODIDE + "pyodide-lock.json"), fetch("vendor/wheels.json")].map(async (r) => (await r).json()));
    const list = packagesOf(m.python, lock, vendored, new URL("vendor/", self.location.href).href).filter((w) => !unpacked.has(w.url));
    expected = list.length;
    if ((await kept([...(py ? [] : CORE), ...list.map((w) => w.url)])) && stage) stage = py ? "Reading the packages" : "Starting Python and reading its packages";
    return Promise.all(list.map(async (w) => ({ url: w.url, buf: await fetchWheel(w) })));
  });
  wheels.catch(() => {}); // a failed download is reported where it is awaited, after Python starts
  py = await offline(python);
  if (stage) stage = stage.startsWith("Downloading") ? "Downloading packages" : "Reading the packages";
  const bufs = await offline(wheels);
  if (bufs.length) say(m.progress?.install || "Installing Python's packages…");
  working(() => {
    const site = /** @type {string} */ (/** @type {Python} */ (py).runPython("import sysconfig; sysconfig.get_path('purelib')"));
    for (const { url, buf } of bufs) { /** @type {Python} */ (py).unpackArchive(buf, "wheel", { extractDir: site }); unpacked.add(url); }
    tiffCodecs(/** @type {Python} */ (py));
  });
  say(m.progress?.load || "Loading the study…");
  // the study's Python modules are read straight from the repo's layout as they are imported: a new module
  // in one of its folders ships with no list to update
  const bases = m.python.paths.map((b) => new URL(b, studyBase).href), known = studyModules(await listing, bases, self.location.href);
  py.globals.set("bases", py.toPy(bases));
  if (known) py.globals.set("known", py.toPy(known)); else py.runPython("known = None");
  py.globals.set("entry", m.python.entry);
  unreached(() => /** @type {Python} */ (py).runPython(`
import sys, os, gc, importlib, importlib.util
from js import XMLHttpRequest

if 'RepoModules' not in globals():
    class RepoModules:
        """Imports a top-level module the runtime lacks from the site, the way it sits in the repo."""
        def find_spec(self, name, path=None, target=None):
            if path is not None or '.' in name or (known is not None and name not in known):
                return None
            for url in [known[name]] if known is not None else [base + name + '.py' for base in bases]:
                req = XMLHttpRequest.new(); req.open('GET', url, False); req.send()
                if req.status == 200:
                    os.makedirs('/py', exist_ok=True); f = '/py/' + name + '.py'
                    open(f, 'w').write(req.responseText)
                    from_repo.add(name)
                    return importlib.util.spec_from_file_location(name, f)
            return None

    from_repo = set()
    sys.meta_path.append(RepoModules())
for name in from_repo:
    sys.modules.pop(name, None)
    os.remove('/py/' + name + '.py')
from_repo.clear()
globals().pop('S', None)
gc.collect()
import json
study = importlib.import_module(entry)
`));
  files = /** @type {number} */ (py.runPython("sum(os.path.getsize(os.path.join(d, f)) for top in ('/lib', '/py') for d, _, fs in os.walk(top) for f in fs)"));
  // modules: how many modules the importer knew the study to have, null when it asked the site for every name
  // code: the study's Python as one hash (python_files.js codeHash), what a run records it was made by
  post({ type: "ready", info: JSON.parse(/** @type {string} */ (py.runPython("study.ready() if hasattr(study, 'ready') else '{}'"))), secs: (performance.now() - t0) / 1000, modules: known && Object.keys(known).length,
    code: await codeHash(await listing, bases, self.location.href) });
}

// a download the network did not answer (a fetch or an import fails with a TypeError then, an answer that is
// an error comes as an Error): what the page cannot run until it is back (req/shell/offline/default)
// once one fails, the others still arriving say nothing over its error
/**
 * @template T
 * @param {Promise<T>} p
 * @returns {Promise<T>}
 */
const offline = (p) => p.catch((e) => { stage = null; throw !navigator.onLine ? new Error(NOT_HERE) : e instanceof TypeError ? new Error(NOT_ANSWERED) : e; });
// the study's own modules, fetched as they are imported: a request the network did not answer fails the import
// with a NetworkError, from inside Python
/**
 * @template T
 * @param {() => T} run
 * @returns {T}
 */
const unreached = (run) => {
  try { return working(run); } catch (e) {
    throw !navigator.onLine ? new Error(NOT_HERE) : /NetworkError/.test(String(/** @type {{ message?: string } | null | undefined} */ (e)?.message || e)) ? new Error(NOT_ANSWERED) : e;
  }
};

// the packages' download, counted for the status bar while Python starts
let /** @type {string | null} */ stage = "Downloading Python and packages", expected = Infinity, heads = 0, sized = true, got = 0, total = 0, shown = 0;
const mb = (/** @type {number} */ n) => (n / 1048576).toFixed(0);
/**
 * @param {number} n
 * @param {number} [size]
 */
function counted(n, size) {
  if (!stage) return;
  got += n; if (size !== undefined) { heads++; total += size || 0; sized &&= !!size; }
  const all = heads === expected && sized && got >= total;
  if (!n || (performance.now() - shown < 250 && !all)) return;
  shown = performance.now();
  say(`${stage}… ${mb(got)}${heads === expected && sized ? " of " + mb(total) : ""} MB`);
}

/** @param {PackageFile} wheel */
async function fetchWheel({ url, sha256 }) {
  const r = await fetch(url, { priority: "low" }); // Python itself downloads first: it starts while these finish
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  counted(0, Number(r.headers.get("content-length")));
  const parts = [], reader = /** @type {ReadableStream<Uint8Array<ArrayBuffer>>} */ (r.body).getReader();
  for (let c; !(c = await reader.read()).done;) { parts.push(c.value); counted(c.value.length); }
  const buf = await new Blob(parts).arrayBuffer();
  if (sha256) {
    const got = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (got !== sha256) throw new Error(`${url}: checksum mismatch`);
  }
  return buf;
}

// every message names the study it is from, so the page can drop a late answer for a study that left;
// every answer says how large Python's memory has grown, which never shrinks and is most of the tab's, and
// what Python's files take: the file system, Python's own library and the packages installed, is in memory.
// Each also says, for the status bar, how long Python has spent working (busy: {ms, since}, since set while it
// works) and what this thread downloaded that the service worker did not answer, which its timings give as 0.
let files = 0, downloaded = 0;
/** @type {{ ms: number, since: number | null }} */
const busy = { ms: 0, since: null };
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) downloaded += /** @type {PerformanceResourceTiming} */ (e).transferSize || 0; }).observe({ type: "resource", buffered: true }); } catch { /* no timings */ }
/**
 * @param {WorkerMessage} m
 * @param {Transferable[]} [transfer]
 */
const post = (m, transfer) => postMessage({ ...m, study: current, busy, net: downloaded, ...(py && { heap: py._module.HEAPU8.byteLength, files }) }, { transfer });
// Python's work holds this thread, so the page hears when it starts and when it ends
/**
 * @template T
 * @param {() => T} fn
 * @returns {T}
 */
function working(fn) {
  busy.since = Date.now(); post({ type: "busy" });
  try { return fn(); } finally { busy.ms += Date.now() - busy.since; busy.since = null; post({ type: "busy" }); }
}
/** @type {Answer | null | undefined} */
let answer;
// the study's loading, once it fails: what each request after it answers, so none runs on a study half there
/** @type {unknown} */
let unloaded = null;
/** @param {StudyRequest | Parameters<Answer>[0]} m */
async function handle(m) {
  if (m.type === "study") return loadStudy(m.id);
  if (unloaded) throw unloaded;
  answer ||= bridge(/** @type {Python} */ (py), post, /** @type {LoadedStudy} */ (manifest).progress, working);
  return answer(m);
}

// a request that failed: its text for the status line, and for the log a Python error's class and traceback, or the stack
/** @param {Error & { type?: string }} err */
function failed(err) {
  const python = err?.name === "PythonError";
  post({ type: "error", text: String(err?.message || err), offline: err?.message === NOT_HERE || err?.message === NOT_ANSWERED,
    ...(python ? { pyType: String(err.type || ""), trace: String(err.message) } : {}), stack: String(err?.stack || "") });
}
// a message waits for the one before it: the first study loads before anything is asked of it
let queue = loadStudy(first);
onmessage = (e) => {
  // a service's answer goes to the version waiting on it, which holds the queue until it comes
  if (e.data.type === "reply") return answer?.reply(e.data);
  queue = queue.catch(() => {}).then(() => handle(e.data));
  queue.catch(failed);
};
queue.catch(failed);
// what nothing caught here goes to the page's log, described whole, and no further
installErrorCapture((thrown) => post({ type: "log-error", error: describeError(thrown) }));
self.addEventListener("error", (e) => e.preventDefault());
