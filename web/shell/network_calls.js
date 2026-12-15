// The page's calls to other servers, shown while they are in flight (req/shell/status-bar/calls, req/setup/loading): beside the status
// line each server's logo turns and says what is read from it, and a call may be given a place on the page, which it empties of what
// was there, marks as loading, and keeps for the latest call alone. What a person saved or downloaded is said on the status line once
// it is in (req/shell/status-bar/saved). It makes no call itself: whoever calls tells it when one begins and when it ends.
"use strict";
import { after } from "../base/pacing.js";
import { redraw } from "../base/redrawn.js";

const RECORDED = 200;

/** @typedef {{ name: string, logo: string, own?: boolean }} Server */
/** @typedef {"painted" | "superseded" | "failed"} Outcome */
/** @typedef {{ server: string, what: string, into: string, outcome: Outcome }} Filled */
// what ends a call, with the error it failed with if it did; says(what) renames what it reads
/** @typedef {((err?: unknown) => void) & { says: (now: string) => void }} CallEnd */
// a place a call fills: current while the call holds it; done, failed and superseded each say whether they settled it
/** @typedef {{ readonly current: boolean, done(): boolean, failed(err?: unknown): boolean, superseded(): boolean }} Slot */
/** @typedef {{ label: string, run: (e: MouseEvent) => void }} Held */
/** @typedef {ReturnType<typeof networkCalls>} NetworkCalls */

// bar: the element the calls in flight show in; servers: {key: {name, logo: SVG markup, own}}, own for a server whose client tells
// each of its requests itself (begin), so that what the page waits on from it shows only while a request is out
// (req/shell/drive/storage), not while an answer comes from memory or this device; failedFor: how long a failure stays said, ms;
// say(text, err): the page's status line
/** @param {{ bar: HTMLElement, servers: Record<string, Server>, failedFor?: number, say?: (text: string, err?: boolean) => void }} options */
export function networkCalls({ bar, servers, failedFor = 6000, say = () => {} }) {
  // per server: its calls in flight, oldest first, its chip in the bar, and what cancels the wait of a failure still said
  const /** @type {Map<string, { what: string, sending: boolean }[]>} */ flying = new Map(), /** @type {Map<string, HTMLSpanElement>} */ chips = new Map(),
    /** @type {Map<string, () => void>} */ fading = new Map();
  // what became of each call given a place, latest last: {server, what, into, outcome: "painted" | "superseded" | "failed"}
  /** @type {Filled[]} */
  const record = [];
  // per place, the call that holds it
  /** @type {WeakMap<Element, Slot>} */
  const holder = new WeakMap();
  // per server whose client tells its own requests, what the page is waiting on from it, oldest first: a request of that server
  // naming nothing is said to read the oldest, as the oldest call speaks for the server
  /** @type {Map<string, string[]>} */
  const awaited = new Map();
  /**
   * @param {string} key
   * @param {string} what
   */
  const waitedOn = (key, what) => {
    const list = awaited.get(key) || []; awaited.set(key, list); list.push(what); draw(key);
    return () => { const k = list.lastIndexOf(what); if (k >= 0) list.splice(k, 1); draw(key); };
  };
  /** @param {Filled} r */
  const note = (r) => { record.push(r); if (record.length > RECORDED) record.shift(); };

  /** @param {string} key */
  function chipOf(key) {
    let c = chips.get(key);
    if (c) return c;
    c = document.createElement("span");
    c.className = "net-call"; c.dataset.server = key; c.setAttribute("role", "status");
    c.innerHTML = `<span class="net-logo" aria-hidden="true">${servers[key].logo}</span><span class="net-text"></span>`;
    chips.set(key, c); bar.append(c);
    return c;
  }
  /** @param {string} key */
  function drop(key) { fading.get(key)?.(); fading.delete(key); chips.get(key)?.remove(); chips.delete(key); }
  /** @param {string} key */
  function draw(key) {
    const calls = flying.get(key) || [];
    if (!calls.length) { if (!fading.has(key)) drop(key); return; }
    fading.get(key)?.(); fading.delete(key);
    // what the page waits on speaks for the server, else the oldest call that names what it reads
    const named = calls.find((c) => c.what) || calls[0], c = chipOf(key), what = awaited.get(key)?.[0] || named.what || "";
    c.classList.add("on"); c.classList.remove("failed");
    /** @type {Element} */ (c.querySelector(".net-text")).textContent = `${named.sending ? "Saving to" : "Loading from"} ${servers[key].name}${what ? ": " + what : "…"}`;
  }
  /**
   * @param {string} key
   * @param {string} what
   */
  function failed(key, what) {
    const c = chipOf(key);
    c.classList.add("failed"); c.classList.toggle("on", !!flying.get(key)?.length);
    /** @type {Element} */ (c.querySelector(".net-text")).textContent = `${servers[key].name} did not answer${what ? ": " + what : ""}`;
    fading.get(key)?.();
    fading.set(key, after(failedFor, () => { fading.delete(key); draw(key); }));
  }

  // A call to `key`'s server begins; the function returned ends it, with the error it failed with if it did, and its says(what)
  // renames what the call reads while it is in flight, as a download names how far it has come
  /**
   * @param {string} key
   * @param {string} [what]
   * @param {{ sending?: boolean }} [opts]
   * @returns {CallEnd}
   */
  function begin(key, what = "", { sending = false } = {}) {
    const call = { what, sending }, calls = flying.get(key) || [];
    flying.set(key, calls); calls.push(call); draw(key);
    let over = false;
    /** @param {unknown} [err] */
    const end = (err) => {
      if (over) return;
      over = true; calls.splice(calls.indexOf(call), 1);
      if (err) failed(key, call.what); else draw(key);
    };
    end.says = (/** @type {string} */ now) => { if (over || now === call.what) return; call.what = now; draw(key); };
    return end;
  }
  // run()'s promise, shown as a call for as long as it takes
  /**
   * @template T
   * @param {string} key
   * @param {string} what
   * @param {() => T | PromiseLike<T>} run
   * @param {{ sending?: boolean }} [opts]
   * @returns {Promise<T>}
   */
  function during(key, what, run, opts) {
    if (servers[key]?.own) {
      const done = opts?.sending ? () => {} : waitedOn(key, what);
      return Promise.resolve().then(run).finally(done);
    }
    const end = begin(key, what, opts);
    return Promise.resolve().then(run).then((v) => { end(); return v; }, (e) => { end(e); throw e; });
  }
  // the page's one waiting control, in place of what `el` held: a progress bar over what is being done, or, `held` for a wait on the
  // person rather than a server, no bar and the button that ends it
  /**
   * @param {Element} el
   * @param {string} says
   * @param {Held} [held]
   */
  function waitIn(el, says, held) {
    const wait = document.createElement("div");
    wait.className = "net-wait";
    wait.innerHTML = '<span class="net-bar"></span><span class="net-say"></span>';
    /** @type {Element} */ (wait.querySelector(".net-say")).textContent = says;
    if (held) {
      wait.classList.add("held"); /** @type {Element} */ (wait.querySelector(".net-bar")).remove();
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: held.label, onclick: held.run });
      wait.append(b);
    } else { wait.setAttribute("role", "progressbar"); wait.setAttribute("aria-label", says.replace(/…$/, "")); }
    redraw(el, wait);
    return /** @type {HTMLDivElement} */ (el.firstElementChild);
  }
  // A call that fills `el`: what `el` held goes at once and a progress bar stands there, saying `says` (else that `what` loads from
  // the server). The caller asks `current` before it paints, calls done() once the answer is in (false where a later call took the
  // place, which then paints nothing) or failed(error).
  /**
   * @param {Element} el
   * @param {string} key
   * @param {string} what
   * @param {{ also?: Element[], says?: string }} [opts]
   * @returns {Slot}
   */
  function fill(el, key, what, { also = [], says } = {}) {
    holder.get(el)?.superseded();
    for (const x of also) x.replaceChildren();
    const wait = waitIn(el, says || `Loading ${what} from ${servers[key].name}…`);
    el.setAttribute("aria-busy", "true");
    const end = servers[key]?.own ? waitedOn(key, what) : begin(key, what), into = el.id || el.className || el.tagName.toLowerCase();
    let state = "flying";
    /**
     * @param {Outcome} outcome
     * @param {unknown} [err]
     */
    const settle = (outcome, err) => {
      if (state !== "flying") return false;
      state = outcome; end(err); note({ server: key, what, into, outcome });
      if (outcome !== "superseded") { wait.remove(); el.removeAttribute("aria-busy"); holder.delete(el); }
      return true;
    };
    /** @type {Slot} */
    const slot = {
      get current() { return state === "flying"; },
      done: () => settle("painted"),
      failed: (err) => settle("failed", err || new Error("failed")),
      superseded: () => settle("superseded"),
    };
    holder.set(el, slot);
    return slot;
  }
  // A place that waits for the person before a call can be made (a sign-in to renew in their click): the waiting control, saying
  // `says`, with a button `label` whose click runs run(); what next fills or paints the place replaces it
  /**
   * @param {Element} el
   * @param {string} says
   * @param {Held} held
   */
  function awaiting(el, says, { label, run }) {
    holder.get(el)?.superseded(); holder.delete(el); el.removeAttribute("aria-busy");
    waitIn(el, says, { label, run });
  }
  // A change a person made, written to `key`'s server by run(): shown as a call that saves and, once it is in, said on the status line
  // in `said`'s words; one that fails is said not to have been saved, and fails as run() did
  /**
   * @template T
   * @param {string} key
   * @param {string} said
   * @param {() => T | PromiseLike<T>} run
   * @returns {Promise<T>}
   */
  function saving(key, said, run) {
    return during(key, "", run, { sending: true }).then((v) => { say(said); return v; },
      (e) => { say(`Not saved to ${servers[key].name}: ${e?.message || e}`, true); throw e; });
  }
  // a file handed to the person's computer
  /** @param {string} name */
  const downloaded = (name) => say(`Saved ${name}.`);
  return { begin, during, fill, awaiting, saving, downloaded, say, record };
}
