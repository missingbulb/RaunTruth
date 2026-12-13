// The page's state, the one place the shell's controls are drawn from: a control changes the state, and every
// control that shows a part of it redraws from it; no control reaches into another. changed() is told once a set's
// watchers have run, where a set changed anything.
/**
 * @template {object} V
 * @param {V} initial
 * @param {{ changed?: () => void }} [opts]
 */
export function pageState(initial, { changed } = {}) {
  const value = { ...initial }, watchers = /** @type {{ [K in keyof V]?: ((value: V[K]) => void)[] }} */ ({});
  /** @type {Readonly<V> | null} */
  let frozen = null;
  return {
    /** @type {<K extends keyof V>(key: K) => V[K]} */
    get: (key) => value[key],
    // the fields that changed, each one's watchers in the order they came; a watch of several fields runs once in a set,
    // however many of them changed
    set(patch) {
      const keys = /** @type {(keyof V)[]} */ (Object.keys(patch)).filter((k) => value[k] !== patch[k]);
      Object.assign(value, patch);
      if (!keys.length) return;
      frozen = null;
      const ran = new Set();
      for (const k of keys) {
        for (const w of [...(watchers[k] || [])]) {
          if (ran.has(w)) continue;
          ran.add(w);
          w.many ? w.fn() : w.fn(value[k]);
        }
      }
      changed?.();
    },
    // every field, as a frozen copy kept until the next change
    /** @returns {Readonly<V>} */
    values: () => (frozen ??= Object.freeze({ ...value })),
    // one field: fn(value) now and on every change; several, as an array: fn() now and once per set changing any of
    // them, reading them with get; a signal ends the watch
    watch(keys, fn, { signal } = {}) {
      if (signal?.aborted) return;
      const many = Array.isArray(keys), w = { fn, many };
      for (const k of many ? keys : [keys]) (watchers[k] ||= []).push(w);
      signal?.addEventListener("abort", () => {
        for (const k of many ? keys : [keys]) watchers[k] = watchers[k].filter((x) => x !== w);
      });
      many ? fn() : fn(value[keys]);
    },
  };
}
