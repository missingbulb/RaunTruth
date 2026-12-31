// A study's tags (req/shell/data/tags, req/shell/data/hidden, req/shell/load/study-images): what a tag may be, the tags a folder
// gives the images under it, the images a study hides, and the order Open Image lists them in. A tag is a plain string of words
// joined by hyphens or colons ("damaged-slide", "group:sick"), a colon no different from a hyphen.
"use strict";

// the most characters a tag's field takes; a longer tag of before stays as it is
export const TAG_LENGTH = 40;
const TAG = /^[a-z0-9]+([-:][a-z0-9]+)*$/;

/** @typedef {{ name: string, tags?: string[] }} TaggedImage */

// {tag} for text that reads as a tag, written as the page keeps it, else {error}
/**
 * @param {unknown} text
 * @returns {{ tag: string, error?: undefined } | { error: string, tag?: undefined }}
 */
export function parseTag(text) {
  const s = String(text).trim().toLowerCase().replace(/\s+/g, "-");
  if (!s) return { error: "Type a tag." };
  if (!TAG.test(s)) return { error: "A tag is words of letters and digits joined by hyphens or colons, like damaged-slide or group:sick." };
  return { tag: s };
}

// tags with tag added, each held once; sorted
/**
 * @param {string[]} tags
 * @param {string} tag
 * @returns {string[]}
 */
export const addTag = (tags, tag) => [...new Set([...tags, tag])].sort();

// The tags an image carries: its own and those of the folders holding it, each once; sorted
/**
 * @param {string[]} own
 * @param {string[][]} [inherited]
 * @returns {string[]}
 */
export const effective = (own, inherited = []) => [...new Set([...own, ...inherited.flat()])].sort();

// whether hide's rules hide an image carrying tags: a rule names one tag
export const isHidden = (/** @type {string[]} */ tags, /** @type {string[]} */ hide = []) => hide.some((r) => tags.includes(r));
// whether Open Image leaves an image out (req/shell/data/hidden): one its owner hid, or one a hide rule of before names a tag of
/** @type {(image: { hidden?: boolean, tags?: string[] }, hide?: string[]) => boolean} */
export const hiddenImage = (image, hide = []) => !!image.hidden || isHidden(image.tags || [], hide);

// the images in the order Open Image lists them, by name
/** @template {TaggedImage} I @param {I[]} images @returns {I[]} */
export const byName = (images) => [...images].sort((a, b) => a.name.localeCompare(b.name));

// the tags the images carry, a filter chip for each, sorted
export const chipTags = (/** @type {TaggedImage[]} */ images) => [...new Set(images.flatMap((i) => i.tags || []))].sort();

// whether an image carrying tags passes the chips on: it carries every one
/**
 * @param {string[]} tags
 * @param {Iterable<string>} on
 */
export const passes = (tags, on) => [...on].every((t) => tags.includes(t));

// Hidden tags (req/shell/data/hidden-tags): kept beside an image's or a folder's tags under a key of their own, written as tags
// are, for Study Setup alone; the study page holds none
export const HIDDEN_TAGS = "hidden_tags";
/** @typedef {"tags" | "hidden_tags"} TagKind */
/** @typedef {{ tags?: string[], hidden_tags?: string[], [key: string]: unknown }} TaggedRecord */
/** @typedef {{ images: Record<string, TaggedRecord>, folders: Record<string, TaggedRecord> }} TagRecords */
/** @type {TagKind[]} */
const KINDS = ["tags", HIDDEN_TAGS];
/** @param {TaggedRecord | undefined} r @param {TagKind} kind @returns {string[]} */
const listOf = (r, kind) => (Array.isArray(r?.[kind]) ? /** @type {string[]} */ (r[kind]) : []);

// the kind a record holds a string as, null for neither: a string is a tag or a hidden tag of one image or folder, never both
/** @param {TaggedRecord | undefined} record @param {string} tag @returns {TagKind | null} */
export const heldAs = (record, tag) => KINDS.find((k) => listOf(record, k).includes(tag)) ?? null;

// The kind the study holds a string as, on any image's or folder's record, null where none holds it: a string is a tag everywhere or
// a hidden tag everywhere. One records of before hold as both counts as hidden, kept from those who tag.
/** @param {Partial<TagRecords> | null | undefined} tags @param {string} tag @returns {TagKind | null} */
export function studyKind(tags, tag) {
  const records = [...Object.values(tags?.images ?? {}), ...Object.values(tags?.folders ?? {})];
  return records.some((r) => listOf(r, HIDDEN_TAGS).includes(tag)) ? HIDDEN_TAGS : records.some((r) => listOf(r, "tags").includes(tag)) ? "tags" : null;
}

// records with each of the kinds' lists as edit(list, other, kind) makes it (other: the record's list of the other kind as it was), the
// key gone where nothing is left and the record where it holds nothing else; a record edit leaves as it was is kept as it is
/**
 * @param {Record<string, TaggedRecord> | undefined} records
 * @param {TagKind[]} kinds
 * @param {(list: string[], other: string[], kind: TagKind) => string[]} edit
 */
function eachRecord(records, kinds, edit) {
  /** @type {Record<string, TaggedRecord>} */
  const out = {};
  for (const [id, r] of Object.entries(records ?? {})) {
    let next = r;
    for (const kind of kinds) {
      const otherKind = kind === HIDDEN_TAGS ? "tags" : HIDDEN_TAGS;
      if (!Array.isArray(r?.[kind]) && !Array.isArray(r?.[otherKind])) continue;
      const was = listOf(r, kind), now = edit(was, listOf(r, otherKind), kind);
      if (JSON.stringify(now) === JSON.stringify(was) && (now.length || !(kind in (r ?? {})))) continue;
      next = Object.fromEntries(Object.entries(next).filter(([k]) => k !== kind));
      if (now.length) next[kind] = now;
    }
    if (Object.keys(next).length) out[id] = next;
  }
  return out;
}
/** @param {Partial<TagRecords> | null | undefined} tags @param {TagKind[]} kinds @param {(list: string[], other: string[], kind: TagKind) => string[]} edit @returns {TagRecords} */
const everyRecord = (tags, kinds, edit) => ({ images: eachRecord(tags?.images, kinds, edit), folders: eachRecord(tags?.folders, kinds, edit) });

// the study's tags with no hidden tag in them; a record that held hidden tags alone is gone
/** @type {(tags: Partial<TagRecords> | null | undefined) => TagRecords} */
export const withoutHidden = (tags) => everyRecord(tags, [HIDDEN_TAGS], () => []);

// The study's tags with a tag renamed in every image's and folder's record, whichever kind holds it; onto a string the study holds
// already, the two merge in the kind the study holds it as
/**
 * @param {Partial<TagRecords>} tags
 * @param {string} from
 * @param {string} to
 * @returns {TagRecords}
 */
export function renameTag(tags, from, to) {
  const into = studyKind(tags, to);
  return everyRecord(tags, KINDS, (list, other, kind) => {
    if (!list.includes(from) && !other.includes(from)) return list;
    const rest = list.filter((t) => t !== from);
    return (into ?? (list.includes(from) ? kind : null)) === kind ? addTag(rest, to) : rest;
  });
}

// The study's tags with a string made the kind given on every image and folder holding it (req/setup/tags-panel)
/**
 * @param {Partial<TagRecords>} tags
 * @param {string} tag
 * @param {TagKind} kind
 * @returns {TagRecords}
 */
export const setKind = (tags, tag, kind) => everyRecord(tags, KINDS, (list, other, k) =>
  (!list.includes(tag) && !other.includes(tag) ? list : k === kind ? addTag(list, tag) : list.filter((t) => t !== tag)));

// The study's tags with a tag taken off every image and folder, whichever kind holds it
/**
 * @param {Partial<TagRecords>} tags
 * @param {string} tag
 * @returns {TagRecords}
 */
export const removeTag = (tags, tag) => everyRecord(tags, KINDS, (list) => list.filter((t) => t !== tag));

// the hide rules with a tag renamed
/**
 * @param {{ hide: string[] }} look
 * @param {string} from
 * @param {string} to
 * @returns {{ hide: string[] }}
 */
export const renameRule = ({ hide }, from, to) => ({ hide: [...new Set(hide.map((r) => (r === from ? to : r)))] });

// per tag, the number of images carrying it, their own and their folders' alike, each image once
/** @param {{ tags?: string[] }[]} images @returns {Map<string, number>} */
export function tagCounts(images) {
  const counts = new Map();
  for (const im of images) for (const t of new Set(im.tags ?? [])) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
}

// The hide rules as the study page may hold them: one naming what hidden tags alone carry dropped, so that the page neither shows
// nor uses it; one naming a tag the images carry stays. visible: the tags of each image as the study index lists them.
/**
 * @param {{ hide: string[] }} look
 * @param {Partial<TagRecords> | null | undefined} tags
 * @param {string[][]} visible
 * @returns {{ hide: string[] }}
 */
export function rulesWithoutHidden({ hide }, tags, visible) {
  const records = [...Object.values(tags?.images ?? {}), ...Object.values(tags?.folders ?? {})];
  const hidden = new Set(records.flatMap((r) => listOf(r, HIDDEN_TAGS)));
  const seen = new Set([...records.flatMap((r) => listOf(r, "tags")), ...visible.flat()]);
  return { hide: hide.filter((r) => !(hidden.has(r) && !seen.has(r))) };
}
