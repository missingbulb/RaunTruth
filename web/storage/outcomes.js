// What the storage layer answers (req/shell/drive/outcomes): one of a few outcomes, never a status code, and a caller reaches
// what it asked for only by saying what the page does for each outcome it can meet (settle). The store, the sign-in or the network
// may change behind the page between two of its requests; whatever changed reaches a caller as one of these.
"use strict";

/**
 * Why the store would not: it gives this account only a view, the sign-in's box is unticked, the file was not picked in
 * the store's own window, the page did not make the file, or nobody is signed in
 * @typedef {"view" | "unpermitted" | "not-picked" | "not-ours" | "signed-out"} DeniedWhy
 */
/**
 * Why the store could not say: offline, throttled, the caller stopped it, or any other failure
 * @typedef {"offline" | "throttled" | "stopped" | "failed"} UnknownWhy
 */
/**
 * @template T
 * @typedef {{ kind: "ok", value: T }} Ok
 */
/**
 * Not there for this account: deleted, binned, or no longer shared with it; error: what the store's client threw
 * binned: the store says it is in its bin
 * @typedef {{ kind: "missing", binned?: boolean, message: string, error: unknown }} Missing
 */
/** @typedef {{ kind: "denied", why: DeniedWhy, message: string, error: unknown }} Denied */
/**
 * A save that found the file changed since the page read it; edited where what it holds changed, rather than its name or place
 * @typedef {{ kind: "changed", message: string, error: unknown, edited?: boolean }} Changed
 */
/** @typedef {{ kind: "unknown", why: UnknownWhy, message: string, error: unknown }} Unknown */
/** @typedef {Missing | Denied | Changed | Unknown} Refusal */
/** @typedef {Ok<unknown> | Refusal} AnyOutcome */
/**
 * What a caller says the page does for each outcome it can meet, every one of them
 * @template {AnyOutcome} O
 * @template R
 * @typedef {{ [K in O["kind"]]: (outcome: Extract<O, { kind: K }>) => R }} Handlers
 */
/**
 * @template {AnyOutcome} O
 * @typedef {Extract<O, { kind: "ok" }>["value"]} ValueOf
 */
/**
 * The outcomes O with its ok carrying U instead
 * @template {AnyOutcome} O
 * @template U
 * @typedef {Exclude<O, { kind: "ok" }> | Ok<U>} Mapped
 */

/** @template T @param {T} value @returns {Ok<T>} */
export const ok = (value) => ({ kind: "ok", value });

// the refusal each error answered stands for, so that whoever is handed the error can say it
/** @type {WeakMap<object, Refusal>} */
const threw = new WeakMap();
/** @param {unknown} e @returns {Refusal | undefined} */
export const refusalKnown = (e) => (e && typeof e === "object" ? threw.get(e) : undefined);
// the outcome an error orThrow threw stands for; any other failure is one the store could not say past
/** @param {unknown} e @returns {Refusal} */
export const refusalOf = (e) => refusalKnown(e)
  ?? { kind: "unknown", why: "failed", message: /** @type {Error | undefined} */ (e)?.message ?? String(e), error: e };
// an answer of outcome o, at once
/** @template {AnyOutcome} O @param {O} o @returns {Pending<O>} */
export const now = (o) => new Pending(Promise.resolve(new Answer(o)));

// The answer to one request
/** @template {AnyOutcome} O */
export class Answer {
  #outcome;
  /** @param {O} outcome */
  constructor(outcome) {
    this.#outcome = outcome;
    const o = /** @type {AnyOutcome} */ (outcome);
    if (o.kind !== "ok" && o.error && typeof o.error === "object") threw.set(o.error, o);
  }
  // what the page does with this answer, by its outcome; site names the place in the page's code that decides it, the
  // store matrix's census finds it by (req/checks/store-matrix)
  /**
   * @template R
   * @param {string} site
   * @param {Handlers<O, R>} on
   * @returns {R}
   */
  settle(site, on) {
    void site;
    const handler = /** @type {(outcome: O) => R} */ (on[/** @type {O["kind"]} */ (this.#outcome.kind)]);
    return handler(this.#outcome);
  }
  // the value, or what the store's client threw: for the storage layer's own modules, which hand the outcome on
  /** @returns {ValueOf<O>} */
  orThrow() {
    const o = /** @type {AnyOutcome} */ (this.#outcome);
    if (o.kind === "ok") return /** @type {ValueOf<O>} */ (o.value);
    throw o.error;
  }
  // the same answer with its value made by f
  /** @template U @param {(value: ValueOf<O>) => U} f @returns {Answer<Mapped<O, U>>} */
  map(f) {
    const o = /** @type {AnyOutcome} */ (this.#outcome);
    return new Answer(/** @type {Mapped<O, U>} */ (o.kind === "ok" ? ok(f(/** @type {ValueOf<O>} */ (o.value))) : o));
  }
  // the outcome itself, for the storage layer's own modules alone (the census refuses it anywhere else)
  /** @returns {O} */
  peek() { return this.#outcome; }
}

// An answer still on its way: settled the same way, once it comes
/** @template {AnyOutcome} O */
export class Pending {
  #answer;
  /** @param {Promise<Answer<O>>} answer */
  constructor(answer) { this.#answer = answer; }
  /**
   * @template R
   * @param {string} site
   * @param {Handlers<O, R>} on
   * @returns {Promise<Awaited<R>>}
   */
  settle(site, on) { return this.#answer.then((a) => /** @type {Awaited<R>} */ (a.settle(site, on))); }
  /** @returns {Promise<ValueOf<O>>} */
  orThrow() { return this.#answer.then((a) => a.orThrow()); }
  /** @template U @param {(value: ValueOf<O>) => U} f @returns {Pending<Mapped<O, U>>} */
  map(f) { return new Pending(this.#answer.then((a) => a.map(f))); }
  /** @returns {Promise<Answer<O>>} */
  answer() { return this.#answer; }
}
