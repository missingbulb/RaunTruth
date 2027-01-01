// A model said as what changed of another, so that an edit crosses the sandbox at the size of what it edits, and the
// other end keeps every part not changed as the object it was, which is how a panel sees what to draw again. A study's
// GT actions leave what they do not touch as it is (req/shell/study/watched), so the two are compared by identity first.
//   null                      nothing: the same model
//   { to }                    this in its place
//   { keys, gone, order }     an object: [key, change] of each key changed or new, the keys gone, and, where that would
//                             leave them otherwise, the keys' order
//   { each }                  a list of the same length: [place, change] of each item changed
//   { runs }                  a list of another: [first, how many] of the items kept, or { put } the items new
import { refused, WHY, within } from "./plain_data.js";
/** @import { Allowance } from "./plain_data.js" */
/** @typedef {{ put: unknown[] } | [first: number, count: number]} Run */
/** @typedef {null | { to: unknown } | { keys: [string, Change][], gone: string[], order?: string[] } | { each: [number, Change][] } | { runs: Run[] }} Change */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => typeof v === "object" && v !== null && Object.getPrototypeOf(v) === Object.prototype;
/** @param {readonly unknown[]} a @param {readonly unknown[]} b */
const alike = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);

/** @param {unknown} was @param {unknown} now @returns {Change} */
export function changeOf(was, now) {
  if (Object.is(was, now)) return null;
  if (Array.isArray(was) && Array.isArray(now)) return was.length === now.length ? eachOf(was, now) : { runs: runsOf(was, now) };
  if (!isObject(was) || !isObject(now)) return { to: now };
  /** @type {[string, Change][]} */
  const keys = [];
  for (const k of Object.keys(now)) {
    if (!Object.hasOwn(was, k)) { keys.push([k, { to: now[k] }]); continue; }
    const c = changeOf(was[k], now[k]);
    if (c) keys.push([k, c]);
  }
  const gone = Object.keys(was).filter((k) => !Object.hasOwn(now, k)), order = Object.keys(now);
  const left = [...Object.keys(was).filter((k) => Object.hasOwn(now, k)), ...order.filter((k) => !Object.hasOwn(was, k))];
  const moved = !alike(order, left);
  return keys.length || gone.length || moved ? { keys, gone, ...(moved ? { order } : {}) } : null;
}
/** @param {readonly unknown[]} was @param {readonly unknown[]} now @returns {Change} */
function eachOf(was, now) {
  /** @type {[number, Change][]} */
  const each = [];
  for (let k = 0; k < now.length; k++) {
    const c = changeOf(was[k], now[k]);
    if (c) each.push([k, c]);
  }
  // most of them another item: those only moved are kept, by their place before
  return !each.length ? null : each.length * 2 > now.length ? { runs: runsOf(was, now) } : { each };
}
/** @param {readonly unknown[]} was @param {readonly unknown[]} now @returns {Run[]} */
function runsOf(was, now) {
  /** @type {Map<unknown, number>} */
  const at = new Map();
  for (let k = was.length - 1; k >= 0; k--) at.set(was[k], k);
  /** @type {Run[]} */
  const runs = [];
  for (const item of now) {
    const from = at.get(item), last = runs.at(-1);
    if (from === undefined) { if (last && "put" in last) last.put.push(item); else runs.push({ put: [item] }); } else if (Array.isArray(last) && last[0] + last[1] === from) last[1]++;
    else runs.push([from, 1]);
  }
  return runs;
}

// the model a change makes of this one, new but for what it leaves; a change that is none, or that holds what no model
// may, is refused
/**
 * @param {unknown} was
 * @param {unknown} change
 * @param {Allowance} [left]
 * @returns {unknown}
 */
export function applied(was, change, left = within(), depth = 0) {
  if (change === null) return was;
  if (!isObject(change)) throw refused(WHY.MALFORMED);
  const kind = Object.keys(change);
  if (kind.length === 1 && kind[0] === "to") { left.takes(change.to, depth); return change.to; }
  if (kind.length === 1 && kind[0] === "each" && Array.isArray(was) && Array.isArray(change.each)) {
    const now = was.slice();
    for (const one of change.each) {
      const [k, c] = pair(one);
      if (!Number.isInteger(k) || /** @type {number} */ (k) < 0 || /** @type {number} */ (k) >= was.length) throw refused(WHY.MALFORMED);
      left.counts(1);
      now[/** @type {number} */ (k)] = applied(was[/** @type {number} */ (k)], c, left, depth + 1);
    }
    return now;
  }
  if (kind.length === 1 && kind[0] === "runs" && Array.isArray(was) && Array.isArray(change.runs)) {
    /** @type {unknown[]} */
    const now = [];
    for (const run of change.runs) {
      if (isObject(run) && Object.keys(run).length === 1 && Array.isArray(run.put)) { left.takes(run.put, depth + 1); for (const item of run.put) now.push(item); continue; }
      const [first, count] = /** @type {[number, number]} */ (pair(run));
      if (!Number.isInteger(first) || !Number.isInteger(count) || first < 0 || count < 1 || first + count > was.length) throw refused(WHY.MALFORMED);
      left.counts(count);
      for (let k = first; k < first + count; k++) now.push(was[k]);
    }
    return now;
  }
  if (!("keys" in change) || !("gone" in change) || kind.length !== ("order" in change ? 3 : 2) || !isObject(was) || !Array.isArray(change.keys) || !Array.isArray(change.gone)) throw refused(WHY.MALFORMED);
  const gone = new Set(change.gone), made = new Map(Object.entries(was).filter(([k]) => !gone.has(k)));
  for (const one of change.keys) {
    const [k, c] = pair(one);
    left.key(k);
    made.set(/** @type {string} */ (k), applied(made.get(/** @type {string} */ (k)), c, left, depth + 1));
  }
  if (!("order" in change)) return Object.fromEntries(made);
  const order = /** @type {unknown} */ (change.order);
  if (!Array.isArray(order) || order.length !== made.size || new Set(order).size !== made.size || !order.every((k) => made.has(k))) throw refused(WHY.MALFORMED);
  return Object.fromEntries(order.map((k) => [k, made.get(k)]));
}
/** @param {unknown} v @returns {[unknown, unknown]} */
function pair(v) {
  if (!Array.isArray(v) || v.length !== 2) throw refused(WHY.MALFORMED);
  return /** @type {[unknown, unknown]} */ (v);
}
