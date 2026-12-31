// Drives web/study/bridge.js in Pyodide under Node, with the study's Python replaced by a stand-in whose
// answers carry a few megabytes each, and checks that opening, finding and filtering over and over
// leaves Python holding nothing more and no uploaded file behind. Prints what it measured; exits 1
// on growth. Run by web-tests/test_memory_page.py.
//   node web-tests/memory_bridge_driver.mjs
// How it works: no browser. Pyodide is started under Node as the page's worker starts it (pyodide_from_bytes.mjs), the page's bridge handed it and
// a stand-in study; after 2 warm rounds and 5 more of open, run and refilter, Python's own malloc use and the objects
// its collector tracks are read through ctypes after a collection, and its /tmp listed for uploads left behind.
import { bridge } from "../web/study/bridge.js";
import { studyIn } from "../web/python_worker.js";
import { python } from "./pyodide_from_bytes.mjs";

const STAND_IN = `
N = 1000
def read(path):
    with open(path, 'rb') as f:
        return len(f.read())
VERSIONS = {'tl': lambda image, **overrides: {'finder': 'tl', 'cands': [], 'segments': bytes(2 * N * N)}}
STAGES = {'refilter': lambda image, answer, spec: {'fails': [], 'alone': {'counts': {}, 'only': {}}}}
`;

const py = await python();
studyIn(py, { modules: [["stand_in_study", STAND_IN]], entry: "stand_in_study" });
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

const its = bridge(py), FILE = new Uint8Array(1 << 20);
let opened = 0;
function round() {
  const name = `image ${++opened}.tif`;
  its.piece({ name, size: FILE.length, at: 0, piece: FILE });
  its.open({ name });
  its.call({ action: "run", args: { algorithm: "tl" } });
  its.call({ action: "refilter", args: { spec: { values: {}, off: [] } } });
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
