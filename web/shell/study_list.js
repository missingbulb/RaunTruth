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

// The list with a study added that was opened at a moment (ms) and is still on show: the same list where it is on it, or was
// removed from it since. To open a study is to add it, so a removal made before then and only learned of now does not hold.
/** @param {Kept} kept @param {string} key @param {number} opened @param {number} now */
export function onShow(kept, key, opened, now) {
  const was = entriesOf(kept).get(key);
  return was && (!was.gone || was.at >= opened) ? textOf(entriesOf(kept)) : added(kept, key, now);
}

// of two changes to one study, whether the first is the one that holds: the later, the removal where both are of one moment
/** @param {Entry} e @param {Entry} o */
const holds = (e, o) => e.at > o.at || (e.at === o.at && !!e.gone && !o.gone);

// Two copies as one: of each study the change that holds. Any number of copies merge into the same text in any order, so no
// removal is dropped here for its age: a copy merged after could still list the study.
/** @param {Kept} a @param {Kept} b */
export function merged(a, b) {
  const out = entriesOf(a);
  for (const [key, e] of entriesOf(b)) {
    const o = out.get(key);
    if (!o || holds(e, o)) out.set(key, e);
  }
  return textOf(out);
}

// what a copy says that no other does: of each study its change, where that holds over every other's
/** @param {Kept} kept @param {readonly Kept[]} others */
export function ownOf(kept, others) {
  const theirs = others.map(entriesOf);
  return textOf(new Map([...entriesOf(kept)].filter(([key, e]) => theirs.every((t) => { const o = t.get(key); return !o || holds(e, o); }))));
}

// The list without the removals too old to remember, but for those of a study one of the other copies at hand still lists,
// even one that another of them removes it from: any two that each left it to the other would bring the study back.
/** @param {Kept} kept @param {readonly Kept[]} others @param {number} now */
export function prunedBeside(kept, others, now) {
  const listedBeside = new Set(others.flatMap(listed));
  return textOf(new Map([...entriesOf(kept)].filter(([key, e]) => !e.gone || now - e.at < REMEMBERED || listedBeside.has(key))));
}

// how copies of the list are put together, for whoever keeps several and knows nothing of what is in them (settings_files.js)
export const COPIES = { of: merged, own: ownOf, settled: prunedBeside };
