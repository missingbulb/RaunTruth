// What a storage system already said, kept so as not to be asked again: on this device, or for a moment.
"use strict";

// a value kept on this device under one key: entries by name, the oldest let go past `most`
/** @template T @param {string} key @param {number} most */
export function keptMap(key, most) {
  /** @type {Map<string, T>} */
  let all = new Map();
  try { all = new Map(Object.entries(JSON.parse(localStorage.getItem(key) ?? "{}"))); } catch { /* nothing kept, or no storage */ }
  return {
    /** @param {string} name */
    get: (name) => all.get(name),
    /** @param {string} name @param {T} value */
    set(name, value) {
      if (JSON.stringify(all.get(name)) === JSON.stringify(value)) return;
      all.delete(name); all.set(name, value);
      if (all.size > most) all.delete(/** @type {string} */ (all.keys().next().value));
      try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(all))); } catch { /* no room, or no storage: this page only */ }
    },
  };
}

// how long an answer serves the questions asked after it, in ms: those of one act of the person's, and those that must be asked of the
// system itself where they are asked together, no older than an answer still on its way
export const MOMENT = 5000, TOGETHER = 100;

// what was just asked, answering what asks the same within so many ms of it; clear() ends them, as any write must, but those whose key
// lasting matches: what that write cannot change
export function justAsked() {
  /** @type {Map<string, { asked: number, answer: Promise<unknown> }>} */
  const just = new Map();
  /** @param {string} key @param {number} within */
  const had = (key, within) => { const was = just.get(key); return was && Date.now() - was.asked < within ? was.answer : null; };
  return {
    /** @param {RegExp} [lasting] */
    clear(lasting) { for (const k of [...just.keys()]) if (!lasting?.test(k)) just.delete(k); },
    had,
    // an answer that came with another's, as if asked now
    /** @param {string} key @param {unknown} value */
    told(key, value) { just.set(key, { asked: Date.now(), answer: Promise.resolve(value) }); },
    /** @template T @param {string} key @param {number} within @param {() => Promise<T>} ask @returns {Promise<T>} */
    ask(key, within, ask) {
      const was = had(key, within);
      if (was) return /** @type {Promise<T>} */ (was);
      const now = { asked: Date.now(), answer: ask() };
      just.set(key, now);
      now.answer.catch(() => { if (just.get(key) === now) just.delete(key); });
      return now.answer;
    },
  };
}
