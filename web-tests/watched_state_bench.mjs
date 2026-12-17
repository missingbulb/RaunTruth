// What the shell's watched state (web/study/watched_state.js) costs a page of n items, apart from any drawing: a
// layer's list watched item by item, a ring on the selected item, a count over the model and a flag, as a study's
// parts register them. At rest it must do nothing; an edit of one item must reach one item, whatever n is.
//   node web-tests/watched_state_bench.mjs count   prints `watched-state: {n: {rest, edit, delete, drag}}` in counts
//   node web-tests/watched_state_bench.mjs time    the same, each the median ms of 200 runs of the module's own work
import { pathToFileURL } from "node:url";
import { watchedState, memo, shallow } from "../web/study/watched_state.js";

export const SIZES = [272, 2720, 27200];
const RUNS = 200;

function page(n) {
  const items = Array.from({ length: n }, (_, k) => ({ id: "m" + (k + 1), x: k % 640, y: Math.floor(k / 640) }));
  const models = [{ items, checked: false }];
  // the model after an edit of the item in the middle, and after its deletion, built before anything is timed
  const mid = n >> 1, moved = items.slice();
  moved[mid] = { ...items[mid], x: items[mid].x + 1 };
  models.push({ items: moved, checked: false }, { items: items.filter((_, k) => k !== mid), checked: false });
  let model = models[0];
  const pageValues = Object.freeze({ image: { name: "x" } });
  const w = watchedState({ model: () => model, page: () => pageValues, declared: { mode: "edit" } });
  const byId = (m, id) => (id == null ? null : m?.items.find((k) => k.id === id) ?? null);
  const counts = memo((m) => ({ items: m.items.length, checked: m.checked }));
  w.watchEach("layer/items", (s) => s.shown.items, (k) => k.id, { enter() {}, update() {}, exit() {} });
  w.watch("layer/ring", (s) => byId(s.shown, s.ui.selected), () => {});
  w.watch("summary/counts", (s) => counts(s.model), () => {}, { same: shallow });
  w.watch("tools/mode", (s) => s.study.mode, () => {});
  w.set({ selected: items[mid].id });
  w.flush();
  return { w, models, set: (m, why = "act") => { model = m; w.logged(why, { type: "move" }); } };
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
const read = (w) => { const r = w.stats.read(); return { flushes: r.flushes, selects: r.selects, draws: Object.values(r.draws).reduce((a, b) => a + b, 0), items: r.items["layer/items"] }; };

export function bench(mode) {
  const out = {};
  for (const n of SIZES) {
    const p = page(n), { w, models } = p;
    const timed = (fn, undo) => {
      const ms = [];
      for (let k = 0; k < RUNS; k++) { const t = performance.now(); fn(); ms.push(performance.now() - t); undo?.(); }
      return +median(ms).toFixed(4);
    };
    if (mode === "time") {
      out[n] = {
        rest: timed(() => { w.set({ mode: "edit" }); w.flush(); }),
        edit: timed(() => { p.set(models[1]); w.flush(); }, () => { p.set(models[0]); w.flush(); }),
        delete: timed(() => { p.set(models[2]); w.flush(); }, () => { p.set(models[0]); w.flush(); }),
        drag: timed(() => { w.set({ preview: models[1] }); w.flush(); }, () => { w.set({ preview: null }); w.flush(); }),
      };
      continue;
    }
    const counted = (fn, undo) => { w.stats.reset(); fn(); const c = read(w); undo?.(); return c; };
    const { items, ...rest } = counted(() => { w.set({ mode: "edit" }); w.flush(); });
    out[n] = {
      rest,
      edit: counted(() => { p.set(models[1]); w.flush(); }, () => { p.set(models[0]); w.flush(); }),
      delete: counted(() => { p.set(models[2]); w.flush(); }, () => { p.set(models[0]); w.flush(); }),
      drag: counted(() => { w.set({ preview: models[1] }); w.flush(); }, () => { w.set({ preview: null }); w.flush(); }),
    };
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (!["count", "time"].includes(mode)) { console.error("usage: node web-tests/watched_state_bench.mjs count|time"); process.exit(2); }
  console.log("watched-state: " + JSON.stringify(bench(mode)));
}
