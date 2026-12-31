// For every study that runs Python, in Pyodide under Node with only the packages its study.json names (web/study/python_files.js,
// as the worker picks them): every module of the study's own Python imports. A package a study uses and does not name
// fails here as on the page. Then, through the page's own bridge (web/study/bridge.js), its default version runs on the
// file RUN names, {name, file, version}. Prints each study's seconds and the ids its answer names, `ids: [...]`.
// Exits 1 on a module that does not import or a run that fails, 2 when it cannot run (no pyodide, or Pyodide's packages cannot be downloaded).
//   node web-tests/study_imports_driver.mjs TIFFFILE_DIR STUDY RUN
// How it works: no browser. Pyodide is started under Node as the page's worker starts it (pyodide_from_bytes.mjs), and its
// packages fetched from web-tests/node_modules too (cdn_from_node_modules.mjs answers jsDelivr's addresses from disk), with only those the study's
// study.json names; a Pyodide boot and its package loads are most of the time.
import fs from "node:fs";
import path from "node:path";
import "./cdn_from_node_modules.mjs";
import { bridge } from "../web/study/bridge.js";
import { studyIn, unpacked } from "../web/python_worker.js";
import { PYODIDE, packagesOf } from "../web/study/python_files.js";
import { files, python } from "./pyodide_from_bytes.mjs";
import { studyManifest } from "./repo_file.mjs";

const [tifffile, id, runFile] = process.argv.slice(2);
const dir = path.resolve(import.meta.dirname, "..", "studies", id), m = studyManifest(dir), run = JSON.parse(fs.readFileSync(runFile, "utf8"));
const problems = [], began = performance.now();

// the study's packages and nothing they might pull in
const packages = packagesOf({ ...m.python, wheels: [] }, JSON.parse(files["pyodide-lock.json"].toString()), [], PYODIDE);
const wheels = await Promise.all(packages.map(async ({ url }) => {
  try { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.arrayBuffer(); }
  catch (e) { console.error(`cannot download ${url}: ${e.message}`); process.exit(2); }
}));
const py = await python();
unpacked(py, wheels);
// the vendored wheel the build fetches, here the pure-Python package of the machine running the test
if (m.python.wheels.some((w) => w.startsWith("tifffile"))) {
  const site = py.runPython("sysconfig.get_path('purelib')");
  py.FS.mkdirTree(site + "/tifffile");
  for (const f of fs.readdirSync(tifffile)) if (f.endsWith(".py")) py.FS.writeFile(`${site}/tifffile/${f}`, new Uint8Array(fs.readFileSync(path.join(tifffile, f))));
}
const modules = m.python.paths.flatMap((d) => fs.readdirSync(path.join(dir, d)).filter((f) => f.endsWith(".py")).map((f) => [f.slice(0, -3), fs.readFileSync(path.join(dir, d, f), "utf8")])).sort(([a], [b]) => (a < b ? -1 : 1));
const said = (e) => String(e.message).split("\n").filter((l) => /\w+Error:/.test(l)).at(-1)?.trim() ?? e.message;
try { studyIn(py, { modules, entry: m.python.entry }); } catch (e) { problems.push(`${id}: ${m.python.entry} does not import: ${said(e)}`); }
for (const [name] of modules) {
  try { py.runPython(`import importlib; importlib.import_module(${JSON.stringify(name)})`); } catch (e) { problems.push(`${id}: ${name} does not import: ${said(e)}`); }
}
console.log(`${id}: ${modules.length} modules imported in ${((performance.now() - began) / 1000).toFixed(1)} s`);
if (!problems.length) {
  const ran = performance.now(), file = new Uint8Array(fs.readFileSync(run.file)), its = bridge(py);
  try {
    its.piece({ name: run.name, size: file.length, at: 0, piece: file });
    its.open({ name: run.name });
    its.call({ action: "run", args: { algorithm: run.version } });
    console.log("ids: " + py.runPython("r = study.model(S.answer); json.dumps(study.ids(r['model'] if 'hints' in r else r))"));
    console.log(`${id}: ${run.version} ran in ${((performance.now() - ran) / 1000).toFixed(1)} s`);
  } catch (e) { problems.push(`${id}: ${run.version} does not run: ${said(e)}`); }
}
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
