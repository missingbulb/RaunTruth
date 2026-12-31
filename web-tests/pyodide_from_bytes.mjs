// The Pyodide installed beside the tests, started under Node as a study's worker starts it (web/python_worker.js), from
// its files' bytes, and a study's packages and modules added the worker's way.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { pythonFrom } from "../web/python_worker.js";
import { CORE } from "../web/study/python_files.js";

const require = createRequire(import.meta.url);
let entry;
try { entry = require.resolve("pyodide/pyodide.mjs"); } catch { console.error("no pyodide: python3 web-tests/page_libraries.py"); process.exit(2); }
export const PYODIDE_FOLDER = path.dirname(entry);
// Python's own files by name, the page's order of them
export const files = Object.fromEntries(CORE.map((u) => u.split("/").at(-1)).map((name) => [name, fs.readFileSync(path.join(PYODIDE_FOLDER, name))]));
const text = (name) => files[name].toString();
// Node imports no blob: a module of a text is one of a file, as the installed one is
const module = (said) => import(pathToFileURL(path.join(PYODIDE_FOLDER, Object.keys(files).find((name) => /\.mjs$/.test(name) && text(name) === said))).href);
// (Pyodide's loader reads its files from the disk where it finds Node: for as long as it starts, it finds a worker)
export async function python() {
  const { process } = globalThis, worker = { process: undefined, self: globalThis, WorkerGlobalScope: Object, location: new URL("https://worker.invalid/") };
  Object.assign(globalThis, worker);
  try {
    return await pythonFrom({ loader: text("pyodide.mjs"), asm: text("pyodide.asm.mjs"), wasm: files["pyodide.asm.wasm"], stdlib: files["python_stdlib.zip"], lock: text("pyodide-lock.json") }, module);
  } finally {
    for (const name of Object.keys(worker)) delete globalThis[name];
    globalThis.process = process;
  }
}
