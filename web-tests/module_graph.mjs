// The static import graph of each module named, as a JavaScript parser reads it (TypeScript's, which the type check runs
// too), for the test holding the build's modulepreload lists to it (test_module_preloads.py): JSON {entry: [every module
// it reaches through its import and export ... from statements, entry first]}, the paths relative to the working folder.
//   node web-tests/module_graph.mjs web/study/shell.js ...
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ts = createRequire(import.meta.url)("typescript");

/** @param {string} file @returns {string[]} */
const specifiers = (file) => ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS).statements
  .filter((s) => (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier))
  .map((s) => s.moduleSpecifier.text);

/** @param {string} entry */
function graph(entry) {
  const seen = [], queue = [path.normalize(entry)];
  while (queue.length) {
    const file = /** @type {string} */ (queue.shift());
    if (seen.includes(file)) continue;
    seen.push(file);
    if (file.endsWith(".js")) queue.push(...specifiers(file).map((s) => path.normalize(path.join(path.dirname(file), s))));
  }
  return seen;
}

console.log(JSON.stringify(Object.fromEntries(process.argv.slice(2).map((e) => [e, graph(e)]))));
