// A storage system's calls answered as the page's outcomes (req/shell/drive/outcomes), for a system whose client throws: the failures it makes
// say what they are by the fields of a StoreError, and each is told here as the outcome it stands for.
"use strict";
import { work } from "../base/pending.js";
import { Answer, Pending, ok } from "./outcomes.js";
import { OFFLINE } from "./fetch_online.js";
/** @import { Refusal, Changed } from "./outcomes.js" */
/** @import { ReadOutcome, StoreError } from "./store_contract.js" */

/** movedOn: the item was changed since the page read it */
/** @param {string} message @param {Partial<StoreError> & { movedOn?: boolean }} more */
export const failure = (message, more) => Object.assign(new Error(message), more);

/** kind: the system's, for the page's work to be told by; signedOut: the words of its failure where nobody is signed in with it */
/** @param {string} kind @param {string} signedOut */
export function answeringFor(kind, signedOut) {
  /** @param {unknown} e @returns {Exclude<Refusal, { kind: "changed" }>} */
  function classify(e) {
    const x = /** @type {StoreError | null | undefined} */ (e), message = x?.message ?? String(e);
    if (x?.name === "AbortError") return { kind: "unknown", why: "stopped", message, error: e };
    if (x?.throttled) return { kind: "unknown", why: "throttled", message, error: e };
    if (e instanceof TypeError || x?.offline || message === OFFLINE) return { kind: "unknown", why: "offline", message, error: e };
    if (message === signedOut || x?.status === 401) return { kind: "denied", why: "signed-out", message, error: e };
    if (x?.status === 404) return { kind: "missing", message, error: e };
    if (x?.unpermitted) return { kind: "denied", why: "unpermitted", message, error: e };
    if (x?.status === 403) return { kind: "denied", why: "view", message, error: e };
    return { kind: "unknown", why: "failed", message, error: e };
  }
  /** @param {unknown} e @returns {Refusal} */
  const met = (e) => (/** @type {{ movedOn?: boolean } | null} */ (e)?.movedOn ? { kind: "changed", edited: true, message: /** @type {Error} */ (e).message, error: e } : classify(e));
  // fn with every call's value or failure as an outcome, counted as the page's work while under way
  /** @template {unknown[]} A @template T @param {string} what @param {(...a: A) => Promise<T>} fn @returns {(...a: A) => Pending<ReadOutcome<T>>} */
  const answering = (what, fn) => (...a) => new Pending(work.during(Promise.resolve().then(() => fn(...a)).then((v) => new Answer(/** @type {ReadOutcome<T>} */ (ok(v))),
    (e) => new Answer(/** @type {ReadOutcome<T>} */ (classify(e)))), `${kind} ${what}`));
  // the same of a write, which may meet the item changed
  /** @template {unknown[]} A @template T @param {string} what @param {(...a: A) => Promise<T>} fn @returns {(...a: A) => Pending<ReadOutcome<T> | Changed>} */
  const saving = (what, fn) => (...a) => new Pending(work.during(Promise.resolve().then(() => fn(...a)).then((v) => new Answer(/** @type {ReadOutcome<T> | Changed} */ (ok(v))),
    (e) => new Answer(/** @type {ReadOutcome<T> | Changed} */ (met(e)))), `${kind} ${what}`));
  /** @template T @param {Promise<T>} asking @returns {Promise<T | null>} null where it is not there */
  const orGone = (asking) => asking.catch((e) => { if (classify(e).kind === "missing") return null; throw e; });
  /** @param {unknown} e whether the item is not this account's to do this with, there or not */
  const closed = (e) => { const o = classify(e); return o.kind === "missing" || (o.kind === "denied" && o.why === "view"); };
  return { classify, met, answering, saving, orGone, closed };
}
