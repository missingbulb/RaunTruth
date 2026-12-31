// A study's Python, seen from the page (req/shell/study/sandbox/algorithm): fetched here, Python
// itself, the packages the study's study.json names and the study's own modules, handed to its worker in the sandbox
// (python_worker.js), and asked one thing at a time. A Python that does not come in or never stops sending is said to
// have stopped; ending it takes its frame away, whatever it is doing.
import { hostLoad } from "../formats/package_host.js";
import { studyFiles, studyRealm } from "../sandbox/realm.js";
import { CORE, NOT_HERE, NOT_ANSWERED, packagesOf, studyPythonFiles } from "./python_files.js";
/** @import { PackageFile, PythonNeeds } from "./python_files.js" */
/** @import { Json } from "./json.js" */

/**
 * The parts of a study's completed study.json its Python is started from
 * @typedef {{ readonly id: string, readonly python: PythonNeeds & { readonly entry: string, readonly paths: readonly string[] },
 *   readonly progress?: { readonly [action: string]: string } }} PythonStudy
 */
/** @typedef {ReturnType<typeof studyPython>} StudyPython */
/** @typedef {{ text: string, type: string, stack: string }} Failure how the worker says a request failed (protocol.js) */
/**
 * What the page is told, each with how large Python's memory is, what its files take in it and how long it has worked
 * (busy: {ms, since}, since set while it works): what it is doing now; Python and the study ready (code: the study's Python as one hash,
 * python_files.js codeHash); the image's file held; an answer; a request that failed, its text for the status line
 * (short: a shorter one), whether the network's going is why, and for the log a Python error's class and traceback, or the stack; Python stopped,
 * asked nothing more
 * @typedef {{ type: "progress", text: string } | { type: "busy" } | { type: "held" } | { type: "stopped" }
 *   | { type: "ready", info: Json, code: string | null }
 *   | { type: "result", action: string, meta: Json, bytes: Uint8Array | null, echo: unknown }
 *   | { type: "error", text: string, short?: string, offline?: boolean, pyType?: string, trace?: string, stack?: string }} PythonSaid
 */

// an image's file is handed over in pieces of this size, so that only one is ever held beside the file itself
const PIECE = 2 ** 24;
const WORKER = "../python_worker.js";

/** @param {string} url @param {RequestInit} init */
async function got(url, init) {
  const r = await fetch(url, init);
  // the server not answering for the file is no answer, as none at all is
  if (r.status >= 500) throw new TypeError(`${url}: HTTP ${r.status}`);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}
// whether these files are on this device already, so their reading is not told as a download
const kept = async (/** @type {string[]} */ urls) => {
  try { return (await Promise.all(urls.map((u) => caches.match(u)))).every(Boolean); } catch { return false; }
};
// a file the network did not answer for (a fetch fails with a TypeError then, an answer that is an error comes as an
// Error): what the page cannot run until it is back (req/shell/offline/default)
/** @template T @param {Promise<T>} p @returns {Promise<T>} */
const reached = (p) => p.catch((e) => { throw !navigator.onLine ? new Error(NOT_HERE) : e instanceof TypeError ? new Error(NOT_ANSWERED) : e; });
/** @template T @param {Promise<T>} p @returns {Promise<T>} its failure told where it is awaited, later */
const later = (p) => { p.catch(() => {}); return p; };

/**
 * A study's Python, coming in at once.
 * @param {PythonStudy} study
 * @param {(m: PythonSaid & { heap: number | null, files: number, busy: { ms: number, since: number | null } }) => void} heard
 */
export function studyPython({ id, python, progress = {} }, heard) {
  let over = false, /** @type {number | null} */ heap = null, files = 0;
  /** @type {{ ms: number, since: number | null }} */
  const busy = { ms: 0, since: null };
  /** @type {ReturnType<typeof studyRealm> | null} */
  let realm = null;
  const say = (/** @type {PythonSaid} */ m) => { if (!over) heard({ ...m, heap, files, busy: { ...busy } }); };
  const tell = (/** @type {string | undefined} */ text) => { if (text) say({ type: "progress", text }); };

  // Python asked one thing, and what it answered; working: it is Python's own work, whose time counts
  /** @param {string} kind @param {object} [p] @param {Transferable[]} [moved] @param {boolean} [working] @returns {Promise<Record<string, unknown>>} */
  async function ask(kind, p = {}, moved, working = true) {
    if (working) { busy.since = Date.now(); say({ type: "busy" }); }
    /** @type {{ heap: number, files: number, failed?: Failure } & Record<string, unknown>} */
    let answer;
    try { answer = /** @type {typeof answer} */ (await /** @type {NonNullable<typeof realm>} */ (realm).ask("python", `python.${kind}`, p, moved)); } finally {
      if (busy.since !== null) { busy.ms += Date.now() - busy.since; busy.since = null; }
    }
    ({ heap, files } = answer);
    if (working) say({ type: "busy" });
    if (answer.failed) throw Object.assign(new Error(answer.failed.text), { inPython: answer.failed });
    return answer;
  }

  // its frame, begun; resolves once it is in
  const begun = async () => {
    const texts = await studyFiles(new URL(WORKER, import.meta.url).href);
    if (over) return;
    await new Promise((/** @type {(v: void) => void} */ ok) => {
      realm = studyRealm({ files: texts, manifest: { id }, places: { python: document.body }, said: (what) => console.warn(`${id}'s Python: ${what}`),
        changed: (state) => { if (state === "ready") ok(); else if (state === "stopped") { say({ type: "stopped" }); over = true; } } });
    });
  };

  // what it is still fetching as it ends is let go
  const gone = new AbortController(), get = (/** @type {string} */ url, /** @type {RequestInit} */ init = {}) => got(url, { ...init, signal: gone.signal });
  const download = counting(tell, get);
  // Python's own files and the study's packages, the packages behind the rest: Python starts while they arrive
  const lock = later(hostLoad("python", async () => (await get(CORE[4])).text()));
  const own = async () => {
    const [loader, asm, wasm, stdlib] = await Promise.all(CORE.slice(0, 4).map((u) => get(u)));
    return { loader: await loader.text(), asm: await asm.text(), wasm: await wasm.arrayBuffer(), stdlib: await stdlib.arrayBuffer(), lock: await lock };
  };
  const packages = async () => {
    const vendored = await (await get("vendor/wheels.json")).json();
    const list = packagesOf(python, JSON.parse(await lock), vendored, new URL("vendor/", document.baseURI).href);
    download.expects(list.length, await kept([...CORE, ...list.map((w) => w.url)]));
    return Promise.all(list.map(download.wheel));
  };
  // the study's modules, as the release's list of its files names them
  const modules = async () => {
    const app = new URL("offline.json", document.baseURI).href, base = new URL(`../studies/${id}/`, document.baseURI);
    return studyPythonFiles(await (await get(app)).json(), python.paths.map((p) => new URL(p, base).href), app, async (url) => (await get(url)).text());
  };

  async function load() {
    tell((await kept(CORE)) ? "Starting Python…" : "Downloading Python…");
    const frame = later(begun()), wheels = later(hostLoad("python", packages)), its = later(modules());
    try {
      const itself = await reached(hostLoad("python", own));
      await reached(frame);
      await ask("start", itself, [itself.wasm, itself.stdlib], false);
      download.started();
      const bufs = await reached(wheels);
      if (bufs.length) tell(progress.install || "Installing Python's packages…");
      await ask("packages", { wheels: bufs }, bufs);
      tell(progress.load || "Loading the study…");
      const { modules: texts, code } = await reached(its);
      const { info } = await ask("study", { modules: texts, entry: python.entry });
      say({ type: "ready", info: JSON.parse(/** @type {string} */ (info)), code });
    } finally { download.over(); }
  }

  // a request that failed: its text for the status line, and for the log a Python error's class and traceback, or the stack
  const failed = (/** @type {Error & { inPython?: Failure }} */ e) => {
    const { type } = e.inPython ?? {};
    say({ type: "error", text: e.message, offline: e.message === NOT_HERE || e.message === NOT_ANSWERED,
      ...(type && { pyType: type, trace: e.message }), stack: e.inPython?.stack ?? String(e.stack || "") });
  };
  // Each thing asked waits for the one before it. The study's loading, once it fails, is what each request after it is
  // answered with, so none runs on a study half there
  const loaded = load();
  let queue = loaded.catch(failed);
  const then = (/** @type {() => Promise<void>} */ asked) => { queue = queue.then(() => loaded).then(() => (over ? undefined : asked())).catch(failed); };

  return {
    /** @param {string} name @param {ArrayBuffer} bytes */
    open: (name, bytes) => then(async () => {
      tell(progress.open || "Reading the image…");
      const size = bytes.byteLength;
      for (let at = 0; at === 0 || at < size; at += PIECE) {
        const piece = new Uint8Array(bytes.slice(at, at + PIECE));
        await ask("piece", { name, size, at, piece }, [piece.buffer], false);
      }
      await ask("open", { name });
      say({ type: "held" });
    }),
    /** @param {string} action @param {object} [args] @param {unknown} [echo] @param {[x: number, y: number][][]} [damaged] */
    call: (action, args, echo, damaged) => then(async () => {
      tell(progress[action]);
      const { meta, bytes } = await ask("call", { action, args, damaged });
      say({ type: "result", action, meta: JSON.parse(/** @type {string} */ (meta)), bytes: /** @type {Uint8Array | null} */ (bytes), echo });
    }),
    close: () => then(async () => { await ask("close"); }),
    // Python gone with all it holds, whatever it is doing, and nothing more said of it
    end() { over = true; gone.abort(); realm?.leave(); realm = null; },
  };
}

// The packages' download, counted for the status line while Python starts
/** @param {(text: string) => void} tell @param {(url: string, init?: RequestInit) => Promise<Response>} get */
function counting(tell, get) {
  let /** @type {string | null} */ stage = "Downloading Python and packages", expected = Infinity, heads = 0, sized = true, had = 0, total = 0, shown = 0;
  const mb = (/** @type {number} */ n) => (n / 1048576).toFixed(0);
  /** @param {number} n @param {number} [size] */
  function counted(n, size) {
    if (!stage) return;
    had += n; if (size !== undefined) { heads++; total += size || 0; sized &&= !!size; }
    const all = heads === expected && sized && had >= total;
    if (!n || (performance.now() - shown < 250 && !all)) return;
    shown = performance.now();
    tell(`${stage}… ${mb(had)}${heads === expected && sized ? " of " + mb(total) : ""} MB`);
  }
  return {
    // how many there are, and whether each, and Python itself, is on this device already
    /** @param {number} n @param {boolean} here */
    expects(n, here) { expected = n; if (here && stage) stage = stage.startsWith("Downloading Python") ? "Starting Python and reading its packages" : "Reading the packages"; },
    // Python itself is in: what is left is the packages
    started() { if (stage) stage = stage.startsWith("Downloading") ? "Downloading packages" : "Reading the packages"; },
    over() { stage = null; },
    /** @param {PackageFile} wheel @returns {Promise<ArrayBuffer>} */
    async wheel({ url, sha256 }) {
      const r = await get(url, { priority: "low" });
      counted(0, Number(r.headers.get("content-length")));
      const parts = [], reader = /** @type {ReadableStream<Uint8Array<ArrayBuffer>>} */ (r.body).getReader();
      for (let c; !(c = await reader.read()).done;) { parts.push(c.value); counted(c.value.length); }
      const buf = await new Blob(parts).arrayBuffer();
      if (sha256) {
        const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
        if (sum !== sha256) throw new Error(`${url}: checksum mismatch`);
      }
      return buf;
    },
  };
}
