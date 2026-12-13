// The Bookshelf Reader's GT actions: pure functions the shell's action log replays, with no page and no clock (the time an
// action carries is its own, `at`). A book is named by its id, a whole number the model and the file keep and the tagger
// never sees, so an action means the same book after the file is read again. A new book's id is one more than the largest
// the model has had, so none is given twice: the finder's books are 1, 2, …, and a book the tagger adds comes after them.
// A book keeps its id and its place in the list: one added goes at the end, and none is renumbered or moved.

/** @import { Box } from "../../../../web/study/study_contract.d.ts" */
/**
 * @typedef {[x: number, y: number]} Point
 * @typedef {"title" | "author" | "publisher" | "volume" | "library"} Field
 * @typedef {{ [K in Field]?: string }} Fields
 * @typedef {[x0: number, y0: number, x1: number, y1: number]} Region
 * @typedef {{ [K in Field]?: Region }} Regions
 * @typedef {"spine" | "cover"} View
 * @typedef {number | string} BookRef
 * @typedef {{ corners: Point[], text: string | undefined, fields: Fields }} Proposed
 * @typedef {object} Book
 * @property {number} id
 * @property {Point[]} corners
 * @property {View} view
 * @property {number} turn
 * @property {boolean} turnSet
 * @property {number | null} confidence
 * @property {string | null} reader
 * @property {"found" | "missed"} source
 * @property {"right" | null} verdict
 * @property {Proposed | null} proposed
 * @property {Fields} fields
 * @property {string} text
 * @property {{ [K in Field]?: boolean }} typedFields
 * @property {boolean} typed
 * @property {Regions} regions
 * @typedef {object} Model
 * @property {string | ModelImage | undefined} image
 * @property {number | undefined} W
 * @property {number | undefined} H
 * @property {string | null} reader
 * @property {Book[]} books
 * @property {boolean} noneMissed
 * @property {number} pre
 * @property {number} found
 * @property {number} last
 * @property {undefined} [skip]
 * @typedef {{ readonly size: [W: number, H: number] }} ModelImage
 * @typedef {object} OutputBook
 * @property {Point[]} corners
 * @property {View} view
 * @property {number} [turn]
 * @property {string} [text]
 * @property {Fields} [fields]
 * @property {Regions} [regions]
 * @property {number | null} [confidence]
 * @property {string | null} [reader]
 * @typedef {object} Output
 * @property {string} image
 * @property {number} W
 * @property {number} H
 * @property {string | null} [reader]
 * @property {OutputBook[]} books
 * @typedef {object} FileBook
 * @property {BookRef} [id]
 * @property {Point[]} corners
 * @property {number} [turn]
 * @property {string} [text]
 * @property {Fields} [fields]
 * @property {Regions} [regions]
 * @property {"found" | "missed"} [source]
 * @property {boolean} [checked]
 * @property {"right" | "wrong" | null} [verdict]
 * @property {{ corners: Point[], text?: string, fields?: Fields }} [proposed]
 * @typedef {{ kind: string, box: Box }} Checked
 * @typedef {{ approved?: number[], checked?: Checked[] }} Work
 * @typedef {object} ModelFile
 * @property {ModelImage} [image]
 * @property {{ id: number, corners: Point[], text?: string, fields?: Fields, regions?: Regions }[]} books
 * @typedef {object} Doc
 * @property {ModelImage | (string & { readonly size?: undefined })} [image]
 * @property {number} [W]
 * @property {number} [H]
 * @property {string | null} [reader]
 * @property {FileBook[]} books
 * @property {Work} [work]
 * @property {{ b?: number, u?: number }} [next]
 * @property {boolean} [none_missed]
 * @typedef {{ readonly at?: string }} Stamp
 * @typedef {Stamp & { readonly type: "move-corners" | "add", readonly book: BookRef, readonly corners: Point[] }} CornersAction
 * @typedef {Stamp & { readonly type: "flip" | "delete", readonly book: BookRef }} BookAction
 * @typedef {Stamp & { readonly type: "set-text", readonly book: BookRef, readonly text: string }} SetText
 * @typedef {Stamp & { readonly type: "set-fields", readonly book: BookRef, readonly fields: Fields }} SetFields
 * @typedef {Stamp & { readonly type: "swap-fields", readonly book: BookRef, readonly a: Field, readonly b: Field }} SwapFields
 * @typedef {Stamp & { readonly type: "approve" | "unapprove", readonly id?: BookRef, readonly book?: BookRef, readonly fields?: Fields, readonly text?: string }} Approve
 * @typedef {Stamp & { readonly type: "read", readonly book: BookRef, readonly text: string, readonly fields: Fields, readonly regions: Regions, readonly confidence: number | null, readonly reader: string, readonly turn?: number }} ReadAction
 * @typedef {Stamp & { readonly type: "checked" | "unchecked", readonly kind: string, readonly box?: Box }} CheckedAction
 * @typedef {Stamp & { readonly type: "none-missed", readonly on: boolean }} NoneMissed
 * @typedef {CornersAction | BookAction | SetText | SetFields | SwapFields | Approve | ReadAction | CheckedAction | NoneMissed} Action
 * @typedef {Action & { readonly book?: BookRef, readonly id?: BookRef }} ByBook
 * @typedef {Action & { readonly book?: number | null, readonly id?: BookRef }} Replayed
 * @typedef {{ readonly skip: "its book is gone" | "nothing to change" | "it is already there" | "not an action of this study" }} Skip
 * @typedef {{ readonly type: "run", readonly output?: { readonly books?: readonly unknown[] } }} RunEntry
 */

// the columns the common actions are written by in a history
export const COLUMNS = { "move-corners": ["book", "corners"], flip: ["book"], add: ["book", "corners"], delete: ["book"], "set-fields": ["book", "fields"],
  "swap-fields": ["book", "a", "b"] };
// the version of the model's file
export const VERSION = 2;
// the kind of omission the tagger checks the whole photo for
const MISSED = "missed";
// A book's id as a file or a log of before the numbers named it, in a model: b3 was the finder's third book and u2 the
// second a person added, numbered as they would be now. `pre` is how many ids were taken before the finder's books, by
// books added on the photo alone, and `found` the finder's last id
const OLD_ID = /^([bu])(\d+)$/;
/**
 * @overload
 * @param {{ readonly pre: number, readonly found: number }} m
 * @param {BookRef} id
 * @returns {number}
 */
/**
 * @overload
 * @param {{ readonly pre: number, readonly found: number }} m
 * @param {BookRef | null | undefined} id
 * @returns {number | null | undefined}
 */
/**
 * @param {{ readonly pre: number, readonly found: number }} m
 * @param {BookRef | null | undefined} id
 * @returns {number | null | undefined}
 */
export function idIn(m, id) {
  const old = typeof id === "string" && OLD_ID.exec(id);
  if (!old) return /** @type {number | null | undefined} */ (id);
  const n = +old[2];
  return old[1] === "b" ? m.pre + n : n <= m.pre ? n : m.found + n - m.pre;
}

/** @type {Skip} */
const GONE = { skip: "its book is gone" }, /** @type {Skip} */ SAME = { skip: "nothing to change" }, /** @type {Skip} */ THERE = { skip: "it is already there" };
/** @type {(r: unknown) => r is Skip} */
const isSkip = (r) => !!r && typeof r === "object" && "skip" in r;

// corners clockwise from the one nearest the photo's top left
/**
 * @param {readonly (readonly number[])[]} pts
 * @returns {Point[]}
 */
export function clockwise(pts) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4;
  const round = [...pts].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const first = round.reduce((k, p, i) => (p[0] + p[1] < round[k][0] + round[k][1] ? i : k), 0);
  return [...round.slice(first), ...round.slice(0, first)].map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}
// which of a book's corners, listed clockwise, is the one nearest the photo's top left: of two as near, the one clockwise() puts first
/** @param {readonly Point[]} pts */
function nearest(pts) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4, angle = (/** @type {Point} */ p) => Math.atan2(p[1] - cy, p[0] - cx);
  return pts.reduce((k, p, i) => { const d = p[0] + p[1] - pts[k][0] - pts[k][1]; return d < 0 || (d === 0 && angle(p) < angle(pts[k])) ? i : k; }, 0);
}
/** @type {(corners: readonly Point[]) => Point[]} */
const copy = (corners) => corners.map((p) => [...p]);

// ---------- a book as its file and a run's output say it ----------
// The page's model keeps a book's corners from the one nearest the photo's top left, and its turn: the quarter turns
// clockwise that set its picture, cut from those corners, upright. A file and a run's output keep no turn: they list the
// corners from the one at the text's top left, and say a region as a share of the book as it reads.
// a share of the book's picture at its first turn, (x0, y0, x1, y1), as the same share of it turned k quarter turns clockwise
/**
 * @param {Region} r
 * @param {number} k
 * @returns {Region}
 */
export function turned([x0, y0, x1, y1], k) {
  const to = /** @type {((x: number, y: number) => [number, number])[]} */ ([(x, y) => [x, y], (x, y) => [1 - y, x], (x, y) => [1 - x, 1 - y], (x, y) => [y, 1 - x]])[((k % 4) + 4) % 4];
  const pts = [to(x0, y0), to(x1, y1)];
  return [Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])];
}
/** @type {(regions: Regions | undefined, k: number) => Regions} */
const turnedAll = (regions, k) => Object.fromEntries(Object.entries(regions ?? {}).map(([f, r]) => [f, r && k % 4 ? turned(r, k) : r]));
// the model's book as a file says it
/**
 * @param {{ readonly corners: readonly Point[], readonly turn?: number, readonly regions?: Regions }} b
 * @returns {{ corners: Point[], regions: Regions }}
 */
export function reading(b) {
  const k = (((b.turn || 0) % 4) + 4) % 4;
  return { corners: b.corners.map((_, i) => [...b.corners[(i + 4 - k) % 4]]), regions: turnedAll(b.regions, k) };
}
// a file's book, or an output's, as the model keeps it. One of before says its turn itself
/**
 * @param {{ readonly corners: readonly Point[], readonly turn?: number | null, readonly regions?: Regions }} b
 * @returns {{ corners: Point[], turn: number, regions: Regions | undefined }}
 */
export function pictured(b) {
  if (b.turn != null) return { corners: copy(b.corners), turn: b.turn, regions: b.regions };
  const k = nearest(b.corners);
  return { corners: b.corners.map((_, i) => [...b.corners[(i + k) % 4]]), turn: k, regions: turnedAll(b.regions, 4 - k) };
}
// a box as tall as it is wide or wider is a cover, a taller one a spine
/** @type {(corners: readonly Point[]) => View} */
export const shape = (corners) => { const [a, b, , d] = corners; return Math.hypot(d[0] - a[0], d[1] - a[1]) > Math.hypot(b[0] - a[0], b[1] - a[1]) ? "spine" : "cover"; };

// the books in the order they stand on the photo: shelf by shelf from the top, each shelf left to right. A book is on
// the shelf of the first book there while the two overlap in height by half the shorter's
/**
 * @template {{ readonly corners: readonly Point[] }} B
 * @param {readonly B[]} list
 * @returns {B[]}
 */
export function inPlace(list) {
  /** @type {(b: B) => [number, number]} */
  const span = (b) => { const ys = b.corners.map((p) => p[1]); return [Math.min(...ys), Math.max(...ys)]; };
  /** @type {(b: B, k: number) => number} */
  const mid = (b, k) => b.corners.reduce((a, p) => a + p[k], 0) / 4;
  /** @type {{ t: number, f: number, books: B[] }[]} */
  const rows = [];
  for (const b of [...list].sort((a, c) => mid(a, 1) - mid(c, 1))) {
    const [t, f] = span(b), row = rows.find((r) => Math.min(f, r.f) - Math.max(t, r.t) > 0.5 * Math.min(f - t, r.f - r.t));
    if (row) row.books.push(b); else rows.push({ t, f, books: [b] });
  }
  return rows.flatMap((r) => r.books.sort((a, c) => mid(a, 0) - mid(c, 0)));
}

// ---------- a book's text, field by field ----------
// the fields a spine's text is set in, in the order the task shows them and its text joins them; a field with no text
// is absent, never ""
/** @type {readonly Field[]} */
export const FIELDS = ["title", "author", "publisher", "volume", "library"];
const NAMES = { title: "a title", author: "an author", publisher: "a publisher", volume: "a volume", library: "a library mark" };
/** @type {(f: Fields) => Fields} */
const only = (f) => Object.fromEntries(FIELDS.filter((k) => f?.[k]).map((k) => [k, f[k]]));
/** @type {(f: Fields) => string} */
export const joined = (f) => FIELDS.map((k) => f[k]).filter(Boolean).join(" / ");
// a book, an output's or a file's, from before the fields has its text as its title
/** @type {(b: { readonly fields?: Fields, readonly text?: string }) => Fields} */
const fieldsOf = (b) => only(b.fields ?? { title: b.text ?? "" });
/** @type {(f: Fields) => boolean} */
const titleAlone = (f) => Object.keys(f).every((k) => k === "title");
/** @type {(r: Regions | null | undefined) => Regions} */
const boxes = (r) => Object.fromEntries(FIELDS.filter((k) => r?.[k]).map((k) => [k, [.../** @type {Required<Regions>} */ (r)[k]]]));
/** @type {(o: object) => boolean} */
const empty = (o) => !Object.keys(o).length;
// a book with these fields, its text theirs joined and typed when any field is the tagger's
/** @type {(b: Omit<Book, "fields" | "text" | "typed" | "typedFields" | "regions"> & Partial<Book>, fields: Fields, typedFields?: Book["typedFields"], regions?: Regions) => Book} */
const withFields = (b, fields, typedFields = /** @type {Book["typedFields"]} */ (b.typedFields), regions = b.regions) => ({ ...b, fields: only(fields), text: joined(only(fields)),
  typedFields, typed: !empty(typedFields), regions: boxes(regions) });

// ---------- a run's model ----------
// The finder's and the reader's output as a model, its books numbered in the order the finder gives them: from 1, or
// after the ids of the books added before the run answered (carried, the actions the log replays on this model)
/**
 * @param {Output} output
 * @param {readonly Action[]} [carried]
 * @returns {Model}
 */
export function start(output, carried = []) {
  const pre = carried.reduce((n, a) => (a.type === "add" ? Math.max(n, typeof a.book === "string" ? +(OLD_ID.exec(a.book)?.[2] ?? 0) : a.book) : n), 0);
  const books = output.books.map((b, i) => {
    const { corners, turn, regions } = pictured(b);
    return withFields({
      id: pre + i + 1, corners, view: b.view, turn, turnSet: false,
      confidence: b.confidence ?? null, reader: b.reader ?? output.reader ?? null, source: "found", verdict: null,
      proposed: { corners: copy(corners), text: joined(fieldsOf(b)), fields: fieldsOf(b) } }, fieldsOf(b), {}, regions);
  });
  return { image: output.image, W: output.W, H: output.H, reader: output.reader ?? null, books, noneMissed: false,
    pre, found: pre + books.length, last: pre + books.length };
}

// ---------- the model and its file ----------
// the file is a model of model.schema.json: the photo's size and every book there, in the model's own order, its
// corners from the one at its text's top left, its text `fields` where set field by field and `text` where it is a title
// alone, never both. Nothing of the tagger's work is in
// it (work() says it, and the history keeps it); what the finder proposed and the reader's confidence stay in the page's
// model, and a book marked not a book is no book
/** @type {(b: Book, f: Fields) => { text: string } | { fields: Fields }} */
const textKept = (b, f) => (titleAlone(f) ? { text: b.text ?? "" } : { fields: { ...f } });
/**
 * @param {Model} model
 * @returns {ModelFile}
 */
export function document(model) {
  return { ...(model.W != null && model.H != null ? { image: { size: [model.W, model.H] } } : {}),
    books: model.books.map((b) => {
      const { corners, regions } = reading({ ...b, regions: boxes(b.regions) });
      return { id: b.id, corners, ...textKept(b, fieldsOf(b)), ...(empty(regions) ? {} : { regions }) };
    }) };
}

// the file of a photo on which no book is found: what the log starts from when a book is added before the finder has run
/** @type {(size: { readonly W: number, readonly H: number }) => ModelFile} */
export const blank = ({ W, H }) => ({ image: { size: [W, H] }, books: [] });

// what a person did on the model that its file does not hold: the books marked right, and the whole photo checked for a
// missed book
/** @type {(model: Model) => Required<Work>} */
export const work = (model) => ({ approved: model.books.filter((b) => b.verdict === "right").map((b) => b.id),
  checked: model.noneMissed ? [{ kind: MISSED, box: [0, 0, model.W ?? 0, model.H ?? 0] }] : [] });

// the file read again, with the work done on it where the shell hands that (`work`). A file of before held the work in
// itself: of the model schema's first version, each book `checked` and `none_missed`; before that, each book's verdict
// (right, wrong or null) and what was proposed for it, a book marked wrong being no book; a file from before the books
// had ids lists the books marked right alone, and was submitted only once none was missed. What a book of such a file
// says of itself stands, whatever the work handed
/**
 * @param {Doc} doc
 * @returns {Model}
 */
export function load(doc) {
  const old = doc.books.some((b) => b.id == null);
  const kept = doc.books.filter((b) => b.verdict !== "wrong");
  const approved = new Set(doc.work?.approved ?? []);
  // a field unlike what was proposed for it, or on a book none proposed, is the tagger's
  /** @type {(f: Fields, p: Fields | null) => Book["typedFields"]} */
  const typedOf = (f, p) => Object.fromEntries(FIELDS.filter((k) => (p ? (f[k] ?? "") !== (p[k] ?? "") : !!f[k])).map((k) => [k, true]));
  // a file of before the numbers: its finder's books are up to the largest it names or says it has given
  /** @type {(kind: string) => number[]} */
  const named = (kind) => kept.map((b) => (typeof b.id === "string" && OLD_ID.exec(b.id)?.[1] === kind ? +/** @type {RegExpExecArray} */ (OLD_ID.exec(b.id))[2] : 0));
  // a book of a file from before the ids is numbered in the file's order: the finder's first, then those a person added
  /** @type {(b: FileBook) => boolean} */
  const added = (b) => b.source === "missed", listed = [...kept.filter((b) => !added(b)), ...kept.filter(added)];
  const at = { pre: 0, found: Math.max((doc.next?.b ?? 1) - 1, ...named("b"), old ? listed.length - kept.filter(added).length : 0) };
  const books = kept.map((b) => {
    const id = b.id != null ? idIn(at, b.id) : listed.indexOf(b) + 1, said = "checked" in b || "verdict" in b, { corners, turn, regions } = pictured(b);
    return withFields({
      id, corners, view: shape(corners), turn, turnSet: true,
      confidence: null, reader: doc.reader ?? null, source: b.source ?? (typeof b.id === "string" && b.id[0] === "u" ? "missed" : "found"),
      verdict: (said ? b.checked === true || b.verdict === "right" : approved.has(id)) ? "right" : null,
      proposed: b.proposed ? { corners: copy(b.proposed.corners), text: b.proposed.text, fields: fieldsOf(b.proposed) } : null },
    fieldsOf(b), typedOf(fieldsOf(b), b.proposed ? fieldsOf(b.proposed) : null), regions);
  });
  const noneMissed = old ? true : "none_missed" in doc ? !!doc.none_missed : (doc.work?.checked ?? []).some((c) => c.kind === MISSED);
  return { image: doc.image, W: doc.W ?? doc.image?.size?.[0], H: doc.H ?? doc.image?.size?.[1], reader: doc.reader ?? null, books, noneMissed,
    ...at, last: Math.max(at.found + Math.max((doc.next?.u ?? 1) - 1, ...named("u")), ...books.map((b) => b.id)) };
}

// ---------- an action done ----------
/** @type {(m: Model, id: number | null | undefined, fn: (b: Book) => Book) => Model | Skip} */
const edit = (m, id, fn) => {
  const i = m.books.findIndex((b) => b.id === id);
  if (i < 0) return GONE;
  const was = m.books[i], now = fn(was);
  if (now === was) return SAME;
  return { ...m, books: m.books.map((b, k) => (k === i ? now : b)) };
};

// the model's reader is the one that read last
/** @type {(r: Model | Skip, reader: string) => Model | Skip} */
const withReader = (r, reader) => (isSkip(r) || r.reader === reader ? r : { ...r, reader });

// the fields given set and marked the tagger's, the book unchanged when every one already is
/**
 * @param {Book} b
 * @param {Fields} given
 * @returns {Book}
 */
function typed(b, given) {
  const ks = FIELDS.filter((k) => k in given);
  if (ks.every((k) => (b.fields[k] ?? "") === (given[k] ?? "") && b.typedFields[k])) return b;
  const fields = { ...b.fields }, typedFields = { ...b.typedFields };
  for (const k of ks) { fields[k] = given[k]; typedFields[k] = true; }
  return withFields(b, fields, typedFields);
}

// the action as it is replayed: its book by the id the model has, wherever the action names it
/** @type {(m: Model, a: ByBook) => Replayed} */
const named = (m, a) => { const id = idIn(m, a.book ?? a.id); return /** @type {Replayed} */ (id === a.book ? a : { ...a, book: id }); };

/**
 * @param {Model} m
 * @param {Action} given
 * @returns {Model | Skip}
 */
function apply(m, given) {
  const a = named(m, given);
  switch (a.type) {
    case "move-corners": {
      const corners = clockwise(a.corners);
      return edit(m, a.book, (b) => (JSON.stringify(b.corners) === JSON.stringify(corners) ? b : { ...b, corners, view: shape(corners) }));
    }
    case "flip": return edit(m, a.book, (b) => ({ ...b, turn: ((b.turn || 0) + 2) % 4, turnSet: true }));
    // a log kept before the fields sets the title alone
    case "set-text": return edit(m, a.book, (b) => typed(b, { title: a.text }));
    case "set-fields": return edit(m, a.book, (b) => typed(b, a.fields));
    case "swap-fields": return edit(m, a.book, (b) => {
      if (!b.fields[a.a] && !b.fields[a.b]) return b;
      const fields = { ...b.fields, [a.a]: b.fields[a.b], [a.b]: b.fields[a.a] }, regions = { ...b.regions, [a.a]: b.regions[a.b], [a.b]: b.regions[a.a] };
      return withFields(b, fields, { ...b.typedFields, [a.a]: true, [a.b]: true }, regions);
    });
    // Right on fields typed and not yet committed carries them: the two are one action
    case "unapprove": return edit(m, a.book, (b) => (b.verdict === "right" ? { ...b, verdict: null } : b));
    case "approve": return edit(m, a.book, (b) => {
      const given = a.fields ?? (a.text !== undefined ? { title: a.text } : null), now = given ? typed(b, given) : b;
      return b.verdict === "right" && now === b ? b : { ...now, verdict: "right" };
    });
    case "read": return withReader(edit(m, a.book, (b) => {
      const said = fieldsOf(a), fields = { ...b.fields }, regions = { ...b.regions };
      for (const k of FIELDS) {
        if (b.typedFields[k]) continue;
        if (said[k]) fields[k] = said[k]; else delete fields[k];
        if (a.regions?.[k]) regions[k] = a.regions[k]; else delete regions[k];
      }
      const proposed = b.proposed ?? (b.source === "found" ? { corners: copy(b.corners), text: joined(said), fields: said } : null);
      const now = { ...withFields(b, fields, b.typedFields, regions), confidence: a.confidence ?? null, reader: a.reader, turn: a.turn ?? b.turn, proposed };
      return JSON.stringify(now) === JSON.stringify(b) ? b : now;
    }), a.reader);
    case "add": {
      if (m.books.some((b) => b.id === a.book)) return THERE;
      const corners = clockwise(a.corners);
      const b = withFields({ id: a.book, corners, view: shape(corners), turn: 0, turnSet: false, confidence: null, reader: null, source: "missed", verdict: null, proposed: null }, {}, {}, {});
      return { ...m, books: [...m.books, b], noneMissed: false, last: Math.max(m.last, a.book) };
    }
    case "delete": return m.books.some((b) => b.id === a.book) ? { ...m, books: m.books.filter((b) => b.id !== a.book) } : GONE;
    case "checked": case "unchecked": {
      if (a.kind !== MISSED) return { skip: "not an action of this study" };
      const on = a.type === "checked";
      return m.noneMissed === on ? SAME : { ...m, noneMissed: on };
    }
    // as a log of before the shell's own action says it
    case "none-missed": return m.noneMissed === !!a.on ? SAME : { ...m, noneMissed: !!a.on };
    default: return { skip: "not an action of this study" };
  }
}

/**
 * @param {Model} model
 * @param {Action} action
 * @returns {Model | Skip}
 */
export function run(model, action) {
  const r = apply(model, action);
  return r === model ? SAME : r;
}

// the id a book added next is given
/** @type {(m: Model) => number} */
export const nextAdded = (m) => m.last + 1;

// the books not yet decided: a book wrong is taken out of the model, so one that stays is decided once it is right
/** @type {(m: Model) => Book[]} */
export const open = (m) => m.books.filter((b) => !b.verdict);
// whether the model is final (req/shell/ground-truth/final): a book on the photo, every one right, and none missed
/** @type {(m: Model) => boolean} */
export const final = (m) => m.books.length > 0 && !open(m).length && !!m.noneMissed;

// ---------- how an action reads, and where it is ----------
/** @type {(n: number, one: string, many: string) => string} */
const plural = (n, one, many) => (n === 1 ? one : many);
/**
 * @param {Action | RunEntry} given
 * @param {number} [count]
 * @returns {string}
 */
export function describe(given, count = 1) {
  /** @type {Action | RunEntry} */
  const a = (given.type === "checked" || given.type === "unchecked") && given.kind === MISSED ? { type: "none-missed", on: given.type === "checked" } : given;
  switch (a.type) {
    case "run": return `${a.output?.books?.length ?? 0} books`;
    case "move-corners": return plural(count, "Moved a book's corner", `Moved ${count} books' corners`);
    case "flip": return plural(count, "Flipped a book", `Flipped ${count} books`);
    case "set-text": return count === 1 ? (a.text ? `Set a title: ${a.text}` : "Cleared a title") : `Set ${count} titles`;
    case "set-fields": {
      const ks = FIELDS.filter((k) => k in (a.fields ?? {}));
      if (count > 1) return `Set ${count} fields`;
      if (ks.length !== 1) return "Moved text between fields";
      return a.fields[ks[0]] ? `Set ${NAMES[ks[0]]}: ${a.fields[ks[0]]}` : `Cleared ${NAMES[ks[0]]}`;
    }
    case "swap-fields": {
      const [x, y] = [a.a, a.b].sort((p, q) => FIELDS.indexOf(p) - FIELDS.indexOf(q)).map((k) => NAMES[k].split(" ").slice(1).join(" "));
      return count === 1 ? `Swapped the ${x} and the ${y}` : `Swapped fields ${count} times`;
    }
    case "approve": {
      const t = a.fields ? joined(only(a.fields)) : a.text;
      return count === 1 ? (t ? `Approved a book: ${t}` : "Approved a book") : `Approved ${count} books`;
    }
    case "add": return plural(count, "Added a missed book", `Added ${count} missed books`);
    case "delete": return plural(count, "Deleted a book", `Deleted ${count} books`);
    case "none-missed": return count > 1 ? `Judged none missed ${count} times` : a.on ? "Said no book was missed" : "Took back none missed";
    case "read": return plural(count, "Read a title again", `Read ${count} titles again`);
    default: return a.type;
  }
}

// the book's box in image pixels, [x0, y0, x1, y1], from the model as it stands: null when the book is not there
/**
 * @param {ByBook} a
 * @param {Model} m
 * @returns {Box | null}
 */
export function where(a, m) {
  const id = idIn(m, a.book ?? (a.type === "approve" || a.type === "unapprove" ? a.id : null));
  if (id == null) return null;
  const b = m.books.find((x) => x.id === id);
  if (!b) return null;
  const xs = b.corners.map((p) => p[0]), ys = b.corners.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
