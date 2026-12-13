// The Bookshelf Reader's books as its page reads them: a book by its id or under a point, the walk along the shelves
// and the steps it takes, what opening a book selects, where a book added lands, the counts the task and the Summary
// show, and the books of a curated file shown read-only.
import { inPlace, clockwise, final, pictured, shape, joined } from "./gt_actions.js";
/** @import { Box } from "../../../../web/study/study_contract.d.ts" */
/** @import { Book, BookRef, Doc, Field, Fields, Model, Point, Regions, View } from "./gt_actions.js" */
/**
 * @typedef {object} ShownBook
 * @property {BookRef} id
 * @property {Point[]} corners
 * @property {View} view
 * @property {number} turn
 * @property {string} text
 * @property {Fields} [fields]
 * @property {Regions} [regions]
 * @property {"right" | "wrong" | null} [verdict]
 * @property {number | null} [confidence]
 * @property {string | null} [reader]
 * @typedef {{ readonly id: BookRef }} HasId
 * @typedef {{ readonly id: BookRef, readonly corners: readonly Point[], readonly verdict?: string | null }} Walked
 */

/** @type {readonly never[]} */
const NONE = Object.freeze([]);

/**
 * @template {HasId} B
 * @param {readonly B[] | null | undefined} books
 * @param {BookRef | null | undefined} id
 * @returns {B | null}
 */
export const bookById = (books, id) => (id == null ? null : books?.find((b) => b.id === id) ?? null);

/**
 * @param {readonly number[]} p
 * @param {readonly (readonly number[])[]} poly
 * @returns {boolean}
 */
export function inside([x, y], poly) {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) yes = !yes;
  }
  return yes;
}

// the book under a point: of several, the last drawn
/**
 * @template {{ readonly corners: readonly Point[] }} B
 * @param {readonly B[]} books
 * @param {readonly number[]} p
 * @returns {B | null}
 */
export const bookAt = (books, p) => books.findLast((b) => inside(p, b.corners)) ?? null;

// every book in the order they stand, then the missed ones
/**
 * @template {Walked} B
 * @param {readonly B[]} books
 * @returns {B[]}
 */
export const walk = (books) => inPlace(books);

// the next book still open along the shelves after the one with this id, round to the first; none once every book is
// decided
/**
 * @param {readonly Walked[]} books
 * @param {BookRef | null} afterId
 * @returns {BookRef | null}
 */
export function nextOpen(books, afterId) {
  const all = walk(books), from = all.findIndex((b) => b.id === afterId);
  return [...all.slice(from + 1), ...all.slice(0, from + 1)].find((b) => !b.verdict)?.id ?? null;
}

// Back (-1) and Next (+1): the book beside this one along the shelves, whatever its verdict; from none, the first or
// the last
/**
 * @param {readonly Walked[]} books
 * @param {BookRef | null} id
 * @param {number} by
 * @returns {BookRef | null}
 */
export function stepFrom(books, id, by) {
  const all = walk(books);
  if (!all.length) return null;
  const at = id != null ? all.findIndex((b) => b.id === id) : by > 0 ? -1 : 0;
  return all[(at + by + all.length) % all.length].id;
}

// a book made the open one: selected, and a title not yet approved selected to retype
/**
 * @param {readonly Walked[]} books
 * @param {BookRef | null} id
 * @returns {{ selected: BookRef | null, selectFor: BookRef | null }}
 */
export function opening(books, id) {
  const b = bookById(books, id);
  return { selected: b ? b.id : null, selectFor: b && b.verdict !== "right" ? b.id : null };
}

// the book before this one along the shelves, or none
/**
 * @param {readonly Walked[]} books
 * @param {BookRef} id
 * @returns {BookRef | null}
 */
export function previousOf(books, id) {
  const all = walk(books);
  return all[all.findIndex((b) => b.id === id) - 1]?.id ?? null;
}

// how much of the view a book framed in it fills
export const FRAMED = 0.7;
// a book's box on the photo: [x0, y0, x1, y1]
/**
 * @param {{ readonly corners: readonly Point[] }} b
 * @returns {Box}
 */
export function bounds(b) {
  const xs = b.corners.map((p) => p[0]), ys = b.corners.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// a book added at a point of the photo: upright, as wide and as tall as the books kept so far, in the middle
/**
 * @param {readonly Book[]} books
 * @param {readonly number[]} p
 * @param {number} W
 * @param {number} H
 * @returns {Point[]}
 */
export function addedAt(books, [x, y], W, H) {
  /** @type {(b: Book, i: number, j: number) => number} */
  const side = (b, i, j) => Math.hypot(b.corners[i][0] - b.corners[j][0], b.corners[i][1] - b.corners[j][1]);
  /** @type {(v: number[]) => number} */
  const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
  const w = books.length ? median(books.map((b) => side(b, 0, 1))) : W / 15, h = books.length ? median(books.map((b) => side(b, 0, 3))) : H / 3;
  return clockwise([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]);
}

// what of the fields typed differs from the book's: none when nothing does
/**
 * @param {{ readonly fields?: Fields }} b
 * @param {Fields} fields
 * @returns {Fields | null}
 */
export function changedFields(b, fields) {
  const out = Object.fromEntries(/** @type {[Field, string][]} */ (Object.entries(fields)).filter(([k, v]) => (b.fields?.[k] ?? "") !== v));
  return Object.keys(out).length ? out : null;
}

// the task's count: the books decided of every book, and whether the model is final
/** @type {(model: Model | null) => { decided: number, total: number, whole: boolean }} */
export const progress = (model) => (model
  ? { decided: model.books.filter((b) => b.verdict).length, total: model.books.length, whole: final(model) }
  : { decided: 0, total: 0, whole: false });

/** @type {(books: readonly ShownBook[]) => { books: number, spines: number, covers: number }} */
export const tally = (books) => ({ books: books.length, spines: books.filter((b) => b.view === "spine").length, covers: books.filter((b) => b.view === "cover").length });

// whether a book of the photo carries a library mark, which every book's task then shows
/** @type {(books: readonly Book[]) => boolean} */
export const libraryMarked = (books) => books.some((b) => b.fields?.library);

// a curated ground truth's final results (req/shell/ground-truth/view): the books a person approved, as the work the
// shell hands with the document says (in a file of before, as each book says itself); every book where nothing says
// which were
/**
 * @param {Doc} doc
 * @returns {ShownBook[]}
 */
export function approvedOf(doc) {
  /** @type {Set<BookRef | undefined> | undefined} */
  const approved = doc.work && new Set(doc.work.approved);
  /** @type {(b: Doc["books"][number]) => boolean} */
  const right = (b) => ("checked" in b || "verdict" in b ? (b.checked ?? b.verdict === "right") === true : !approved || approved.has(b.id));
  return (doc.books || []).filter((b) => right(b) && Array.isArray(b.corners))
    .map((b, i) => { const as = pictured(b); return { id: b.id ?? i + 1, view: shape(as.corners), ...b, ...as, text: b.text ?? joined(b.fields ?? {}) }; });
}

// the books on view: a curated file's, shown read-only, while one is; else the model's
/** @type {(file: readonly ShownBook[] | null, model: Model | null) => readonly ShownBook[]} */
export const shownBooks = (file, model) => file ?? model?.books ?? NONE;
