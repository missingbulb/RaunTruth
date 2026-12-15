// A study's tags (req/shell/data/tags, req/shell/data/hidden, req/shell/load/study-images): what a tag may be, a
// multi-value tag's one value, the tags a folder gives the images under it, the images a study hides, and the groups
// Load study images lists them in. A tag is a word ("damaged-slide") or a multi-value tag's value ("group:sick").
"use strict";

const WORD = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// the name the page gives every image's folder path, which no tag may take
export const FOLDER = "folder";

/** @typedef {{ name: string, tags?: string[] }} TaggedImage */
/**
 * @template {TaggedImage} I
 * @typedef {{ label: string, flat: boolean, items: I[] }} ImageGroup
 */

// {tag} for text that reads as a tag, written as the page keeps it, else {error}
/**
 * @param {unknown} text
 * @returns {{ tag: string, error?: undefined } | { error: string, tag?: undefined }}
 */
export function parseTag(text) {
  const s = String(text).trim().toLowerCase().replace(/\s+/g, "-"), parts = s.split(":");
  if (!s) return { error: "Type a tag." };
  if (parts.length > 2) return { error: "A tag has at most one colon: name:value." };
  if (!parts.every((p) => WORD.test(p))) return { error: "A tag is words of letters and digits joined by hyphens, like damaged-slide or group:wild-type." };
  if (parts[0] === FOLDER) return { error: `"${FOLDER}" is the page's own tag, given to every image.` };
  return { tag: s };
}

// a multi-value tag's name, null for a word
export const nameOf = (/** @type {string} */ tag) => (tag.includes(":") ? tag.slice(0, tag.indexOf(":")) : null);

// tags with tag added: a multi-value tag's other value replaced, a tag held once; sorted
/**
 * @param {string[]} tags
 * @param {string} tag
 * @returns {string[]}
 */
export function addTag(tags, tag) {
  const name = nameOf(tag);
  return [...new Set([...tags.filter((t) => !name || nameOf(t) !== name), tag])].sort();
}

// The tags an image carries: its own, over those of the folders holding it (inherited, nearest first), each nearer
// one's value of a multi-value tag winning; sorted
/**
 * @param {string[]} own
 * @param {string[][]} [inherited]
 * @returns {string[]}
 */
export function effective(own, inherited = []) {
  /** @type {string[]} */
  let tags = [];
  for (const layer of [...inherited].reverse()) for (const t of layer) tags = addTag(tags, t);
  for (const t of own) tags = addTag(tags, t);
  return tags;
}

// whether hide's rules hide an image carrying tags: a rule names a tag, a value, or a multi-value tag's every value
export const isHidden = (/** @type {string[]} */ tags, /** @type {string[]} */ hide = []) => hide.some((r) => tags.includes(r) || (!r.includes(":") && tags.some((t) => nameOf(t) === r)));

// the multi-value tags the images carry, by name, their folder's apart, sorted
export const multiNames = (/** @type {TaggedImage[]} */ images) => [...new Set(images.flatMap((i) => (i.tags || []).map(nameOf).filter((n) => n && n !== FOLDER)))].sort();

// [{label, flat, items}] the images in groups: with no grouping tag (null, or FOLDER, which groups no more), one flat group of
// them all by name; by a multi-value tag, a group per value, sorted, then those with none
/**
 * @template {TaggedImage} I
 * @param {I[]} images
 * @param {string | null} [by]
 * @returns {ImageGroup<I>[]}
 */
export function groupsOf(images, by) {
  if (!by || by === FOLDER) return images.length ? [{ label: "All images", flat: true, items: [...images].sort((a, b) => a.name.localeCompare(b.name)) }] : [];
  const groups = new Map(), none = [];
  for (const im of images) {
    const t = (im.tags || []).find((x) => nameOf(x) === by);
    if (!t) { none.push(im); continue; }
    if (!groups.has(t)) groups.set(t, { label: `${by}: ${t.slice(by.length + 1)}`, flat: false, items: [] });
    groups.get(t).items.push(im);
  }
  const out = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => g);
  return none.length ? [...out, { label: `No ${by}`, flat: false, items: none }] : out;
}

// the tags the images carry that a filter chip stands for, every one but their folder's, sorted
export const chipTags = (/** @type {TaggedImage[]} */ images) => [...new Set(images.flatMap((i) => (i.tags || []).filter((t) => nameOf(t) !== FOLDER)))].sort();

// whether an image carrying tags passes the chips on: of each multi-value tag on, any of its values; of each word on, that word
/**
 * @param {string[]} tags
 * @param {Iterable<string>} on
 */
export function passes(tags, on) {
  /** @type {Map<string, string[]>} */
  const by = new Map();
  for (const t of on) { const k = nameOf(t) ?? t; by.set(k, [...(by.get(k) ?? []), t]); }
  return [...by.values()].every((any) => any.some((t) => tags.includes(t)));
}

// Hidden tags (req/shell/data/hidden-tags): kept beside an image's or a folder's tags under a key of their own, written as tags
// are, for Study Setup alone; the study page holds none
export const HIDDEN_TAGS = "hidden_tags";
/** @typedef {"tags" | "hidden_tags"} TagKind */
/** @typedef {{ tags?: string[], hidden_tags?: string[], [key: string]: unknown }} TaggedRecord */
/** @typedef {{ images: Record<string, TaggedRecord>, folders: Record<string, TaggedRecord> }} TagRecords */

// records with each one's kind list as edit(list) makes it, the key gone where nothing is left and the record where it holds
// nothing else; a record edit leaves as it was is kept as it is
/**
 * @param {Record<string, TaggedRecord> | undefined} records
 * @param {TagKind} kind
 * @param {(list: string[]) => string[]} edit
 */
function eachRecord(records, kind, edit) {
  /** @type {Record<string, TaggedRecord>} */
  const out = {};
  for (const [id, r] of Object.entries(records ?? {})) {
    const was = Array.isArray(r?.[kind]) ? /** @type {string[]} */ (r[kind]) : null, now = was && edit(was);
    if (!was || (now?.length && JSON.stringify(now) === JSON.stringify(was))) { out[id] = r; continue; }
    const next = Object.fromEntries(Object.entries(r).filter(([k]) => k !== kind));
    if (now?.length) next[kind] = now;
    if (Object.keys(next).length) out[id] = next;
  }
  return out;
}
/** @param {Partial<TagRecords> | null | undefined} tags @param {TagKind} kind @param {(list: string[]) => string[]} edit @returns {TagRecords} */
const everyRecord = (tags, kind, edit) => ({ images: eachRecord(tags?.images, kind, edit), folders: eachRecord(tags?.folders, kind, edit) });

// the study's tags with no hidden tag in them; a record that held hidden tags alone is gone
/** @type {(tags: Partial<TagRecords> | null | undefined) => TagRecords} */
export const withoutHidden = (tags) => everyRecord(tags, HIDDEN_TAGS, () => []);

// whether tag is named by what: the tag itself or, where what is a multi-value tag's name, any of its values
/** @param {string} tag @param {string} what */
const named = (tag, what) => tag === what || (!what.includes(":") && nameOf(tag) === what);
// tag as renamed from from to to: a value of a name renamed keeps its value under the new name
/** @param {string} tag @param {string} from @param {string} to */
const renamed = (tag, from, to) => (tag === from ? to : !from.includes(":") && nameOf(tag) === from ? `${to}:${tag.slice(from.length + 1)}` : tag);
// a list of tags with each one renamed held as addTag holds them: one value of a name, each once
/** @param {string[]} list @param {(t: string) => string} map */
const relisted = (list, map) => list.map(map).reduce((held, t) => addTag(held, t), /** @type {string[]} */ ([]));

// The study's tags with a tag of a kind renamed in every image's and folder's record: from a tag, or a multi-value tag's name
// renaming each of its values; to a tag already held, the two merge. The other kind is left as it is.
/**
 * @param {Partial<TagRecords>} tags
 * @param {TagKind} kind
 * @param {string} from
 * @param {string} to
 * @returns {TagRecords}
 */
export const renameTag = (tags, kind, from, to) => everyRecord(tags, kind, (list) => (list.some((t) => named(t, from)) ? relisted(list, (t) => renamed(t, from, to)) : list));

// The study's tags with a tag of a kind taken off every image and folder: a tag, or a multi-value tag's name taking off each value
/**
 * @param {Partial<TagRecords>} tags
 * @param {TagKind} kind
 * @param {string} tag
 * @returns {TagRecords}
 */
export const removeTag = (tags, kind, tag) => everyRecord(tags, kind, (list) => list.filter((t) => !named(t, tag)));

// the hide rules and the grouping tag with a tag renamed, as renameTag renames it
/**
 * @param {{ group: string | null, hide: string[] }} look
 * @param {string} from
 * @param {string} to
 * @returns {{ group: string | null, hide: string[] }}
 */
export function renameRule({ group, hide }, from, to) {
  return { group: group && renamed(group, from, to), hide: [...new Set(hide.map((r) => renamed(r, from, to)))] };
}

// per tag, the number of images carrying it, their own and their folders' alike, each image once; the folder path apart
/** @param {{ tags?: string[] }[]} images @returns {Map<string, number>} */
export function tagCounts(images) {
  const counts = new Map();
  for (const im of images) for (const t of new Set(im.tags ?? [])) if (nameOf(t) !== FOLDER) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
}

// The hide rules and the grouping tag as the study page may hold them: one naming what hidden tags alone carry (a hidden tag, or a
// hidden multi-value tag's name) dropped, so that the page neither shows nor uses it; one naming a tag the images carry stays.
// visible: the tags of each image as the study index lists them.
/**
 * @param {{ group: string | null, hide: string[] }} look
 * @param {Partial<TagRecords> | null | undefined} tags
 * @param {string[][]} visible
 * @returns {{ group: string | null, hide: string[] }}
 */
export function rulesWithoutHidden({ group, hide }, tags, visible) {
  const records = [...Object.values(tags?.images ?? {}), ...Object.values(tags?.folders ?? {})];
  /** @param {string[]} list */
  const words = (list) => list.flatMap((t) => [t, nameOf(t) ?? t]);
  const hidden = new Set(words(records.flatMap((r) => r?.hidden_tags ?? [])));
  const seen = new Set(words([...records.flatMap((r) => r?.tags ?? []), ...visible.flat()]));
  const only = (/** @type {string} */ r) => hidden.has(r) && !seen.has(r);
  return { group: group && only(group) ? null : group, hide: hide.filter((r) => !only(r)) };
}
