// Drives web/study/bridge.js in Pyodide under Node, with the study's Python replaced by a stand-in whose
// answers carry a few megabytes each, and checks that opening, finding and filtering over and over
// leaves Python holding nothing more and no uploaded file behind. Prints what it measured; exits 1
// on growth. Run by web-tests/test_memory_page.py.
//   node web-tests/memory_bridge_driver.mjs
// How it works: no browser. Pyodide is booted under Node from web-tests/node_modules, the page's bridge handed it and
// a stand-in study; after 2 warm rounds and 5 more of open, run and refilter, Python's own malloc use and the objects
// its collector tracks are read through ctypes after a collection, and its /tmp listed for uploads left behind.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// pyodide at the version the page loads, installed beside the tests
let entry;
try { entry = require.resolve("pyodide/pyodide.mjs", { paths: [here] }); } catch { console.error("no pyodide: npm i --prefix web-tests pyodide@314.0.7"); process.exit(2); }
const { loadPyodide } = await import(pathToFileURL(entry).href);
const { bridge } = await import(pathToFileURL(path.join(here, "..", "web", "study", "bridge.js")).href);

const STAND_IN = `
import json
N = 1000
def read(path):
    with open(path, 'rb') as f:
        return len(f.read())
VERSIONS = {'tl': lambda image, **overrides: {'finder': 'tl', 'cands': [], 'segments': bytes(2 * N * N)}}
STAGES = {'refilter': lambda image, answer, spec: {'fails': [], 'alone': {'counts': {}, 'only': {}}}}
`;

const py = await loadPyodide();
py.FS.mkdirTree("/py");
py.FS.writeFile("/py/stand_in_study.py", STAND_IN);
py.runPython("import sys; sys.path.insert(0, '/py'); import stand_in_study as study, json");
// what Python holds after a collection: bytes in use by malloc, and live objects the collector tracks
py.runPython(`
import ctypes, gc
class MallInfo(ctypes.Structure):
    _fields_ = [(n, ctypes.c_size_t) for n in 'arena ordblks smblks hblks hblkhd usmblks fsmblks uordblks fordblks keepcost'.split()]
libc = ctypes.CDLL(None); libc.mallinfo.restype = MallInfo
def memory_use():
    gc.collect()
    return json.dumps({'used': libc.mallinfo().uordblks, 'objects': len(gc.get_objects())})
`);
const memory = () => JSON.parse(py.runPython("memory_use()"));

let out = [];
const answer = bridge(py, (m) => out.push(m));
const ask = (m) => { out = []; answer(m); return out.find((o) => o.type !== "progress"); };
let opened = 0;
function round() {
  ask({ type: "open", name: `image ${++opened}.tif`, bytes: new ArrayBuffer(1 << 20) });
  ask({ type: "call", action: "run", args: { algorithm: "tl" } });
  ask({ type: "call", action: "refilter", args: { spec: { values: {}, off: [] } }, echo: opened });
  return memory();
}

const WARM = 2, ROUNDS = 5, MB = 1024 * 1024;
for (let k = 0; k < WARM; k++) round();
const base = memory();
let m;
for (let k = 0; k < ROUNDS; k++) m = round();
const files = py.FS.readdir("/tmp").filter((f) => f !== "." && f !== "..");
console.log(`python ${(base.used / MB).toFixed(2)} -> ${(m.used / MB).toFixed(2)} MB, objects ${base.objects} -> ${m.objects}, files left in /tmp: ${files.length}`);
const problems = [];
// each round hands out 6 MB: keeping even one round's answers would show as megabytes
if (m.used - base.used > 64 * 1024) problems.push(`Python holds ${((m.used - base.used) / MB).toFixed(2)} MB more after ${ROUNDS} rounds`);
if (m.objects - base.objects > 50) problems.push(`Python holds ${m.objects - base.objects} more objects after ${ROUNDS} rounds`);
if (files.length) problems.push(`uploaded files left behind: ${files.join(", ")}`);
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
