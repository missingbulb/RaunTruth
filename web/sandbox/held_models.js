// The models the page and a part of a study both hold, by number, so that one is sent once and named after, and one
// close to it is sent as what changed (model_change.js). The page numbers them and says which to let go; a part numbers
// what it makes of its own, a preview, below zero.
import { applied, changeOf } from "./model_change.js";
import { refused, WHY } from "./plain_data.js";
/** @import { Change } from "./model_change.js" */
/** @typedef {{ n: number, of?: number, change?: Change, drop?: number[] }} Named a model by its number, with what it is made from where the other end has it not */
/** @typedef {{ n: number, of: number, change: unknown }} Offered */

// the page's end; most: how many are held
/** @param {number} [most] */
export function heldModels(most = 8) {
  /** @type {Map<number, object>} the last used last */
  const held = new Map();
  /** @type {WeakMap<object, number>} */
  const numbers = new WeakMap();
  let last = 0, lastOffered = 0, /** @type {number[]} */ gone = [];
  /** @param {number} n @param {object} model */
  const keep = (n, model) => { held.delete(n); held.set(n, model); numbers.set(model, n); };
  const numberOf = (/** @type {object} */ model) => { const n = numbers.get(model); return n !== undefined && held.get(n) === model ? n : undefined; };
  // room for one more, what is let go said with the next thing sent
  const room = () => { for (const n of held.keys()) { if (held.size < most) break; held.delete(n); gone.push(n); } };
  const dropped = () => { const drop = gone; gone = []; return drop.length ? { drop } : {}; };
  return {
    // a model named for the part, with what it needs to have it
    /** @param {object | null} model @returns {Named | null} */
    give(model) {
      if (!model) return null;
      const had = numberOf(model);
      if (had !== undefined) { keep(had, model); return { n: had, ...dropped() }; }
      const [of, near] = [...held].at(-1) ?? [], n = ++last;
      const change = near ? { of, change: changeOf(near, model) } : { change: { to: model } };
      room(); keep(n, model);
      return { n, ...change, ...dropped() };
    },
    // the number the model a part is asked to make will have
    expect() { return { as: ++last, ...dropped() }; },
    /** @param {number} n @param {object | null} model null where it came to none */
    got(n, model) { if (!model) return void gone.push(n); room(); keep(n, model); },
    // more let go than are worth waiting for the next thing sent: they are said now
    get overdue() { return gone.length > most ? dropped() : null; },
    // a model of the part's own making, made from one held
    /** @param {Offered} offered @returns {object} */
    offered({ n, of, change }) {
      const base = held.get(of);
      if (n !== lastOffered - 1 || !base) throw refused(WHY.MALFORMED);
      const model = applied(base, change);
      if (typeof model !== "object" || model === null || Array.isArray(model)) throw refused(WHY.MALFORMED);
      lastOffered = n;
      keep(of, base); room(); keep(n, model);
      return model;
    },
  };
}

// a part's end, where all that is named comes from the page
export function studyModels() {
  /** @type {Map<number, object>} */
  const held = new Map();
  /** @type {WeakMap<object, number>} */
  const numbers = new WeakMap();
  let lastOffered = 0;
  /** @param {number} n @param {object} model */
  const keep = (n, model) => { held.set(n, model); numbers.set(model, n); };
  /** @param {number[]} [drop] */
  const letGo = (drop = []) => { for (const n of drop) held.delete(n); };
  return {
    get size() { return held.size; },
    /** @param {Named | null} named @returns {object | null} */
    taken(named) {
      if (!named) return null;
      const { n, of, change, drop } = named;
      if (change !== undefined) keep(n, /** @type {object} */ (applied(of === undefined ? null : held.get(of), change)));
      letGo(drop);
      return held.get(n) ?? null;
    },
    /** @param {number} n @param {object | null} model */
    made(n, model) { if (model) keep(n, model); },
    letGo,
    // a model of its own for the page, made from one the page gave
    /** @param {object} model @param {object} from @returns {Offered} */
    offer(model, from) {
      const of = numbers.get(from);
      if (of === undefined || !held.has(of)) throw new Error("a preview is made from the model shown");
      const n = --lastOffered;
      keep(n, model);
      return { n, of, change: changeOf(from, model) };
    },
  };
}
