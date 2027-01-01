// A sandboxed frame's modules linked from their texts (web/sandbox/inside/link.js): each handed over by its path,
// each import rewritten to the address the frame gave the module it names. Every study's own page modules are linked
// too, their texts read from the repo. Run under Node, no DOM: node web-tests/test_module_links.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { linker } from "../web/sandbox/inside/link.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// an address made for a module: its text as a data: URL, which Node imports as a frame does a blob: one
const address = (text) => "data:text/javascript," + encodeURIComponent(text);

// every way a module names another, statically: each reaches the module meant, a shared one loaded once
const files = {
  "studies/acme/web/acme.js": `import def, { one, two as deux } from "./parts/numbers.js";
import * as all from '../../../web/base/shared.js';
import "./effect.js";
export { one } from "./parts/numbers.js";
export * from "../../../web/base/shared.js";
/** @import { Nothing } from "./types_only.js" */
// import { gone } from "./gone.js";
export const said = [def, one, deux, all.count.n, globalThis.effects].join();`,
  "studies/acme/web/parts/numbers.js": `import {
  count,
} from "../../../../web/base/shared.js";
count.n++;
export const one = 1, two = 2; export default 0;`,
  "studies/acme/web/effect.js": `globalThis.effects = "ran";`,
  "web/base/shared.js": `export const count = { n: 0 };`,
};
const at = linker(files, address)("studies/acme/web/acme.js"), acme = await import(at);
assert.equal(acme.said, "0,1,2,1,ran");
assert.equal(acme.one, 1);
assert.equal(acme.count.n, 1, "the module two others import is one module");

// a module not handed over, a name that is no path, and a circle each fail with the module's name
assert.throws(() => linker({ "a.js": `import "./b.js";` }, address)("a.js"), /b\.js.*a\.js/);
assert.throws(() => linker({ "a.js": `import three from "three";` }, address)("a.js"), /three.*a\.js/);
assert.throws(() => linker({ "a.js": `import "https://acme.example/x.js";` }, address)("a.js"), /acme\.example.*a\.js/);
assert.throws(() => linker({ "a.js": `import "./b.js";`, "b.js": `import "./a.js";` }, address)("a.js"), /circle.*a\.js/);
assert.throws(() => linker({}, address)("a.js"), /a\.js/);

// every study's page modules, their real texts: each graph links whole, no relative name left in any
const texts = {};
for (const root of ["web", "studies"]) for (const f of fs.readdirSync(path.join(REPO, root), { recursive: true, encoding: "utf8" }))
  if (f.endsWith(".js") && !f.includes("node_modules") && !f.includes("vendor")) texts[path.posix.join(root, f)] = fs.readFileSync(path.join(REPO, root, f), "utf8");
const studies = fs.readdirSync(path.join(REPO, "studies")).filter((s) => texts[`studies/${s}/web/${s}.js`] ?? texts[`studies/${s}/web/logic.js`]);
const pages = studies.flatMap((s) => Object.keys(texts).filter((f) => f.startsWith(`studies/${s}/web/`)));
let count = 0;
for (const page of pages) {
  const seen = [];
  linker(texts, (text) => { seen.push(text); return `blob:${seen.length}`; })(page);
  for (const text of seen) assert.ok(!/^(?:[^*/\n]*\bfrom|\s*import)\s*["']\.{1,2}\//m.test(text), `${page}: a relative name is left in ${text.slice(0, 80)}`);
  count += seen.length;
}
assert.ok(studies.length >= 4 && pages.length >= 40 && count > pages.length, `${studies.length} studies, ${pages.length} modules, ${count} linked`);
console.log("ok");
