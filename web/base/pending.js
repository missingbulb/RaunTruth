// The page's own work still under way: the store's calls, Python's calls, and the operations that chain them (a study
// coming in, an image opening, its folders listed, a tags file saved). Whoever must know the page is idle (its tests)
// reads `work` rather than guessing from a quiet spell. Work the person is in the middle of (a dialog, the store's folder picker)
// is not counted: the page is idle while it waits for them.
/**
 * O with each method named K counted: its call answers a promise of what it answered
 * @template O
 * @template {keyof O} K
 * @typedef {{ [P in keyof O]: P extends K ? (O[P] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : O[P]) : O[P] }} Counted
 */
/** @type {Map<number, string>} */
const now = new Map(); // what is under way: its name, by a key of its own
let started = 0, asking = 0, keys = 0;
export const work = {
  // a piece of work begun now, under a name saying what it is, counted until the function returned is called; quiet: work
  // that begins nothing after it and changes nothing shown (the page's own bookkeeping), under way while it lasts but not
  // counted as begun, so a rest it falls in goes on
  /**
   * @param {string} what
   * @param {{ quiet?: boolean }} [o]
   * @returns {() => void}
   */
  begin(what, { quiet = false } = {}) {
    const key = ++keys;
    if (!quiet) started++;
    now.set(key, what);
    return () => { now.delete(key); };
  },
  // what promise settles to, counted until it does
  /**
   * @template T
   * @param {T | PromiseLike<T>} promise
   * @param {string} what
   * @param {{ quiet?: boolean }} [o]
   * @returns {Promise<Awaited<T>>}
   */
  during(promise, what, o) {
    const end = work.begin(what, o);
    return Promise.resolve(promise).finally(end);
  },
  // fn, its every call counted while the promise it returns is pending
  /**
   * @template {unknown[]} A
   * @template R
   * @param {string} what
   * @param {(...a: A) => R} fn
   * @returns {(...a: A) => Promise<Awaited<R>>}
   */
  counting(what, fn) { return (...a) => work.during(fn(...a), what); },
  // obj with each of the named methods counted while the promise it returns is pending
  /**
   * @template {Record<K, (...a: never[]) => unknown>} O
   * @template {string} K
   * @param {O} obj
   * @param {K[]} names
   * @param {string} what
   * @returns {Counted<O, K>}
   */
  counted(obj, names, what) {
    for (const k of names) { const f = obj[k]; obj[k] = /** @type {O[K]} */ ((...a) => work.during(f(...a), `${what} ${k}`)); }
    return /** @type {Counted<O, K>} */ (obj);
  },
  // what promise settles to, the page counted idle until it does: the person is asked, and the work waiting on their
  // answer is theirs to go on with
  /**
   * @template T
   * @param {T | PromiseLike<T>} promise
   * @returns {Promise<Awaited<T>>}
   */
  asking(promise) {
    asking++;
    return Promise.resolve(promise).finally(() => { asking--; });
  },
  // what every promise settles to, as Promise.all gives it, but one failing is told only once the others have ended: work
  // that fails then leaves nothing of its own still under way, uncounted
  /**
   * @template {readonly unknown[]} T
   * @param {T} promises
   * @returns {Promise<{ -readonly [P in keyof T]: Awaited<T[P]> }>}
   */
  async allEnded(promises) {
    await Promise.allSettled(promises);
    return Promise.all(promises);
  },
  // how much is under way, and what; how much has begun since the page loaded
  get pending() { return asking ? 0 : now.size; },
  get doing() { return asking ? [] : [...now.values()]; },
  get started() { return started; },
  // whether any is under way, even while the person is asked
  get busy() { return now.size > 0; },
};
