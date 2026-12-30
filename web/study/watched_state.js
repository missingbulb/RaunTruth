// The study page's view state and its model, watched (req/shell/study/watched): a control names what it shows of one
// snapshot (select) and how to show it (draw), and is drawn at the end of the event, once, only when what it selected
// changed. The shell builds one per study mount; a study reaches it as shell.watched.

/** @import { Watched, Snapshot, ShellView, GtWhy, GtAction, PageValues, WatchStats, EachDraw, WatchOptions } from "./study_contract.js" */
/** @typedef {{ readonly [key: string]: unknown }} Fields */

// same keys, each the same
/** @type {(a: unknown, b: unknown) => boolean} */
export const shallow = (a, b) => {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.is((/** @type {Fields} */ (a))[k], (/** @type {Fields} */ (b))[k]));
};

// fn's last result while every argument is the same as the last call's
/** @type {<A extends unknown[], R>(fn: (...a: A) => R) => (...a: A) => R} */
export const memo = (fn) => {
  let /** @type {unknown[] | null} */ args = null, /** @type {ReturnType<typeof fn>} */ out;
  return (...a) => {
    if (args && a.length === args.length && a.every((x, i) => Object.is(x, (/** @type {unknown[]} */ (args))[i]))) return out;
    out = fn(...a); args = a;
    return out;
  };
};

// the shell's keys and their first values; those the shell alone writes
const SHELL_KEYS = { selected: null, hover: null, task: null, area: null, preview: null, tagging: false, areas: null, mask: 0, zoom: 1 };
const SHELL_ONLY = new Set(["tagging", "areas", "mask", "zoom"]);
// passes of one flush before a watch is taken to be writing what it selects
const PASSES = 25;

// model(): the log's model; blank(): whether nothing has been counted or marked in it; read(): the model of the document shown
// read-only, or null; page(): a frozen copy of the page's state; declared: the study's own keys and their first
// values; signal: the study's lifetime, which every watch ends with unless given its own
/**
 * @template {object} View
 * @template Model
 * @param {{ model: () => Model | null, blank?: () => boolean, read?: () => Model | null, page: () => Readonly<PageValues>, declared?: View, signal?: AbortSignal }} opts
 */
export function watchedState({ model, blank = () => false, read = () => null, page, declared = /** @type {View} */ ({}), signal }) {
  for (const k of Object.keys(declared)) if (k in SHELL_KEYS) throw new Error(`view state "${k}" is the shell's`);

  /** @typedef {Snapshot<View, Model>} Snap */
  /** @typedef {{ name: string, select: (s: Snap) => unknown, draw: (now: unknown, was: unknown, s: Snap) => void, same: (now: unknown, was: unknown) => boolean, was: unknown, fresh: boolean, gone: boolean }} Watch */
  let /** @type {ShellView<Model>} */ ui = Object.freeze({ ...SHELL_KEYS }), /** @type {Readonly<View>} */ study = Object.freeze({ ...declared });
  let /** @type {GtWhy | null} */ why = null, /** @type {GtAction | null} */ action = null, /** @type {Snap | null} */ snap = null;

  let dirty = false, queued = false, flushing = false;
  /** @type {Watch[]} */
  const watches = [];
  /** @type {WatchStats} */
  const stats = {
    flushes: 0, selects: 0, sets: 0, loops: 0, draws: {}, items: {},
    reset() {
      stats.flushes = stats.selects = stats.sets = stats.loops = 0;
      for (const k of Object.keys(stats.draws)) stats.draws[k] = 0;
      for (const c of Object.values(stats.items)) c.enter = c.update = c.exit = 0;
    },
    read: () => structuredClone({ flushes: stats.flushes, selects: stats.selects, sets: stats.sets, loops: stats.loops, draws: stats.draws, items: stats.items }),
  };

  function touch() {
    dirty = true; snap = null;
    if (queued || flushing) return;
    queued = true;
    queueMicrotask(() => { queued = false; flush(); });
  }

  /** @returns {Snap} */
  function get() {
    if (!snap) {
      const m = model(), r = read();
      snap = Object.freeze({ model: m, shown: ui.preview ?? m, read: r, result: r ?? (blank() ? null : m), why, action, ui, study, page: page() });
    }
    return snap;
  }

  /**
   * @param {Fields} patch
   * @param {boolean} byShell
   */
  function write(patch, byShell) {
    /** @type {Fields} */
    let u = ui, s = /** @type {Fields} */ (study);
    for (const [k, v] of Object.entries(patch)) {
      if (k in SHELL_KEYS) {
        if (SHELL_ONLY.has(k) && !byShell) throw new Error(`view state "${k}" is written by the shell alone`);
        if (!shallow(u[k], v)) u = { ...u, [k]: v };
      } else if (k in declared) {
        if (!shallow(s[k], v)) s = { ...s, [k]: v };
      } else throw new Error(`view state "${k}" is not declared`);
    }
    if (u === ui && s === study) return;
    stats.sets++;
    ui = /** @type {ShellView<Model>} */ (Object.freeze(u)); study = /** @type {Readonly<View>} */ (Object.freeze(s));
    touch();
  }

  // the log changed: why, as the log says it, and the action where one was acted; a preview ends with it
  /**
   * @param {GtWhy} w
   * @param {GtAction | null} [a]
   */
  function logged(w, a) {
    why = w; action = w === "act" ? a ?? null : null;
    if (ui.preview !== null) ui = Object.freeze({ ...ui, preview: null });
    touch();
  }

  /**
   * @template T
   * @param {string} name
   * @param {(s: Snap) => T} select
   * @param {(now: T, was: T | undefined, s: Snap) => void} draw
   * @param {WatchOptions<T>} [opts]
   * @returns {() => void}
   */
  function watch(name, select, draw, { same = Object.is, signal: until = signal } = {}) {
    if (watches.some((w) => w.name === name)) throw new Error(`two watches named "${name}"`);
    const w = /** @type {Watch} */ ({ name, select, draw, same, was: undefined, fresh: true, gone: false });
    const off = () => { w.gone = true; const i = watches.indexOf(w); if (i >= 0) watches.splice(i, 1); };
    if (until?.aborted) return off;
    watches.push(w);
    stats.draws[name] ??= 0;
    until?.addEventListener("abort", off, { once: true });
    touch();
    return off;
  }

  // a list drawn item by item: list(s) an array whose items are never undefined, idOf(item) a key unique in it. Items
  // the same as before at the same place are passed over without a call; of the rest, by key, those held under another
  // object are updated, those gone exited, and then those new entered, first to last, each at
  // its place i in the list; done(items, s) last, for what depends on order
  /**
   * @template Item
   * @param {string} name
   * @param {(s: Snap) => readonly Item[]} list
   * @param {(item: Item) => unknown} idOf
   * @param {EachDraw<Item, Snap>} draw
   * @param {WatchOptions<readonly Item[]>} [opts]
   * @returns {() => void}
   */
  function watchEach(name, list, idOf, { enter, update, exit, done }, opts) {
    /** @type {readonly Item[]} */
    let was = [];
    const n = (stats.items[name] ??= { enter: 0, update: 0, exit: 0 });
    return watch(name, list, (items, _was, s) => {
      let head = 0, a = was.length, b = items.length;
      while (head < a && head < b && was[head] === items[head]) head++;
      while (a > head && b > head && was[a - 1] === items[b - 1]) { a--; b--; }
      if (head < a || head < b) {
        /** @type {Map<unknown, Item>} */
        const held = new Map();
        for (let i = head; i < a; i++) held.set(idOf(was[i]), was[i]);
        /** @type {number[]} */
        const entering = [];
        for (let i = head; i < b; i++) {
          const item = items[i], id = idOf(item), old = held.get(id);
          if (old === undefined) { entering.push(i); continue; }
          held.delete(id);
          if (old !== item) { n.update++; update(item, old, i, s); }
        }
        for (const old of held.values()) { n.exit++; exit(old, s); }
        for (const i of entering) { n.enter++; enter(items[i], i, s); }
      }
      was = items;
      done?.(items, s);
    }, opts);
  }

  function flush() {
    if (flushing || !dirty) return;
    flushing = true;
    try {
      /** @type {string[]} */
      let drew = [];
      for (let pass = 0; dirty; pass++) {
        if (pass === PASSES) {
          stats.loops++; dirty = false;
          console.error(`watched state: still changing after ${PASSES} passes`, drew);
          break;
        }
        dirty = false; stats.flushes++;
        const s = get(), /** @type {[Watch, unknown][]} */ due = [];
        for (const w of [...watches]) {
          let now;
          try { now = w.select(s); stats.selects++; } catch (e) { console.error(`watch ${w.name}: select failed`, e); continue; }
          if (w.fresh || !w.same(now, w.was)) due.push([w, now]);
        }
        drew = due.map(([w]) => w.name);
        for (const [w, now] of due) {
          if (w.gone) continue;
          const was = w.was;
          w.was = now; w.fresh = false; stats.draws[w.name]++;
          try { w.draw(now, was, s); } catch (e) { console.error(`watch ${w.name}: draw failed`, e); }
        }
      }
      if (why !== null) { why = null; action = null; snap = null; }
    } finally { flushing = false; }
  }

  /** @type {Watched<View, Model>} */
  const forStudies = Object.freeze({ get, set: (/** @type {Fields} */ patch) => write(patch, false), watch, watchEach, flush, memo, shallow, stats });
  return { ...forStudies, forStudies, setByShell: (/** @type {Partial<ShellView<Model>>} */ patch) => write(patch, true), logged, touch };
}
