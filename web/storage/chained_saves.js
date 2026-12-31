// Saves written first and checked after (req/shell/drive/save-check). The store writes over whatever a file holds, so each save
// of a study's JSON files says in the file which revision it was made from, and the store's past versions of it then tell which saves count: one
// counts where it was made from the last one before it that counted. A save that does not count was made from an older copy, and
// whoever made it makes that one change again on the last that counts. So each device looks after its own change alone, and
// nobody's is lost however the saves of several cross. Those past versions are asked for only where the file's version moved by more than
// this save, and a save under way is noted on this device, so that one cut short is finished as a study next opens. A store that itself
// refuses a write made from an older revision is handed that revision with each save: one it takes counts, with nothing more asked, and
// one it refuses is made again on what the file holds now.
"use strict";
import { work } from "../base/pending.js";
import { randomId } from "../base/random.js";
import { refusalOf } from "./outcomes.js";
import { checkLike, checkOf } from "./contents_check.js";
/** @import { Seen, Written } from "./store_contract.js" */
/** @import { SavePolicy } from "../formats/save_policy.js" */

/**
 * A file as this device knows it: text, what it held at revision head; version, the file's when it was seen so, null where the file has
 * moved on since, or the store gives none; check: the listing's word on the contents, until the text was held against it; sound: whether the
 * revision is known to count
 * @typedef {{ id: string, text: string, check?: string | null, version: number | null, head: string, sound: boolean }} Copy
 */
/**
 * What a save writes of itself into the file: on, the revision it was made from, one known to count; version, the file's just before,
 * where known; save, its own name, by which a save cut short is found; mark, a short sum of what the file then holds, which tells a stamp
 * that another program, or a page of before, kept as it changed the file: that one says nothing of the change
 * @typedef {{ on: string, version: number | null, save: string, mark: string }} Stamp
 */
/** @typedef {Record<string, unknown>} Json */
/** @typedef {{ kind?: string, revisions(id: string): Promise<string[]>, revision(id: string, revision: string): Promise<string> }} PastVersions */
/** @typedef {{ replace(id: string, blob: Blob, options: { onEdited: SavePolicy, over?: string }): { orThrow(): Promise<Written> } }} Replacer */
/**
 * A save across its attempts; how: what finishing it for a tab closed under it does with a value both it and another save changed
 * @typedef {{ id: string, how: "ours" | "theirs", end(): void }} Saving
 */
/**
 * What became of one write: counts, the copy to go on from, check, what the store says of the contents (contents_check.js), and sha, its SHA-256, each where it gives one, unsure where the store did not
 * say; not, the last that counts, to make the change again on; or the file is no more where it was, renamed or moved, and holds what it did
 * @typedef {{ counts: true, copy: Copy | null, check: string | null, sha: string | null, unsure?: boolean } | { counts: false, copy: Copy } | { counts: false, elsewhere: true }} Put
 */

export const STAMP = "made_from";
export const UNDER_WAY = "rauntruth-saves-under-way";
// how often a save is made again before it gives up, and how long the store keeps the past versions a save cut short needs
export const TRIES = 12;
const KEPT = 25 * 24 * 3600e3;

/** @param {string} text @returns {Json | null} */
const parsed = (text) => { try { const d = JSON.parse(text); return d && typeof d === "object" && !Array.isArray(d) ? d : null; } catch { return null; } };
// a short sum of what a document holds
/** @param {Json} doc */
function markOf(doc) {
  const s = JSON.stringify(doc);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let k = 0; k < s.length; k++) { const c = s.charCodeAt(k); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, "0") + (a >>> 0).toString(16).padStart(8, "0");
}
// a document as the file will hold it, with the stamp of its save
/** @param {Json} doc @param {Omit<Stamp, "mark">} stamp @param {number} [space] */
const stamped = (doc, stamp, space) => { const { [STAMP]: _, ...held } = JSON.parse(JSON.stringify(doc)); return JSON.stringify({ ...held, [STAMP]: { ...stamp, mark: markOf(held) } }, null, space); };
/** @param {string} text @returns {Stamp | null} */
const stampOf = (text) => {
  const { [STAMP]: s, ...held } = parsed(text) ?? {};
  return s && typeof s === "object" && /** @type {Stamp} */ (s).mark === markOf(held) ? /** @type {Stamp} */ (s) : null;
};
// whether a text is the one the store said check of
/** @param {string} text @param {string} check */
const holding = (text, check) => work.during(checkLike(check, new TextEncoder().encode(text)), "a copy's sum").then((mine) => mine === check);
/** @param {PastVersions} versions @param {string} id */
const versionsOf = (versions, id) => {
  /** @type {Map<string, string>} */
  const texts = new Map();
  return { texts, ids: () => versions.revisions(id), text: async (/** @type {string} */ rev) => { const t = texts.get(rev) ?? await versions.revision(id, rev); texts.set(rev, t); return t; } };
};

// ---------- the copies this visit holds, by the file's id ----------
/** @type {Map<string, Copy>} */
const copies = new Map();
/** @typedef {{ id: string, sha?: string | null, check?: string | null } & Seen} Told */
/** @param {Told} entry @param {string} text @returns {Copy | null} */
function copyAs(entry, text) {
  const check = checkOf(entry);
  if (entry.version === undefined || !entry.head || !check) return null;
  const stamp = stampOf(text);
  // a store that gives no version is one whose saves all count, each made on the one before
  return { id: entry.id, text, check, version: entry.version, head: entry.head, sound: entry.version === null || !stamp || (stamp.version != null && entry.version === stamp.version + 1) };
}
// a file's text as just read, beside what a listing said of the file
/** @param {Told} entry @param {string} text */
export const keepCopy = (entry, text) => setCopy(entry.id, copyAs(entry, text));
// the same for one save's own use, or null where the text is not what the listing told of
/** @param {Told} entry @param {string} text @returns {Promise<Copy | null>} */
export const copyFrom = async (entry, text) => { const c = copyAs(entry, text); return c?.check && await holding(text, c.check) ? { ...c, check: undefined } : null; };
// a file's text read with no word of its version: a copy holding otherwise is out of date
/** @param {string} id @param {string} text */
export const reread = (id, text) => { if (copies.get(id)?.text !== text) copies.delete(id); };
/** @param {string} id */
export const dropCopy = (id) => { copies.delete(id); };
/** @param {string} id @param {Copy | null} copy */
export const setCopy = (id, copy) => { if (copy) copies.set(id, copy); else copies.delete(id); };
// the copy held of a file, or null for none; one whose text is not what the listing told of, the two having been answered at different
// moments, is no copy
/** @param {string} id @returns {Promise<Copy | null>} */
export async function copyOf(id) {
  const c = copies.get(id);
  if (!c) return null;
  if (c.check && !(await holding(c.text, c.check))) { if (copies.get(id) === c) copies.delete(id); return null; }
  delete c.check;
  return { ...c };
}

// ---------- the saves under way, noted on this device ----------
// store: the kind of the storage system the file is in, which one noted before notes said it lacks
/** @typedef {{ store?: string, file: string, on: string, save: string, how: "ours" | "theirs", at: number }} Note */
/** @returns {Note[]} */
const notes = () => { try { const v = JSON.parse(localStorage.getItem(UNDER_WAY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
/** @param {Note[]} list */
const keepNotes = (list) => { try { if (list.length) localStorage.setItem(UNDER_WAY, JSON.stringify(list)); else localStorage.removeItem(UNDER_WAY); } catch { /* no storage: a save cut short is not finished here */ } };
/** @param {string} file @param {string} save */
const without = (file, save) => notes().filter((n) => n.file !== file || n.save !== save);
/** @param {string} save */
const lockOf = (save) => `rauntruth-save-${save}`;

// A save begun: held as this tab's own until end(), so that another tab does not take it for one cut short
/** @param {"ours" | "theirs"} [how] @returns {Saving} */
export function beginSave(how = "ours") {
  const id = randomId();
  let end = () => {};
  const over = new Promise((ok) => { end = () => ok(undefined); });
  if (globalThis.navigator?.locks) navigator.locks.request(lockOf(id), () => over).catch(() => {});
  return { id, how, end };
}

// the note of a save taken off a file that the save has left for another
/** @param {string} file @param {Saving} saving */
export const leaveFile = (file, saving) => keepNotes(without(file, saving.id));

// ---------- the check ----------
// whether someone else saved the file after since, before the save that answered wrote: only where its version moved by more than one,
// and by the revision before that save. false where the store does not say
/** @param {(id: string) => Promise<string[]>} revisions @param {string} id @param {Seen} since @param {Written} wrote */
export async function savedBetween(revisions, id, since, wrote) {
  if (since.version == null || !since.head || wrote.version == null || !wrote.head || wrote.version === since.version + 1) return false;
  try {
    const ids = await revisions(id), at = ids.indexOf(wrote.head), before = at < 0 ? ids.at(-1) : ids[at - 1];
    const between = before !== undefined && before !== since.head;
    moved(wrote.version - since.version, between);
    return between;
  } catch (e) { console.warn("whether someone else saved the file meanwhile was not learned:", e); return false; }
}
/** @param {number | null} by @param {boolean} between */
const moved = (by, between) => console.info(`a save moved its file's version by ${by ?? "an unknown number"}: ${between ? "someone else saved it meanwhile" : "no one else had saved it"}`);

// The last revision of ids that counts, and whether the one at `at` does. The walk back from there ends at a revision known to count
// with no other asked: known, one with no stamp of its own (another program's, whose save replaces all), or one made from the revision just before
// it
/**
 * @param {readonly string[]} ids
 * @param {number} at
 * @param {(rev: string) => Promise<string>} text
 * @param {string | null} known
 */
async function counting(ids, at, text, known) {
  let k = Math.max(0, at - 1);
  for (; k > 0; k--) {
    if (ids[k] === known) break;
    const s = stampOf(await text(ids[k]));
    if (!s || s.on === ids[k - 1]) break;
  }
  let last = ids[k], counts = k === at;
  for (let i = k + 1; i < ids.length; i++) {
    const s = stampOf(await text(ids[i]));
    if (s && s.on !== last) continue;
    last = ids[i];
    if (i === at) counts = true;
  }
  return { last, counts };
}

// The copy a save is made from, made sure to count: one whose version says that another save came before it is looked up in the file's
// past versions, and where it does not count the last that does is answered in its place. Taken to count where the store does not say
/** @param {PastVersions} versions @param {Copy} copy @returns {Promise<Copy>} */
export async function countingCopy(versions, copy) {
  if (copy.sound) return copy;
  try {
    const past = versionsOf(versions, copy.id), ids = await past.ids(), at = ids.indexOf(copy.head);
    past.texts.set(copy.head, copy.text);
    if (at < 0) return { ...copy, sound: true };
    const { last, counts } = await counting(ids, at, past.text, null);
    return counts ? { ...copy, sound: true } : { id: copy.id, text: await past.text(last), version: ids.at(-1) === copy.head ? copy.version : null, head: last, sound: true };
  } catch (e) { console.warn("the file's past versions were not read:", e); return { ...copy, sound: true }; }
}

// the file as it is now, of a store whose every save counts
/** @param {PastVersions} versions @param {string} id @returns {Promise<Copy>} */
async function asItIs(versions, id) {
  const head = /** @type {string} */ ((await versions.revisions(id)).at(-1));
  return { id, text: await versions.revision(id, head), version: null, head, sound: true };
}
// whether a file written is no more under the name and in the folder it was read in
/** @param {Written} w @param {{ name: string, folder: string }} at */
const strayed = (w, at) => (w.name !== undefined && w.name !== at.name) || (!!w.parents && !w.parents.includes(at.folder));

// doc written over the file whose copy it was made from, and checked. at: the name and folder the file is to be found under;
// space: how the file is indented
/**
 * @param {object} put
 * @param {PastVersions} put.versions
 * @param {Replacer} put.writer
 * @param {Copy} put.copy
 * @param {Json} put.doc
 * @param {Saving} put.saving
 * @param {SavePolicy} put.onEdited
 * @param {{ name: string, folder: string }} [put.at]
 * @param {number} [put.space]
 * @returns {Promise<Put>}
 */
export async function putOver({ versions, writer, copy, doc, saving, onEdited, at, space }) {
  const id = copy.id, blob = (/** @type {string} */ t) => new Blob([t], { type: "application/json" });
  const stamp = { on: copy.head, version: copy.version, save: saving.id };
  const text = stamped(doc, stamp, space);
  const noted = notes().find((n) => n.file === id && n.save === saving.id);
  if (!noted) keepNotes([...notes(), { ...(versions.kind ? { store: versions.kind } : {}), file: id, on: copy.head, save: saving.id, how: saving.how, at: Date.now() }]);
  const settled = () => keepNotes(without(id, saving.id));
  /** @type {Written} */
  let w;
  // one the store refused is over; one it did not answer may be in the file all the same, and stays noted
  try { w = await writer.replace(id, blob(text), { onEdited, over: copy.head }).orThrow(); } catch (e) {
    const o = refusalOf(e);
    if (o.kind !== "unknown") settled();
    // the store holds a save made since: the change is to be made again on it
    if (o.kind === "changed") return { counts: false, copy: await asItIs(versions, id) };
    throw e;
  }
  if (w.over && w.head) {
    settled();
    if (at && strayed(w, at)) { await writer.replace(id, blob(copy.text), { onEdited, over: w.head }).orThrow(); return { counts: false, elsewhere: true }; }
    return { counts: true, copy: { id, text, version: null, head: w.head, sound: true }, check: checkOf(w), sha: w.sha ?? null };
  }
  if (w.version == null || !w.head) { settled(); return { counts: true, copy: null, check: checkOf(w), sha: w.sha ?? null }; }
  const mine = w.head, sha = w.sha ?? null, check = checkOf(w);
  if (copy.version != null && w.version === copy.version + 1) { settled(); return { counts: true, copy: { id, text, version: w.version, head: mine, sound: true }, check, sha }; }
  try {
    const past = versionsOf(versions, id);
    past.texts.set(copy.head, copy.text); past.texts.set(mine, text);
    let ids = await past.ids();
    if (!ids.includes(mine)) ids = [...ids, mine];
    const { last, counts } = await counting(ids, ids.indexOf(mine), past.text, copy.head);
    moved(copy.version == null ? null : w.version - copy.version, !counts);
    // a file renamed or moved since it was read is given back what it held
    if (at && strayed(w, at)) {
      const back = counts ? copy.text : await past.text(last);
      await writer.replace(id, blob(stamped(parsed(back) ?? {}, { ...stamp, on: last, version: null }, space)), { onEdited }).orThrow(); settled();
      return { counts: false, elsewhere: true };
    }
    if (counts) { settled(); return { counts: true, copy: { id, text, version: w.version, head: mine, sound: true }, check, sha }; }
    return { counts: false, copy: { id, text: await past.text(last), version: ids.at(-1) === mine ? w.version : null, head: last, sound: true } };
  } catch (e) {
    // written, and not known to count: it stays noted, and is looked at again as a study next opens
    console.warn("whether someone else saved the file meanwhile was not learned:", e);
    return { counts: true, copy: null, check, sha, unsure: true };
  }
}

// ---------- a save cut short ----------
/** @param {unknown} v @returns {v is Json} */
const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
/** @param {unknown} v */
const same = (v) => JSON.stringify(v, (_, x) => (plain(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
/** @param {unknown[]} list @returns {list is (Json & { id: string })[]} */
const named = (list) => list.every((x) => plain(x) && typeof x.id === "string");
// theirs with what mine changed of base: each key by itself, a list as the things in it, those with an id as themselves; where both
// changed one value, mine, or theirs where how says so
/** @param {unknown} base @param {unknown} mine @param {unknown} theirs @param {"ours" | "theirs"} how @returns {unknown} */
export function withChange(base, mine, theirs, how) {
  if (same(mine) === same(base)) return theirs;
  if (same(theirs) === same(base)) return mine;
  if (plain(mine) && plain(theirs)) {
    const was = plain(base) ? base : {}, out = /** @type {Json} */ ({});
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = withChange(was[k], mine[k], theirs[k], how); if (v !== undefined) out[k] = v; }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const was = Array.isArray(base) ? base : [];
    if (named(mine) && named(theirs) && named(was)) {
      const m = new Map(mine.map((x) => [x.id, x])), w = new Map(was.map((x) => [x.id, x])), t = new Set(theirs.map((x) => x.id)), numbers = new Set(theirs.map((x) => x.n));
      const kept = theirs.flatMap((x) => (m.has(x.id) ? [withChange(w.get(x.id), m.get(x.id), x, how)] : w.has(x.id) ? [] : [x]));
      // an image each of them numbered anew takes its number from the next save of the index
      const added = mine.filter((x) => !t.has(x.id) && !w.has(x.id)).map(({ n, ...x }) => (n === undefined || numbers.has(n) ? x : { ...x, n }));
      return [...kept, ...added];
    }
    const m = new Set(mine.map(same)), w = new Set(was.map(same)), t = new Set(theirs.map(same));
    return [...theirs.filter((x) => m.has(same(x)) || !w.has(same(x))), ...mine.filter((x) => !w.has(same(x)) && !t.has(same(x)))];
  }
  return how === "theirs" ? theirs : mine;
}

// The saves this device was making as a tab closed, each finished where another's save came between: its change, told by what it wrote
// beside what it was made from, on the last save that counts. Answers the ids of the files written. One no tab of this device still
// makes; one that cannot be looked at now stays noted. names: a key under which a file names another it was made with: where another save
// named one of its own first, that one stays named, and takes what ours holds
/** @typedef {{ versions: PastVersions, writer: Replacer, onEdited: SavePolicy, names?: string }} Finish */
/** @param {Finish} finish @returns {Promise<string[]>} */
export async function finishSaves(finish) {
  /** @type {string[]} */
  const wrote = [];
  for (const note of notes()) {
    // another storage system's, finished as a study of that one opens
    if (note.store && finish.versions.kind && note.store !== finish.versions.kind) continue;
    const look = async () => {
      if (!notes().some((n) => n.file === note.file && n.save === note.save)) return;
      const over = () => keepNotes(without(note.file, note.save));
      if (Date.now() - note.at > KEPT) return over();
      try { wrote.push(...await finished(note, finish)); over(); } catch (e) {
        if (refusalOf(e).kind === "missing" && (note.store || !finish.versions.kind)) over(); else console.warn("a save cut short was not finished:", e);
      }
    };
    if (globalThis.navigator?.locks) await navigator.locks.request(lockOf(note.save), { ifAvailable: true }, async (free) => { if (free) await look(); }); else await look();
  }
  return wrote;
}
/** @param {Note} note @param {Finish} finish @returns {Promise<string[]>} */
async function finished(note, { names, ...by }) {
  const { versions } = by;
  const past = versionsOf(versions, note.file), ids = await past.ids(), from = Math.max(0, ids.indexOf(note.on));
  /** @type {number[]} */
  const mine = [];
  for (let i = from; i < ids.length; i++) if (stampOf(await past.text(ids[i]))?.save === note.save) mine.push(i);
  if (!mine.length) return [];
  for (const i of mine) if ((await counting(ids, i, past.text, null)).counts) return [];
  const at = /** @type {number} */ (mine.at(-1)), wrote = await past.text(ids[at]), was = await past.text(/** @type {Stamp} */ (stampOf(wrote)).on);
  const { last } = await counting(ids, at, past.text, null), files = /** @type {string[]} */ ([]);
  const copy = /** @type {Copy} */ ({ id: note.file, text: await past.text(last), version: null, head: last, sound: true });
  const done = await again({ id: note.save, how: note.how, end() {} }, copy, by, async (text) => {
    const theirs = bare(text), doc = /** @type {Json} */ (withChange(bare(was), bare(wrote), theirs, note.how)), named = names && bare(wrote)[names], kept = names && theirs[names];
    if (names && typeof named === "string" && typeof kept === "string" && named !== kept && bare(was)[names] !== named) {
      if (await joined(named, kept, by)) files.push(kept);
      doc[names] = kept;
    }
    return doc;
  });
  return done ? [...files, note.file] : files;
}
// what the file `from` holds put into the file `into`, whose own values stay
/** @param {string} from @param {string} into @param {Finish} by @returns {Promise<boolean>} */
async function joined(from, into, by) {
  const last = async (/** @type {string} */ id) => {
    const past = versionsOf(by.versions, id), ids = await past.ids(), head = (await counting(ids, ids.length - 1, past.text, null)).last;
    return /** @type {Copy} */ ({ id, text: await past.text(head), version: null, head, sound: true });
  };
  const ours = bare((await last(from)).text), saving = beginSave("theirs");
  try { return await again(saving, await last(into), by, async (text) => /** @type {Json} */ (withChange({}, ours, bare(text), "theirs"))); } finally { saving.end(); }
}
// a save made on the last that counts, and again until it counts itself; false where its file is no more where it was
/** @param {Saving} saving @param {Copy} copy @param {Finish} by @param {(text: string) => Promise<Json>} make @returns {Promise<boolean>} */
async function again(saving, copy, { versions, writer, onEdited }, make) {
  for (let k = 0; k < TRIES; k++) {
    const put = await putOver({ versions, writer, copy, doc: await make(copy.text), saving, onEdited, space: 1 });
    if (put.counts && put.unsure) throw new Error("the file's past versions could not be read");
    if (put.counts) return true;
    if ("elsewhere" in put) return false;
    copy = put.copy;
  }
  throw new Error("others kept saving the file");
}
/** @param {string} text @returns {Json} */
const bare = (text) => { const { [STAMP]: _, ...doc } = parsed(text) ?? {}; return doc; };
