// The page's state, the one place the shell's controls are drawn from: a control changes the state, and every
// control that shows a part of it redraws from it; no control reaches into another. changed() is told once a set's
// watchers have run, where a set changed anything.
export function pageState(initial, { changed } = {}) {
  const value = { ...initial }, watchers = {};
  let frozen = null;
  return {
    get: (key) => value[key],
    // the fields that changed, each one's watchers in the order they came
    set(patch) {
      const keys = Object.keys(patch).filter((k) => value[k] !== patch[k]);
      Object.assign(value, patch);
      if (!keys.length) return;
      frozen = null;
      for (const k of keys) for (const fn of [...(watchers[k] || [])]) fn(value[k]);
      changed?.();
    },
    // every field, as a frozen copy kept until the next change
    values: () => (frozen ??= Object.freeze({ ...value })),
    // fn(value) now and on every change; a signal ends the watch
    watch(key, fn, { signal } = {}) {
      if (signal?.aborted) return;
      (watchers[key] ||= []).push(fn);
      signal?.addEventListener("abort", () => { watchers[key] = watchers[key].filter((w) => w !== fn); });
      fn(value[key]);
    },
  };
}
