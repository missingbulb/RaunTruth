// The changes a person makes to a study's tags, each made of the tags a save finds and naming what it changes alone, so it is right
// whatever else another device has written there since (req/shell/drive/save-policy). Both pages send these and no other.
"use strict";
import { addTag, effective, heldAs, studyKind, HIDDEN_TAGS } from "./tags.js";
/** @import { TagKind, TaggedRecord } from "./tags.js" */
/** @import { StudyTags, ImageRecord, IndexImage } from "../storage/study_root.js" */
/** @typedef {{ kind: "image" | "folder", id: string }} Tagged */
/** @typedef {(tags: StudyTags) => StudyTags} TagsEdit */

// a record with change made to it, a list left empty and a description left blank gone, the record with them where it holds nothing
/** @param {Record<string, unknown>} was @param {Record<string, unknown>} change */
export const recordOf = (was, change) => {
  const next = { ...was, ...change };
  for (const k of ["tags", HIDDEN_TAGS]) if (!(/** @type {unknown[] | undefined} */ (next[k]))?.length) delete next[k];
  if (!next.description) delete next.description;
  if (!next.hidden) delete next.hidden;
  return Object.keys(next).length ? next : null;
};
/** @param {StudyTags} doc @param {Tagged} on @param {ImageRecord} change @returns {StudyTags} */
const changed = (doc, { kind, id }, change) => {
  const of = kind === "image" ? "images" : "folders", next = recordOf(doc[of][id] || {}, change), records = { ...doc[of] };
  if (next) records[id] = next; else delete records[id];
  return /** @type {StudyTags} */ ({ ...doc, [of]: records });
};
/** @param {StudyTags} doc @param {Tagged} on @returns {TaggedRecord | undefined} */
const held = (doc, { kind, id }) => (kind === "image" ? doc.images : doc.folders)[id];

// a tag put on each of them, as the kind the study holds it as, a new one a tag (req/shell/data/hidden-tags); one that holds it as the
// other kind already, as a record of before may, is left
/** @type {(on: readonly Tagged[], tag: string) => TagsEdit} */
export const withTag = (on, tag) => (doc) => {
  const kind = studyKind(doc, tag) ?? "tags";
  return on.reduce((d, one) => {
    const r = held(d, one), as = heldAs(r, tag);
    return as && as !== kind ? d : changed(d, one, { [kind]: addTag(r?.[kind] || [], tag) });
  }, doc);
};
/** @type {(on: readonly Tagged[], tag: string, kind: TagKind) => TagsEdit} */
export const withoutTag = (on, tag, kind) => (doc) => on.reduce((d, one) => changed(d, one, { [kind]: (held(d, one)?.[kind] || []).filter((t) => t !== tag) }), doc);
/** @type {(id: string, text: string) => TagsEdit} */
export const describedAs = (id, text) => (doc) => changed(doc, { kind: "image", id }, { description: text });
/** @type {(ids: readonly string[], hidden: boolean) => TagsEdit} */
export const hid = (ids, hidden) => (doc) => ids.reduce((d, id) => changed(d, { kind: "image", id }, { hidden }), doc);

// The index entries a tag save writes: the images the file lists, which another device may have added to since the page listed the
// folders, each with its tags, description and hiding as the tags to be written (now) say; before: the tags the save finds;
// inherited: the tags an image's folders give it, null for a folder the page has not listed, whose images keep those they have
/** @type {(images: readonly IndexImage[], before: StudyTags, now: StudyTags, inherited: (folder: string, now: StudyTags) => string[][] | null) => IndexImage[]} */
export const retagged = (images, before, now, inherited) => images.map((i) => {
  const own = now.images[i.id] || {}, was = before.images[i.id]?.tags || [];
  const entry = { ...i, tags: effective(own.tags || [], inherited(i.folder, now) ?? [(i.tags || []).filter((t) => !was.includes(t))]) };
  if (own.description) entry.description = own.description; else delete entry.description;
  if (own.hidden) entry.hidden = true; else delete entry.hidden;
  return entry;
});

// an image's tags in the study once its own are now: those its folders give it kept, its own over them
/** @type {(tags: readonly string[], was: readonly string[], now: string[]) => string[]} */
export const retag = (tags, was, now) => effective(now, [tags.filter((t) => !was.includes(t))]);
// one image's own tags changed, as writeImage takes it: edit, the one tag put on or taken off
/** @type {(edit: (tags: string[]) => string[]) => { own: (r: ImageRecord) => ImageRecord, entry: (e: IndexImage, was: ImageRecord, now: ImageRecord) => IndexImage }} */
export const ownTags = (edit) => ({
  own: (r) => ({ ...r, tags: edit(r.tags || []) }),
  entry: (e, was, now) => ({ ...e, tags: retag(e.tags || [], was.tags || [], now.tags || []) }),
});
