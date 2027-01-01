// A study's Python under Pyodide, in a worker of its own in a frame of the sandbox (web/sandbox/): the page hands it
// Python itself, the study's packages and its modules as bytes, then the image's file and each call of its algorithms,
// one at a time, the messages protocol.js names python.*. It has no network and no storage, and the page ends it by
// taking the frame away, whatever Python is doing.
import { bridge } from "./study/bridge.js";
import { tiffCodecs } from "./formats/tiff_codecs.js";
/** @import { PyodideAPI } from "pyodide" */
/** @import { StudySide } from "./sandbox/inside/library.js" */

/**
 * The running Python, with the Emscripten module whose memory the page is told of
 * @typedef {PyodideAPI & { _module: { HEAPU8: Uint8Array } }} Python
 */
/** @typedef {{ loadPyodide: typeof import("pyodide").loadPyodide, default: (settings?: object) => Promise<unknown> }} PythonModule its loader, or the module it loads as its default */
/** @typedef {{ loader: string, asm: string, wasm: ArrayBuffer, stdlib: ArrayBuffer, lock: string }} PythonItself its five files, by what each is */

const moduleOf = (/** @type {string} */ text) => import(URL.createObjectURL(new Blob([text], { type: "text/javascript" })));
// Python started from its files. Its loader takes two of them only by asking the network for them, by name, so for as
// long as it starts, the network answers with those two. module: how a module comes of its text
const NOWHERE = "https://python.invalid/";
/** @param {PythonItself} files @param {(text: string) => Promise<PythonModule>} [module] @returns {Promise<Python>} */
export async function pythonFrom({ loader, asm, wasm, stdlib, lock }, module = moduleOf) {
  const worker = /** @type {{ fetch: typeof fetch, importScripts?: unknown }} */ (/** @type {unknown} */ (globalThis));
  const { fetch: network, importScripts } = worker;
  // the loader asks it for a script of nothing, to learn which kind of worker this is: refused here, before the frame's
  // policy refuses it with an error in the console
  worker.importScripts = () => { throw new TypeError("a module worker imports no script"); };
  worker.fetch = async (asked) => {
    const name = String(asked instanceof Request ? asked.url : asked).replace(NOWHERE, "");
    if (name === "pyodide.asm.wasm") return new Response(wasm, { headers: { "content-type": "application/wasm" } });
    if (name === "python_stdlib.zip") return new Response(stdlib);
    throw new Error(`Python asked for ${name}, which it was not handed`);
  };
  try {
    const [{ loadPyodide }, { default: createPyodideModule }] = await Promise.all([module(loader), module(asm)]);
    return /** @type {Python} */ (await loadPyodide({ indexURL: NOWHERE, createPyodideModule, lockFileContents: lock }));
  } finally { Object.assign(worker, { fetch: network, importScripts }); }
}

// Python with these packages added. Only the packages the study imports are unpacked, and each native module loads the first time
// Python imports it: loadPackage would load every module of every package and of its dependencies up front, about
// 100 MB more memory. A package missing here fails loudly as an ImportError.
/** @param {Python} py @param {readonly ArrayBuffer[]} wheels */
export function unpacked(py, wheels) {
  const site = /** @type {string} */ (py.runPython("import sysconfig; sysconfig.get_path('purelib')"));
  for (const wheel of wheels) py.unpackArchive(wheel, "wheel", { extractDir: site });
  tiffCodecs(py);
}

// the study's modules, [name, text] each, written where Python finds them, and its entry imported; returns what the entry says as
// ready, as JSON text
/** @param {Python} py @param {{ modules: readonly (readonly [name: string, text: string])[], entry: string }} study */
export function studyIn(py, { modules, entry }) {
  py.FS.mkdirTree("/py");
  for (const [name, text] of modules) py.FS.writeFile(`/py/${name}.py`, text);
  py.globals.set("entry", entry);
  return /** @type {string} */ (py.runPython(`
import sys, os, json, importlib
sys.path.append('/py')
study = importlib.import_module(entry)
study.ready() if hasattr(study, 'ready') else '{}'
`));
}

// how a request failed: a Python error's class and traceback, or the stack; of a long one the end, where the error is
/** @param {unknown} thrown */
function failure(thrown) {
  const e = /** @type {(Error & { type?: string }) | null | undefined} */ (thrown);
  return { text: String(e?.message || thrown).slice(-20000), type: e?.name === "PythonError" ? String(e.type || e.name).slice(0, 200) : "", stack: String(e?.stack || "").slice(0, 20000) };
}

/** @param {Pick<StudySide, "answers">} shell */
export function mount(shell) {
  let /** @type {Python | undefined} */ py, /** @type {ReturnType<typeof bridge> | undefined} */ algorithms, files = 0;
  /**
   * Each answer says how large Python's memory has grown, which never shrinks and is most of the tab's, and what
   * Python's files take there: its own library and the packages installed
   * @template P
   * @param {string} kind
   * @param {(p: P) => object | void | Promise<object | void>} does
   */
  const answers = (kind, does) => shell.answers(`python.${kind}`, async (/** @type {P} */ p) => {
    /** @type {object | void} */
    let came;
    try { came = await does(p); } catch (e) { came = { failed: failure(e) }; }
    return { ...came, heap: py ? py._module.HEAPU8.byteLength : 0, files };
  });
  const running = () => /** @type {Python} */ (py), study = () => /** @type {ReturnType<typeof bridge>} */ (algorithms);
  answers("start", async (/** @type {PythonItself} */ p) => { py = await pythonFrom(p); });
  answers("packages", (/** @type {{ wheels: ArrayBuffer[] }} */ { wheels }) => unpacked(running(), wheels));
  answers("study", (/** @type {Parameters<typeof studyIn>[1]} */ p) => {
    const info = studyIn(running(), p);
    files = /** @type {number} */ (running().runPython("sum(os.path.getsize(os.path.join(d, f)) for top in ('/lib', '/py') for d, _, fs in os.walk(top) for f in fs)"));
    algorithms = bridge(running());
    return { info };
  });
  answers("piece", (/** @type {Parameters<ReturnType<typeof bridge>["piece"]>[0]} */ p) => study().piece(p));
  answers("open", (/** @type {{ name: string }} */ p) => study().open(p));
  answers("call", (/** @type {import("./study/bridge.js").CallRequest} */ p) => study().call(p));
  answers("close", () => study().close());
}
