// For every study that runs Python, in Pyodide under Node with only the packages its study.json names (web/study/python_files.js,
// as the worker picks them): every module of the study's own Python imports. A package a study uses and does not name
// fails here as on the page. Runs no algorithm. Prints each study's seconds.
// Exits 1 on a module that does not import, 2 when it cannot run (no pyodide, or Pyodide's packages cannot be downloaded).
//   node web-tests/study_imports_driver.mjs TIFFFILE_DIR [STUDY ...]
// How it works: no browser. Pyodide is booted under Node from web-tests/node_modules, and its packages fetched
// from there too (cdn_from_node_modules.mjs answers jsDelivr's addresses from disk), with only those the study's
// study.json names; a Pyodide boot and its package loads are most of the time.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import "./cdn_from_node_modules.mjs";
import { studyManifest } from "./repo_file.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "..");
const require = createRequire(path.join(here, "driver.mjs"));
let entry;
try { entry = require.resolve("pyodide/pyodide.mjs"); } catch { console.error("no pyodide: npm i --prefix web-tests pyodide@314.0.7"); process.exit(2); }
const { loadPyodide } = await import(pathToFileURL(entry).href);
const { PYODIDE, packagesOf } = await import(pathToFileURL(path.join(repo, "web", "study", "python_files.js")).href);
const lock = JSON.parse(fs.readFileSync(path.join(path.dirname(entry), "pyodide-lock.json"), "utf8"));
const [tifffile, ...only] = process.argv.slice(2);

const studies = fs.readdirSync(path.join(repo, "studies")).sort()
  .filter((id) => fs.existsSync(path.join(repo, "studies", id, "study.json")) && (!only.length || only.includes(id)))
  .map((id) => ({ id, dir: path.join(repo, "studies", id), m: studyManifest(path.join(repo, "studies", id)) }))
  .filter(({ m }) => m.python?.entry);
if (studies.length < (only.length || 4)) { console.error(`studies that run Python: ${studies.map((s) => s.id)}`); process.exit(1); }

const problems = [];
for (const { id, dir, m } of studies) {
  const began = performance.now();
  const py = await loadPyodide();
  const site = py.runPython("import sysconfig; sysconfig.get_path('purelib')");
  // the study's packages and nothing they might pull in
  for (const w of packagesOf({ ...m.python, wheels: [] }, lock, [], PYODIDE)) {
    let buf;
    try { const r = await fetch(w.url); if (!r.ok) throw new Error(`HTTP ${r.status}`); buf = new Uint8Array(await r.arrayBuffer()); }
    catch (e) { console.error(`cannot download ${w.url}: ${e.message}`); process.exit(2); }
    py.unpackArchive(buf, "wheel", { extractDir: site });
  }
  // the vendored wheel the build fetches, here the pure-Python package of the machine running the test
  if (m.python.wheels.some((w) => w.startsWith("tifffile"))) {
    py.FS.mkdirTree(site + "/tifffile");
    for (const f of fs.readdirSync(tifffile)) if (f.endsWith(".py")) py.FS.writeFile(`${site}/tifffile/${f}`, new Uint8Array(fs.readFileSync(path.join(tifffile, f))));
  }
  py.FS.mkdirTree("/py");
  const modules = [];
  for (const d of m.python.paths) for (const f of fs.readdirSync(path.join(dir, d))) if (f.endsWith(".py")) {
    py.FS.writeFile("/py/" + f, new Uint8Array(fs.readFileSync(path.join(dir, d, f))));
    modules.push(f.slice(0, -3));
  }
  py.runPython("import sys; sys.path.insert(0, '/py')");
  for (const name of [m.python.entry, ...modules.filter((n) => n !== m.python.entry).sort()]) {
    try { py.runPython(`import importlib; importlib.import_module(${JSON.stringify(name)})`); }
    catch (e) { problems.push(`${id}: ${name} does not import: ${String(e.message).split("\n").filter((l) => /\w+Error:/.test(l)).at(-1)?.trim()}`); }
  }
  console.log(`${id}: ${modules.length} modules imported in ${((performance.now() - began) / 1000).toFixed(1)} s`);
}
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
