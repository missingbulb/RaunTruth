// req/checks/render-cost, its model half: each study's GT actions (the module its layout names) run on a frozen model
// of the usual size, ten times it and forty times it, from the study's render-cost module (its sized and actionsOf), one
// action of each type. Counts the items of the model's top-level collections that come out as other objects than went
// in; an action that writes to its input throws on the frozen model and is told as writing it.
//   node web-tests/model_edit_bench.mjs count   prints `model-edit: {study: {type: {changed: {1x, 10x, 40x}}}}`
//   node web-tests/model_edit_bench.mjs frozen  prints which kinds of a frozen model's parts refuse a write
//   node web-tests/model_edit_bench.mjs time    prints `model-edit: {study: {type: {ms: {1x, 10x, 40x}}}}`, medians of 200 runs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { studyDir, studyDirs } from "./repo_file.mjs";
import { truthActionsOf } from "./instruments/page_counts.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// the test study, and every study with a render-cost module of its own
export const STUDIES = ["teststudy", ...studyDirs(REPO).filter((s) => s.id !== "teststudy" && fs.existsSync(path.join(s.dir, "web-tests", "render_cost.mjs"))).map((s) => s.id)];
export const SIZES = [1, 10, 40];
const moduleOf = (id) => id === "teststudy" ? path.join(REPO, "web-tests", "teststudy_render_cost.mjs") : path.join(studyDir(REPO, id), "web-tests", "render_cost.mjs");

const refuse = () => { throw new TypeError("the model was written to"); };
// the model frozen through, its maps and sets refusing a write as a frozen object does
function frozen(v, seen = new Set()) {
  if (!v || typeof v !== "object" || seen.has(v)) return v;
  seen.add(v);
  if (v instanceof Map) { for (const [k, x] of v) { frozen(k, seen); frozen(x, seen); } Object.assign(v, { set: refuse, delete: refuse, clear: refuse }); }
  else if (v instanceof Set) { for (const x of v) frozen(x, seen); Object.assign(v, { add: refuse, delete: refuse, clear: refuse }); }
  else for (const x of Object.values(v)) frozen(x, seen);
  return Object.freeze(v);
}

// how many items of the model's top-level collections the output holds as other objects than the input
function changed(a, b) {
  let n = 0;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const [x, y] = [a[k], b[k]];
    if (x === y) continue;
    if (x instanceof Map && y instanceof Map) { for (const j of new Set([...x.keys(), ...y.keys()])) if (x.get(j) !== y.get(j)) n++; }
    else if (Array.isArray(x) && Array.isArray(y)) { for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) n++; }
    else n++;
  }
  return n;
}

const median = (xs) => { const s = [...xs].sort((p, q) => p - q); return s[s.length >> 1]; };
const keyed = (list) => { const seen = {}; return list.map((a) => { seen[a.type] = (seen[a.type] || 0) + 1; return [seen[a.type] > 1 ? `${a.type}-${seen[a.type]}` : a.type, a]; }); };

export async function bench(mode) {
  const out = {};
  for (const id of STUDIES) {
    const study = await import(pathToFileURL(moduleOf(id)).href), actions = await truthActionsOf(id);
    out[id] = {};
    for (const t of SIZES) {
      const size = `${t}x`, { model: given } = study.sized(t);
      // frozen once for every action: a write throws before it changes anything
      const model = mode === "time" ? given : frozen(given);
      for (const [type, a] of keyed(study.actionsOf(model))) {
        const row = (out[id][type] ??= {});
        if (mode === "time") {
          const ms = [];
          for (let k = 0; k < 200; k++) { const t0 = performance.now(); actions.run(model, a); ms.push(performance.now() - t0); }
          (row.ms ??= {})[size] = +median(ms).toFixed(4);
          continue;
        }
        try { (row.changed ??= {})[size] = changed(model, actions.run(model, a)); }
        catch (e) { if (!(e instanceof TypeError)) throw e; row.changed[size] = null; row.writes_input = true; }
      }
    }
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (!["count", "time", "frozen"].includes(mode)) { console.error("usage: node web-tests/model_edit_bench.mjs count|time|frozen"); process.exit(2); }
  if (mode === "frozen") {
    const m = frozen({ object: { a: 1 }, array: [1], map: new Map([[1, {}]]), set: new Set([1]) });
    const writes = { object: () => { m.object.a = 2; }, array: () => { m.array.push(2); }, map: () => { m.map.set(2, {}); }, set: () => { m.set.add(2); } };
    const refused = Object.keys(writes).filter((k) => { try { writes[k](); return false; } catch (e) { return e instanceof TypeError; } });
    console.log("model-edit-frozen: " + JSON.stringify(refused));
    process.exit(0);
  }
  console.log("model-edit: " + JSON.stringify(await bench(mode)));
}
