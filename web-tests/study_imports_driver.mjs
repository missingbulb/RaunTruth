// For every study that runs Python, in Pyodide under Node with only the packages its study.json names (web/study/python_files.js,
// as the worker picks them): every module of the study's own Python imports. A package a study uses and does not name
// fails here as on the page. Then, through the page's own bridge (web/study/bridge.js), its default version runs on the
// file RUN names, {name, file, version, heard}: heard, the answers its services give, in the order it asks
// for them, each [service, value, bytes in base64]. Prints each study's seconds and the ids its answer names, `ids: [...]`.
// Exits 1 on a module that does not import or a run that fails, 2 when it cannot run (no pyodide, or Pyodide's packages cannot be downloaded).
//   node web-tests/study_imports_driver.mjs TIFFFILE_DIR STUDY RUN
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
const { bridge } = await import(pathToFileURL(path.join(repo, "web", "study", "bridge.js")).href);
const [tifffile, id, runFile] = process.argv.slice(2);
const dir = path.join(repo, "studies", id), m = studyManifest(dir), run = JSON.parse(fs.readFileSync(runFile, "utf8"));

const problems = [];
{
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
  if (!problems.length) {
    py.runPython(`import json; study = importlib.import_module(${JSON.stringify(m.python.entry)})`);
    const ran = performance.now(), file = fs.readFileSync(run.file), heard = [...run.heard];
    const answer = bridge(py, (said) => {
      if (said.type !== "ask") return;
      const [service, value, bytes] = heard.shift() ?? [];
      queueMicrotask(() => answer.reply(service === said.service ? { value, bytes: bytes ? new Uint8Array(Buffer.from(bytes, "base64")) : null }
        : { error: `asked for ${said.service}, where the lab's run asked for ${service ?? "nothing more"}` }));
    }, {});
    try {
      await answer({ type: "open", name: run.name, bytes: file.buffer.slice(file.byteOffset, file.byteOffset + file.length) });
      await answer({ type: "call", action: "run", args: { algorithm: run.version } });
      console.log("ids: " + py.runPython("r = study.model(S.answer); json.dumps(study.ids(r['model'] if 'hints' in r else r))"));
      console.log(`${id}: ${run.version} ran in ${((performance.now() - ran) / 1000).toFixed(1)} s`);
    } catch (e) { problems.push(`${id}: ${run.version} does not run: ${e.message}`); }
  }
}
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
