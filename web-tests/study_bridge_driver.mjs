// Drives web/study/bridge.js in Pyodide under Node with TestStudy's own Python, which the bridge knows
// nothing of: a PNG's own bytes, handed over in pieces and read by the study's read, and one of its versions run on it, must come back as the
// study answered them (the page reads and shows the image itself). Then a study made up here, acme: a stage run on the last
// answer, which stays in Python. The damaged areas a call carries must reach a version that takes them. Exits 1 on a wrong
// answer, 2 when it cannot run. Run by tests/test_study_runs.py.
//   node web-tests/study_bridge_driver.mjs IMAGE.png
// How it works: no browser. Pyodide is started under Node as the page's worker starts it (pyodide_from_bytes.mjs), and handed
// TestStudy's own Python as the page hands it; one start is most of the time.
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { bridge } from "../web/study/bridge.js";
import { studyIn } from "../web/python_worker.js";
import { python } from "./pyodide_from_bytes.mjs";
import { studyDir, studyManifest } from "./repo_file.mjs";

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = studyDir(repo, "teststudy"), study = studyManifest(dir);
const py = await python();
const { entry, paths } = study.python;
studyIn(py, { modules: [[entry, fs.readFileSync(path.join(dir, paths[0], entry + ".py"), "utf8")]], entry });

let its = bridge(py);
const call = (action, args, damaged) => { const { meta, bytes } = its.call({ action, args, damaged }); return { meta: JSON.parse(meta), bytes }; };
const problems = [];
const png = fs.readFileSync(process.argv[2]), HALF = Math.ceil(png.length / 2);
for (const at of [0, HALF]) its.piece({ name: "squares one.png", size: png.length, at, piece: new Uint8Array(png.subarray(at, at + HALF)) });
its.open({ name: "squares one.png" });
const left = py.FS.readdir("/tmp").filter((f) => !/^\.+$/.test(f));
if (left.length) problems.push(`the image's file is left behind: ${left}`);
const r = call("run", { algorithm: "above", threshold: 128 });
// two squares above 128: 10 x 10 and 15 x 20
if (r.meta.count !== 400 || r.bytes.length !== 80 * 60 || r.bytes.reduce((a, b) => a + b, 0) !== 400
    || JSON.stringify(r.meta.above) !== JSON.stringify({ $bytes: [0, 80 * 60], dtype: "uint8", shape: [80 * 60] }))
  problems.push(`run: ${JSON.stringify(r.meta)}`);
// req/shell/data/damaged: the damaged areas a call carries reach a version that takes them, and a call with none has
// none left over
const damaged = call("run", { algorithm: "above", threshold: 128 }, [[[9, 9], [21, 9], [21, 21], [9, 21]]]), again = call("run", { algorithm: "above", threshold: 128 });
if (damaged.meta.count !== 300 || again.meta.count !== 400) problems.push(`damaged: ${damaged.meta.count} then ${again.meta.count}, not 300 then 400`);
console.log(`held, counted ${r.meta.count}`);

// acme: its one version answers the image's size, and its stage adds to it, with an array's kinds of number (a stand-in for
// numpy's, which only their names tell apart from Python's own)
studyIn(py, { entry: "acme", modules: [["acme", `
import array

class Number:
    ndim = 0
    def __init__(self, v): self.v = v
    def item(self): return self.v

class Array:
    ndim, dtype, shape = 1, 'uint8', (3,)
    def tobytes(self): return bytes(3)

def read(path):
    return open(path, 'rb').read()

VERSIONS = {'size': lambda image: dict(size=len(image))}
STAGES = {'tally': lambda image, answer, plus=0: dict(size=answer['size'] + plus, at=Number(1.5), mask=Array())}
`]] });
its = bridge(py);
its.piece({ name: "a.bin", size: 3, at: 0, piece: new Uint8Array([1, 2, 3]) });
its.open({ name: "a.bin" });
call("run", { algorithm: "size" });
const { meta: tallied } = call("tally", { plus: 1 });
if (tallied.size !== 4) problems.push(`a stage on the last answer: ${JSON.stringify(tallied)}`);
// a numpy number is a number on the page; only an array travels as bytes
if (tallied.at !== 1.5 || tallied.mask?.$bytes?.[1] !== 3) problems.push(`numpy's numbers and arrays: ${JSON.stringify(tallied)}`);
console.log(`tallied ${tallied.size}`);
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
