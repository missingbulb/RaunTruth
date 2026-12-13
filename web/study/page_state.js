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
    // the fields that changed, each one's watchers in the order they came
    /** @param {Partial<V>} patch */
    set(patch) {
      const keys = /** @type {(keyof V)[]} */ (Object.keys(patch)).filter((k) => value[k] !== patch[k]);
      Object.assign(value, patch);
      if (!keys.length) return;
      frozen = null;
      for (const k of keys) for (const fn of [...(watchers[k] || [])]) fn(value[k]);
      changed?.();
    },
    // every field, as a frozen copy kept until the next change
    /** @returns {Readonly<V>} */
    values: () => (frozen ??= Object.freeze({ ...value })),
    // fn(value) now and on every change; a signal ends the watch
    /**
     * @template {keyof V} K
     * @param {K} key
     * @param {(value: V[K]) => void} fn
     * @param {{ signal?: AbortSignal }} [opts]
     */
    watch(key, fn, { signal } = {}) {
      if (signal?.aborted) return;
      (watchers[key] ||= []).push(fn);
      signal?.addEventListener("abort", () => { watchers[key] = /** @type {((value: V[K]) => void)[]} */ (watchers[key]).filter((w) => w !== fn); });
      fn(value[key]);
    },
  };
}
