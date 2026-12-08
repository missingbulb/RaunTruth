// Drives web/study/bridge.js in Pyodide under Node with the microglia study's own Python and only the packages its
// study.json names (web/study/python_files.js, as the worker picks them): Python opens a cellSens image the way the page
// keeps one (the .vsi and its .ets as one stored zip), and Run algorithm's `run` finds its cells with each algorithm
// the study lists. Prints each one's count and seconds.
// Exits 1 on a wrong answer, 2 when it cannot run (no pyodide, or Pyodide's packages cannot be downloaded).
//   node studies/microglia/algorithm-tests/finder_bridge_driver.mjs PAIR.vsi DRAWN_CELLS
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import "../../../web-tests/cdn_from_node_modules.mjs";
import { studyManifest } from "../../../web-tests/repo_file.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "..", "..", "..");
const require = createRequire(path.join(repo, "web-tests", "driver.mjs"));
let entry;
try { entry = require.resolve("pyodide/pyodide.mjs"); } catch { console.error("no pyodide: npm i --prefix web-tests pyodide@314.0.7"); process.exit(2); }
const { loadPyodide } = await import(pathToFileURL(entry).href);
const { bridge } = await import(pathToFileURL(path.join(repo, "web", "study", "bridge.js")).href);
const { PYODIDE, packagesOf } = await import(pathToFileURL(path.join(repo, "web", "study", "python_files.js")).href);
const [pair, drawn] = process.argv.slice(2);
const studyDir = path.join(repo, "studies", "microglia"), study = studyManifest(studyDir);

const py = await loadPyodide();
const lock = JSON.parse(fs.readFileSync(path.join(path.dirname(entry), "pyodide-lock.json"), "utf8"));
const site = py.runPython("import sysconfig; sysconfig.get_path('purelib')");
// the study's packages and nothing they might pull in: a module missing from the list fails here as on the page
for (const w of packagesOf(study.python, lock, [], PYODIDE)) {
  let buf;
  try { const r = await fetch(w.url); if (!r.ok) throw new Error(`HTTP ${r.status}`); buf = new Uint8Array(await r.arrayBuffer()); }
  catch (e) { console.error(`cannot download ${w.url}: ${e.message}`); process.exit(2); }
  py.unpackArchive(buf, "wheel", { extractDir: site });
}
py.FS.mkdirTree("/py");
for (const d of study.python.paths) for (const f of fs.readdirSync(path.join(studyDir, d))) if (f.endsWith(".py")) py.FS.writeFile("/py/" + f, new Uint8Array(fs.readFileSync(path.join(studyDir, d, f))));
py.runPython(`import sys, json, importlib; sys.path.insert(0, '/py'); study = importlib.import_module('${study.python.entry}')`);

const problems = [];
const keys = JSON.parse(fs.readFileSync(path.join(studyDir, study.algorithms.list), "utf8")).map((a) => a.key);
let out = [];
const answer = bridge(py, (m) => out.push(m), study.progress);
const ask = async (m) => { out = []; await answer(m); return out; };
const bytes = fs.readFileSync(pair);
if (!(await ask({ type: "open", name: path.basename(pair), bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) })).some((m) => m.type === "held")) problems.push("the image is not held");
for (const a of keys) {
  const t = Date.now();
  const r = (await ask({ type: "call", action: "run", args: { algorithm: a } })).find((m) => m.type === "result");
  const m = r?.meta;
  console.log(`${a}: ${m?.cells?.length} cells, ${(Date.now() - t) / 1000} s`);
  if (!m || m.format !== "microglia-model/1" || m.cells.length !== Number(drawn) || m.cells.some((c) => !(c.x >= 0 && c.y >= 0) || c.checked !== false))
    problems.push(`run ${a}: ${JSON.stringify(m && { format: m.format, cells: m.cells?.length })}`);
}
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
