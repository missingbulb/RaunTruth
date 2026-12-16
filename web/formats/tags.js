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
