// A person's own list of studies as it is kept (req/shell/study/own-list): one text, of when each study was last added or
// removed, so that copies of it changed apart merge into one list. A study removed stays in it, marked so, since a copy that
// still lists it would otherwise put it back. Where the text is kept is the caller's.
"use strict";

// at: when the study was added or removed (ms); gone: it was removed
/** @typedef {{ at: number, gone?: true }} Entry */
// the list as kept: {study key: Entry} in JSON; none, or one that does not read, is an empty list
/** @typedef {string | null | undefined} Kept */

// How long a removal is remembered. A copy left unused for longer, still listing the study, brings it back.
const REMEMBERED = 180 * 24 * 60 * 60 * 1000;

/**
 * @param {Kept} kept
 * @returns {Map<string, Entry>}
 */
function entriesOf(kept) {
  let doc = null;
  try { doc = JSON.parse(kept ?? "null"); } catch (e) { console.warn("the list of studies kept does not read, so it is taken as empty:", e); }
  /** @type {Map<string, Entry>} */
  const out = new Map();
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return out;
  for (const [key, e] of Object.entries(doc)) {
    if (Number.isSafeInteger(e?.at) && e.at >= 0) out.set(key, e.gone === true ? { at: e.at, gone: true } : { at: e.at });
  }
  return out;
}
// in the order of the keys, so that equal lists are equal texts
/** @param {Map<string, Entry>} entries */
const textOf = (entries) => JSON.stringify(Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : 1))));

/**
 * @param {Kept} kept
 * @param {string} key
 * @param {boolean} gone
 * @param {number} now
 */
function changed(kept, key, gone, now) {
  const entries = entriesOf(kept), was = entries.get(key);
  if (!was || !!was.gone !== gone) {
    // later than the entry it changes, which a device whose clock is ahead of this one's may have written
    const at = Math.max(now, (was?.at ?? -1) + 1);
    entries.set(key, gone ? { at, gone } : { at });
  }
  return textOf(entries);
}

// the keys of the studies on the list
/** @param {Kept} kept */
export const listed = (kept) => [...entriesOf(kept)].filter(([, e]) => !e.gone).map(([key]) => key).sort();

// The list with a study added, or removed; the same list where it already was. kept is everything known of the list, merged:
// the change is sure to win only over what is in it.
/** @param {Kept} kept @param {string} key @param {number} now */
export const added = (kept, key, now) => changed(kept, key, false, now);
/** @param {Kept} kept @param {string} key @param {number} now */
export const removed = (kept, key, now) => changed(kept, key, true, now);

// Two copies as one: of each study the later change, the removal where both are of one moment. Any number of copies merge into
// the same text in any order, so no removal is dropped here for its age: a copy merged after could still list the study.
/** @param {Kept} a @param {Kept} b */
export function merged(a, b) {
  const out = entriesOf(a);
  for (const [key, e] of entriesOf(b)) {
    const o = out.get(key);
    if (!o || e.at > o.at || (e.at === o.at && e.gone)) out.set(key, e);
  }
  return textOf(out);
}

// the list without the removals too old to remember, for when every copy at hand is merged
/** @param {Kept} kept @param {number} now */
export const pruned = (kept, now) => textOf(new Map([...entriesOf(kept)].filter(([, e]) => !e.gone || now - e.at < REMEMBERED)));
