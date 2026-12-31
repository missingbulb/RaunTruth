// Controls that watch one snapshot of a page's state (req/shell/study/watched): each names what it shows of it (select)
// and how to show it (draw), and is drawn at the end of the event, once, only when what it selected changed. The study
// page's watched state is made on it, and a study's own in each of its frames.

/** @typedef {{ readonly [key: string]: unknown }} Fields */
/** @typedef {{ flushes: number, selects: number, sets: number, loops: number, draws: Record<string, number>, items: Record<string, { enter: number, update: number, exit: number }> }} Counts */
/** @typedef {Counts & { reset(): void, read(): Counts }} Stats */
/** @template T @typedef {{ same?: (now: T, was: T) => boolean, signal?: AbortSignal }} Options */
/**
 * @template Item, Snap
 * @typedef {{ enter: (item: Item, i: number, s: Snap) => void, update: (item: Item, was: Item, i: number, s: Snap) => void, exit: (item: Item, s: Snap) => void, done?: (items: readonly Item[], s: Snap) => void }} Each
 */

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

// passes of one flush before a watch is taken to be writing what it selects
const PASSES = 25;

// snapshot(): the state as it is now, frozen; touched(): told each time it may have changed; settled(): told
// that all is drawn; failed(what, e): told what a watch threw; signal: every
// watch's end, unless given its own
/**
 * @template Snap
 * @param {{ snapshot: () => Snap, touched?: () => void, settled?: () => void, failed?: (what: string, e: unknown) => void, signal?: AbortSignal }} opts
 */
export function watching({ snapshot, touched = () => {}, settled = () => {}, failed = (what, e) => console.error(what, e), signal }) {
  /** @typedef {{ name: string, select: (s: Snap) => unknown, draw: (now: unknown, was: unknown, s: Snap) => void, same: (now: unknown, was: unknown) => boolean, was: unknown, fresh: boolean, gone: boolean }} Watch */
  let dirty = false, queued = false, flushing = false;
  /** @type {Watch[]} */
  const watches = [];
  /** @type {Stats} */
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
    dirty = true; touched();
    if (queued || flushing) return;
    queued = true;
    queueMicrotask(() => { queued = false; flush(); });
  }

  /**
   * @template T
   * @param {string} name
   * @param {(s: Snap) => T} select
   * @param {(now: T, was: T | undefined, s: Snap) => void} draw
   * @param {Options<T>} [opts]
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
   * @param {Each<Item, Snap>} draw
   * @param {Options<readonly Item[]>} [opts]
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
        const s = snapshot(), /** @type {[Watch, unknown][]} */ due = [];
        for (const w of [...watches]) {
          let now;
          try { now = w.select(s); stats.selects++; } catch (e) { failed(`watch ${w.name}: select failed`, e); continue; }
          if (w.fresh || !w.same(now, w.was)) due.push([w, now]);
        }
        drew = due.map(([w]) => w.name);
        for (const [w, now] of due) {
          if (w.gone) continue;
          const was = w.was;
          w.was = now; w.fresh = false; stats.draws[w.name]++;
          try { w.draw(now, was, s); } catch (e) { failed(`watch ${w.name}: draw failed`, e); }
        }
      }
      settled();
    } finally { flushing = false; }
  }

  return { watch, watchEach, flush, touch, stats };
}
