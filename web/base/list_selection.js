// The selection of a list of ids (req/setup/batch), knowing nothing of what the ids are or how they are drawn: a plain
// click selects one alone, a toggle flips one, a range selects from the anchor to the one clicked over the ids listed now
// (order()), replacing the range it made before while keeping what was selected when the anchor was set or since added by
// all(); with no anchor listed, a range adds the one clicked and sets the anchor there. An id that a filter takes out of
// the list stays selected until keep() is told it is gone. changed(ids) is called once per change.
"use strict";

/**
 * @param {{ order: () => readonly string[], changed?: (ids: Set<string>) => void }} o
 */
export function listSelection({ order, changed = () => {} }) {
  let /** @type {Set<string>} */ on = new Set(), /** @type {Set<string>} */ base = new Set();
  let /** @type {string | null} */ anchor = null, /** @type {string | null} */ current = null;
  /** @param {Set<string>} next */
  const become = (next) => {
    const same = next.size === on.size && [...next].every((id) => on.has(id));
    on = next;
    if (!same) changed(new Set(on));
  };
  /** @param {string} id */
  const anchorAt = (id) => { anchor = current = id; base = new Set(on); };
  /** @type {(from: string, to: string) => string[] | null} */
  const between = (from, to) => {
    const ids = order(), a = ids.indexOf(from), b = ids.indexOf(to);
    return a < 0 || b < 0 ? null : ids.slice(Math.min(a, b), Math.max(a, b) + 1);
  };
  /** @param {string} id */
  const toggle = (id) => {
    const next = new Set(on);
    if (!next.delete(id)) next.add(id);
    become(next); anchorAt(id);
  };
  /** @type {(id: string, o?: { toggle?: boolean, range?: boolean }) => void} */
  const click = (id, { toggle: flip = false, range = false } = {}) => {
    const span = range && anchor != null ? between(anchor, id) : null;
    if (span) { become(new Set([...base, ...span])); current = id; return; }
    if (range) { become(new Set([...on, id])); anchorAt(id); return; }
    if (flip) return toggle(id);
    become(new Set([id])); anchorAt(id);
  };
  return {
    click, toggle,
    /** @param {Iterable<string>} ids added to the selection */
    all: (ids) => { const added = [...ids]; become(new Set([...on, ...added])); for (const id of added) base.add(id); },
    none: () => { become(new Set()); anchor = current = null; base = new Set(); },
    /** @param {Iterable<string>} ids the selection, in place of what was selected, in one change */
    only: (ids) => { const next = new Set(ids); anchor = current = null; base = new Set(next); become(next); },
    /** @param {Iterable<string>} ids those still existing: any other selected id goes */
    keep: (ids) => {
      const still = new Set(ids);
      become(new Set([...on].filter((id) => still.has(id))));
      base = new Set([...base].filter((id) => still.has(id)));
      if (anchor != null && !still.has(anchor)) anchor = null;
      if (current != null && !still.has(current)) current = null;
    },
    // the arrows: the id delta places on from the current one, held at the list's ends; extend selects from the anchor to it
    /** @type {(delta: number, o?: { extend?: boolean }) => string | null} */
    move: (delta, { extend = false } = {}) => {
      const ids = order();
      if (!ids.length) return null;
      const at = current == null ? -1 : ids.indexOf(current);
      const to = ids[at < 0 ? (delta > 0 ? 0 : ids.length - 1) : Math.max(0, Math.min(ids.length - 1, at + delta))];
      if (extend && anchor == null && current != null) anchorAt(current);
      click(to, { range: extend });
      return to;
    },
    /** @param {string} id */
    has: (id) => on.has(id),
    // the ids selected in the list's order, then those not listed now
    ids: () => { const ids = order(); return [...ids.filter((id) => on.has(id)), ...[...on].filter((id) => !ids.includes(id))]; },
    get size() { return on.size; },
    get anchor() { return anchor; },
    get current() { return current; },
  };
}
