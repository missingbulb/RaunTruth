// The store of the study on show (req/shell/drive/systems), for the page's parts to hold from the page's start: each thing asked of
// it is asked, at that moment, of the storage system the study's root is in, so a part made before the study came in, or before
// another did, never holds another system's. A study with no root of its own takes the
// system last chosen there, or of the link last pasted.
// What the page tells a store of itself (the sign-in, this device, who hears its requests) is told to every system's.
"use strict";
/** @import { StoreSystem, StoreManifest, StoreLink, StoreAccount, StoreWatch, CallEnd } from "./store_contract.js" */
/** @import { Store, StoreDevice, LayerSignIn } from "./storage.js" */
/** @import { StoreKind } from "../base/log_codes.js" */
/** @import { registry } from "./systems.js" */

// own's members, and past them what get() gives at each reading; a function of them asks get() again as it is called, so one a part of
// the page took out before a study came in is that study's store's
/** @template {object} T @param {Partial<T>} own @param {() => object} get @returns {T} */
function over(own, get) {
  /** @type {Map<string | symbol, (...a: unknown[]) => unknown>} */
  const calls = new Map();
  return new Proxy(/** @type {T} */ (own), {
    get(o, k) {
      const v = Object.hasOwn(o, k) ? Reflect.get(o, k) : Reflect.get(get(), k);
      if (typeof v !== "function" || Object.hasOwn(o, k)) return v;
      if (!calls.has(k)) calls.set(k, (...a) => Reflect.get(get(), k)(...a));
      return calls.get(k);
    },
    has: (o, k) => k in o || k in get(),
  });
}
/** @template {object} T @param {() => T} get @returns {T} */
const following = (get) => over({}, get);

/**
 * What the page holds in place of one system's store: opens(manifest), whether the study can come in on this page, which serves
 * the studies of one system until it is loaded again; linked(text), a pasted link of any system, its system the one asked from then
 * on where the study has no root; from(), the stores the study on show may open an image from, the one whose account is signed in first, pick(kind) the one asked from
 * then on, where it has no root, and keeping(entry) the one an image opened lately is in; useAs: who each system is read as; watched and tells name the system of each request
 * @typedef {Omit<Store, "watched" | "tells"> & {
 *   opens(manifest: StoreManifest | null | undefined): boolean,
 *   from(): Store[],
 *   pick(kind: string): void,
 *   keeping(entry: { kind?: string }): Store,
 *   useAs(signedIn: (kind: string) => LayerSignIn | null): void,
 *   linked(text: string): StoreLink | null,
 *   watched(w: (sending: boolean, what: string | undefined, system: StoreSystem) => CallEnd): void,
 *   tells(fn: (kind: StoreKind, v: string | string[], system: StoreSystem) => void): void,
 * }} StudyStore
 */

/**
 * @param {ReturnType<typeof registry>} systems
 * @param {() => StoreManifest | null | undefined} manifest the study on show
 * @returns {StudyStore}
 */
export function studyStore(systems, manifest) {
  /** @type {StoreSystem | null} */
  let chosen = null;
  let as = /** @type {(kind: string) => LayerSignIn | null} */ (() => null);
  const system = () => systems.ofStudy(manifest()) ?? chosen ?? systems.all[0];
  const now = () => systems.store(system());
  /** @param {(s: Store, system: StoreSystem) => void} tell */
  const each = (tell) => { for (const s of systems.all) tell(systems.store(s), s); };
  // the store of the system a source is of, else the study's
  /** @param {{ kind?: string }} src */
  const holding = (src) => { const s = systems.ofSource(src); return s ? systems.store(s) : now(); };

  // a store's writer for one account, made once for each system asked
  /** @param {StoreAccount} account @returns {ReturnType<Store["writer"]>} */
  function writer(account) {
    /** @type {Map<Store, ReturnType<Store["writer"]>>} */
    const made = new Map();
    return following(() => {
      const store = now();
      if (!made.has(store)) made.set(store, store.writer(account));
      return /** @type {ReturnType<Store["writer"]>} */ (made.get(store));
    });
  }

  /** @type {Partial<StudyStore>} */
  const own = {
    writer,
    fresh: following(() => now().fresh), wait: following(() => now().wait), words: following(() => now().words), sharing: following(() => now().sharing),
    owns: (src) => !!systems.ofSource(src),
    cite: (/** @type {{ kind?: string, id: string }} */ src) => holding(src).cite(src), locate: (/** @type {{ kind?: string, id: string }} */ src) => holding(src).locate(src),
    opens: (next) => (systems.ofStudy(next) ?? systems.all[0]) === (systems.ofStudy(manifest()) ?? systems.all[0]),
    from: () => {
      const s = systems.ofStudy(manifest()), theirs = (/** @type {StoreSystem} */ x) => Number(!!as(x.kind)?.signedIn());
      return (s ? [s] : systems.all.filter((x, k) => !k || x.ready).sort((a, b) => theirs(b) - theirs(a))).map((x) => systems.store(x));
    },
    keeping: (entry) => systems.store(systems.ofKept(entry) ?? system()),
    pick(kind) { chosen = systems.all.find((s) => s.kind === kind) ?? chosen; },
    linked(text) {
      const at = systems.ofLink(text);
      if (at) chosen = at.system;
      return at?.link ?? null;
    },
    use: (/** @type {LayerSignIn | null} */ signIn) => each((s) => s.use(signIn)),
    useAs: (signedIn) => { as = signedIn; each((s, of) => s.use(signedIn(of.kind))); },
    device: (/** @type {Partial<StoreDevice>} */ d) => each((s) => s.device(d)),
    watched: (w) => each((s, of) => s.watched(/** @type {StoreWatch} */ ((sending, what) => w(sending, what, of)))),
    tells: (fn) => each((s, of) => s.tells((kind, v) => fn(kind, v, of))),
    told: () => Promise.all(systems.all.map((s) => systems.store(s).told())),
    received: () => systems.all.reduce((n, s) => n + systems.store(s).received(), 0),
  };
  return over(own, now);
}
