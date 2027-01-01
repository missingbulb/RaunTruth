// A sandboxed frame's modules linked from their texts (web/sandbox/inside/link.js): each handed over by its path, each
// import rewritten to the address the frame gave the module it names, or all joined as a script for each entry. Every
// study's own page modules are linked too, their texts read from the repo. Run under Node, no DOM:
// node web-tests/test_module_links.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bringIn, joined, linker } from "../web/sandbox/inside/link.js";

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

// the same joined as one script for each entry: what each module says is the same, a shared one runs once, and the
// second entry's modules run only once it is asked for, over those the first brought in
{
  const files = {
    "web/entry.js": `import { count } from "./base/shared.js";
export function start(port, start, study) { globalThis.order = ["started"]; count.n++; return study().then((m) => { port.said = { m, count }; }); }`,
    "studies/acme/web/acme.js": `import { one, two as deux, hands } from "./parts/numbers.js";
import * as all from '../../../web/base/shared.js';
import "./effect.js";
export { one, three as trois } from "./parts/numbers.js";
globalThis.order.push("study");
const list = (n = 2) => [n]; // an end of line said twice: import { gone } from "./gone.js";
export const said = [one, deux, all.count.n, all.twice(4), Object.keys(all).join("+"), globalThis.effects, typeof list, this].join(), last = 9;
export class Kept { static n = said.length; }
export async function* later() { yield one; }
const inner = 5;
export { inner, list as lists }; // to the end`,
    "studies/acme/web/parts/numbers.js": `import {
  count,
} from "../../../../web/base/shared.js";
count.n++;
await null;
export const one = await 1, two = (() => { const three = 0; return three + 2; })(), three = 3;
export const { hands } = { hands: 2 };`,
    "studies/acme/web/effect.js": `globalThis.effects = "ran";`,
    "web/base/shared.js": `export const count = { n: 0 };
export const twice = (n, by = 2) => {
  const got = n * by;
  return got;
};
// the last line`,
  };
  const study = "studies/acme/web/acme.js", made = [], port = {};
  await bringIn(port, { files, entry: "web/entry.js", study, start: null }, (text) => { made.push(text); return address(text); });
  const { m, count } = port.said;
  assert.equal(made.length, 2, "one script for the entry and one for the study");
  assert.equal(m.said, "1,2,2,8,count+twice,ran,function,");
  assert.deepEqual(Object.keys(m).sort(), ["Kept", "inner", "last", "later", "lists", "one", "said", "trois"]);
  assert.ok(m.trois === 3 && m.last === 9 && m.Kept.n === m.said.length && m.lists()[0] === 2 && (await m.later().next()).value === 1);
  assert.equal(count.n, 2, "the module two scripts import is one module");
  assert.deepEqual(globalThis.order, ["started", "study"]);
  assert.throws(() => { "use strict"; m.said = 1; }, TypeError);
}
// what one script could not say as the module does is left to a script for each
for (const [what, text] of Object.entries({ "a value that changes": "export let n = 0; export const up = () => { n++; };", "a default": "export default 1;", "all of another": `export * from "./b.js";`, "its own address": "export const at = import.meta.url;",
  "a name taken by default": `import n from "./b.js"; export { n };` })) {
  const files = { "a.js": text, "b.js": "export const x = 1;\nexport { x as default };", "e.js": "export const start = async (port, start, study) => { port.said = await study(); };" };
  assert.equal(joined(files, ["e.js", "a.js"]), null, what);
  const port = {}, made = [];
  await bringIn(port, { files, entry: "e.js", study: "a.js", start: null }, (text) => { made.push(text); return address(text); });
  assert.ok(port.said && made.length > 1, `${what}: brought in all the same`);
}
{
  const live = {};
  await bringIn(live, { files: { "a.js": "export let n = 0; export const up = () => { n++; };", "e.js": "export const start = async (port, start, study) => { port.said = await study(); };" }, entry: "e.js", study: "a.js", start: null }, address);
  live.said.up();
  assert.equal(live.said.n, 1, "a value that changes is seen to change");
}
// constants after a long run of comments are read at once
for (const run of ["/**/", "// ", "/**/ // \n"]) {
  const from = performance.now(), said = joined({ "a.js": `export const a = 1,${run.repeat(4000)}\n;\nlet b;` }, ["a.js"]);
  assert.ok(said && performance.now() - from < 1000, `${JSON.stringify(run)}: in time with its length`);
}
// a study whose module is missing is told of as one linked is
{
  const said = [];
  await bringIn({ postMessage: (m) => said.push(m) }, { files: { "a.js": `import "./b.js";`, "e.js": "export const start = async (port, start, study) => { await study(); };" }, entry: "e.js", study: "a.js", start: null }, address);
  assert.match(said[0].p.message, /b\.js.*a\.js/);
}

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
// a study's scripts in the sandbox, and the shell's there: each graph is joined, every module of it saying what it does alone
let said = 0;
const kept = fs.mkdtempSync(path.join(os.tmpdir(), "links-"));
process.on("exit", () => fs.rmSync(kept, { recursive: true }));
let written = 0;
const inFile = (text) => { const f = path.join(kept, `${written++}.mjs`); fs.writeFileSync(f, text); return pathToFileURL(f).href; };
for (const [entry, ...rest] of studies.flatMap((s) => pages.filter((p) => p.startsWith(`studies/${s}/`)).map((p) => ["web/sandbox/inside/library.js", p])).concat([["web/sandbox/inside/library.js"], ["web/sandbox/inside/panel.js"]])) {
  const scripts = joined(texts, [entry, ...rest]);
  assert.ok(scripts, `${[entry, ...rest]}: not joined`);
  const alone = linker(texts, inFile), first = scripts[0](""), had = inFile(first);
  for (const text of [first, ...scripts.slice(1).map((s) => s(had))]) {
    const of = async (/** @type {string} */ at, take = (m) => m) => { try { return take(await import(at)); } catch (e) { return `${e.name}: ${e.message}`; } };
    const all = await of(inFile(text), (m) => m.modules);
    if (typeof all === "string") { assert.equal(await of(alone(rest[0] ?? entry), () => "came in"), all, `${rest[0] ?? entry}`); continue; }
    for (const [path, m] of Object.entries(all)) { const one = await of(alone(path)); assert.ok(typeof one !== "string", one); for (const [k, v] of Object.entries(m)) assert.equal(typeof one[k], typeof v, `${path}: ${k}`); said++; }
  }
}
assert.ok(said > 200, `${said} modules compared`);
let count = 0;
for (const page of pages) {
  const seen = [];
  linker(texts, (text) => { seen.push(text); return `blob:${seen.length}`; })(page);
  for (const text of seen) assert.ok(!/^(?:[^*/\n]*\bfrom|\s*import)\s*["']\.{1,2}\//m.test(text), `${page}: a relative name is left in ${text.slice(0, 80)}`);
  count += seen.length;
}
assert.ok(studies.length >= 4 && pages.length >= 40 && count > pages.length, `${studies.length} studies, ${pages.length} modules, ${count} linked`);
console.log("ok");
