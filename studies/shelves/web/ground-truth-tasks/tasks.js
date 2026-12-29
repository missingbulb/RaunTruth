// The Bookshelf Reader's ground-truth controls: one task, every book in the order they stand, then the missed ones,
// then Submit. The book open shows its picture, which follows a corner being dragged, Flip, its fields and the verdict;
// with none open, the tools for the missed books.
import { FIELDS, turned, blank } from "../model/gt_actions.js";
import { bookById, nextOpen, stepFrom, previousOf, opening, changedFields, progress, libraryMarked, bounds, FRAMED } from "../model/books.js";
import { homography } from "../model/straighten.js";
import { rotate } from "../model/rotate.js";
/** @import { Frozen, TaskItem, TruthCheck } from "../../../../web/study/study_contract.d.ts" */
/** @import { Action, Book, BookRef, Field, Fields, Model, Point, Region } from "../model/gt_actions.js" */
/** @import { ShownBook } from "../model/books.js" */
/** @import { Picture } from "../model/rotate.js" */
/** @import { Part, Shared } from "../shelves.js" */
/** @import { Now } from "../model-view-layer/layer.js" */

// the longest side of a book's picture in the task, in its pixels
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";
const PICTURE = 640;
/** @type {readonly Field[]} */
const ALWAYS = ["title", "author"];

// the photo as the viewer shows it (a canvas of the image's size), through a book's corners into an upright picture
// as wide as its top and bottom edges and as tall as its sides, on average, at most PICTURE long; black off the photo
/**
 * @param {HTMLCanvasElement} photo
 * @param {readonly Point[]} corners
 * @returns {Picture}
 */
export function picture(photo, corners) {
  /** @type {(a: number, b: number) => number} */
  const side = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
  const w0 = Math.max(1, (side(0, 1) + side(3, 2)) / 2), h0 = Math.max(1, (side(0, 3) + side(1, 2)) / 2), s = Math.min(1, PICTURE / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s)), out = new Uint8ClampedArray(w * h * 4);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(photo.width, Math.ceil(Math.max(...xs))), y1 = Math.min(photo.height, Math.ceil(Math.max(...ys)));
  if (x1 <= x0 || y1 <= y0) return { width: w, height: h, data: out };
  // only the part of the photo under the box, shrunk as the picture is, read back
  const rw = Math.max(1, Math.round((x1 - x0) * s)), rh = Math.max(1, Math.round((y1 - y0) * s));
  const part = new OffscreenCanvas(rw, rh), ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (part.getContext("2d", { willReadFrequently: true }));
  ctx.drawImage(photo, x0, y0, x1 - x0, y1 - y0, 0, 0, rw, rh);
  const src = ctx.getImageData(0, 0, rw, rh).data, fx = rw / (x1 - x0), fy = rh / (y1 - y0);
  const M = homography([[0, 0], [w, 0], [w, h], [0, h]], corners), W = photo.width, H = photo.height;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + 0.5, Y = y + 0.5, d = M[6] * X + M[7] * Y + M[8];
    const px = (M[0] * X + M[1] * Y + M[2]) / d, py = (M[3] * X + M[4] * Y + M[5]) / d;
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const sx = Math.min(rw - 1, Math.floor((px - x0) * fx)), sy = Math.min(rh - 1, Math.floor((py - y0) * fy));
    if (sx < 0 || sy < 0) continue;
    const a = (sy * rw + sx) * 4, b = (y * w + x) * 4;
    out[b] = src[a]; out[b + 1] = src[a + 1]; out[b + 2] = src[a + 2];
  }
  return { width: w, height: h, data: out };
}

/**
 * @param {Part} shell
 * @param {Frozen<Shared>} shared
 */
export function mount(shell, { FIELD }) {
  const $ = shell.$, st = shell.state, w = shell.watched, here = { signal: shell.signal };
  const model = () => w.get().model, books = () => model()?.books ?? [];
  const truth = () => shell.makesTruth;
  const tagging = () => truth() && shell.tasks.tagging();
  /** @type {(a: Action) => Model | null} */
  const act = (a) => shell.gt.act(a);
  const library = w.memo(libraryMarked);
  // pending: the fields typed and not yet committed, {id, fields: {field: text}}; asked: the book whose title and author,
  // left as read, one Enter has asked to approve as they are; focusTo: the field the focus goes to once the book is drawn
  // again; opened: the optional fields the tagger opened on a book, "id:field"; quiet: the model a commit of the fields
  // typed made, which leaves the book's fields where they are
  /** @type {{ id: BookRef, fields: Fields } | null} */
  let pending = null, /** @type {BookRef | null} */ asked = null, /** @type {{ id: BookRef, field: Field } | null} */ focusTo = null, /** @type {Model | null} */ quiet = null;
  /** @type {Set<string>} */
  const opened = new Set();

  // the fields typed and not yet committed are one GT action, when they are: not one a key
  function commitTitle() {
    if (!pending) return;
    const { id, fields } = pending;
    pending = null;
    const b = bookById(books(), id), now = b && changedFields(b, fields);
    if (!now) return;
    // the field keeps the focus and the buttons their place while it is committed
    quiet = act({ type: "set-fields", book: id, fields: now });
  }
  // a book made the open one, framed in the view unless keepView: a title not yet approved is selected, to retype
  /**
   * @param {BookRef | null} id
   * @param {boolean} [keepView]
   */
  function show(id, keepView = false) {
    commitTitle();
    const b = bookById(books(), id);
    asked = null;
    const confirm = /** @type {HTMLElement | null} */ (document.querySelector(".bs-item .bs-confirm"));
    if (confirm && !confirm.hidden) confirm.hidden = true;
    w.set(opening(books(), id));
    if (b && !keepView) shell.viewer.frame(bounds(b), FRAMED);
  }
  // the next book still open along the shelves after the one with this id, round to the first
  /** @type {(afterId?: BookRef | null) => void} */
  const next = (afterId = w.get().ui.selected) => show(nextOpen(books(), afterId));
  /** @param {"right" | "wrong"} v */
  function verdict(v) {
    const id = w.get().ui.selected;
    if (id === null) return;
    if (v === "wrong") return remove(id);
    // the fields typed and not yet committed go with the approval; a book already right with nothing typed is passed by
    const b = bookById(books(), id), now = pending?.id === id ? changedFields(/** @type {Book} */ (b), pending.fields) : null;
    pending = null;
    if (b?.verdict !== "right" || now) act({ type: "approve", id, ...(now ? { fields: now } : {}) });
    next(id);
  }
  // a book taken off the photo and out of the walk: Not a book
  /** @param {BookRef} id */
  function remove(id) {
    const after = previousOf(books(), id), wasOpen = w.get().ui.selected === id;
    pending = pending?.id === id ? null : pending;
    commitTitle();
    if (!act({ type: "delete", book: id })) return;
    if (wasOpen) next(after);
  }
  // any part of the book's box on the screen
  /** @param {Book} b */
  function inView(b) {
    const v = /** @type {Element} */ ($("#scroller")).getBoundingClientRect(), r = /** @type {Element} */ ($("#base")).getBoundingClientRect();
    const xs = b.corners.map((p) => r.left + p[0] * st.zoom), ys = b.corners.map((p) => r.top + p[1] * st.zoom);
    return Math.max(...xs) > v.left && Math.min(...xs) < v.right && Math.max(...ys) > v.top && Math.min(...ys) < v.bottom;
  }

  // one task: every book, found or added, decided, and none left missed. The mode changes in place (req/shell/analysis/modes):
  // edit mode opens the walk where it is; view mode lets the book open go and lists the titles
  shell.tasks.list([{ key: "books", name: "Books", title: "Every book on the photo, each checked, the missed ones added" }], { submit, pick: () => { if (w.get().ui.selected === null) next(null); },
    // a book on the photo is the task's item, the view left where it is while the book is partly in it (req/shell/ground-truth/selection)
    itemsOf: (b) => (w.get().study.drawing || !bookById(books(), b.id) ? [] : [{ task: "books", item: b.id, done: !!b.verdict }]),
    go: (/** @type {TaskItem & { item: BookRef }} */ { item }) => { const b = bookById(books(), item); show(item, !!b && inView(b)); },
    current: () => ({ task: "books", item: w.get().ui.selected }),
    tagging: (on) => {
      if (!on) { commitTitle(); if (!truth()) w.set({ selected: null }); return; }
      const id = w.get().ui.selected;
      if (id !== null) show(id); else next(null);
    } });
  // Right pressed with the pointer takes the field's focus before its click lands: the title typed waits for that click,
  // and goes with the verdict as one GT action; let go anywhere else, it is committed as the field left is
  let rightDown = false;
  /** @type {(e: PointerEvent) => void} */
  const released = (e) => { if (!rightDown) return; rightDown = false; if (!/** @type {Element} */ (e.target).closest?.('.bs-item [data-do="right"]')) commitTitle(); };
  document.addEventListener("pointerup", released, here); document.addEventListener("pointercancel", released, here);

  // Back and Next: the book beside this one along the shelves, whatever its verdict
  /** @param {number} by */
  function step(by) {
    const id = stepFrom(books(), w.get().ui.selected, by);
    if (id !== null) show(id);
  }

  // another photo, or another model taken, starts the fields afresh
  w.watch("photo", (s) => s.page.image, () => { opened.clear(); focusTo = null; pending = null; asked = null; });
  w.watch("log", (s) => s.model, (m, was, s) => {
    if (s.why && !["act", "run", "open"].includes(s.why)) { pending = null; asked = null; }
    if (pending && !bookById(m?.books, pending.id)) pending = null;
  });
  // how far the task has come
  w.watch("counts", (s) => ({ ...progress(s.model), truth: truth() }), ({ decided, total, whole, state, truth: t }) => {
    if (!t) return;
    shell.tasks.count("books", decided, total, whole);
    shell.tasks.ready(whole, state);
  }, { same: w.shallow });
  // what the keys the shell gives the open book's buttons may press now
  w.watch("keys", (s) => (truth() ? { tagging: !!s.ui.tagging, book: s.ui.selected !== null, drawing: !!s.study.drawing } : { tagging: false, book: false, drawing: false }),
    (now) => shell.actions.report(now), { same: w.shallow });
  // the task's card: the book open, or the tools for the missed books; a commit of the fields typed leaves it as it is
  /** @type {Now | null} */
  let paintedIn = null;
  w.watch("card", (s) => ({ on: !!s.ui.tagging && truth(), id: s.ui.selected, book: bookById(s.model?.books, s.ui.selected), reading: s.ui.selected !== null && s.study.reading.includes(s.ui.selected),
    none: !!s.model?.noneMissed, library: !!s.model && library(s.model.books) }), (now, was, s) => {
    if (!truth()) return;
    if (was && s.model === quiet && now.id === was.id && now.on === was.on) return;
    quiet = null;
    card(s);
  }, { same: w.shallow });
  /** @param {Now} s */
  function card(s) {
    const row = shell.tasks.row("books")?.querySelector(".task-body");
    // the title being typed keeps its place while the book is drawn again
    const typing = document.activeElement?.closest?.(".bs-item input") ? { field: /** @type {HTMLInputElement} */ (document.activeElement).dataset.field, s: /** @type {HTMLInputElement} */ (document.activeElement).selectionStart, e: /** @type {HTMLInputElement} */ (document.activeElement).selectionEnd } : null;
    row?.replaceChildren();
    const now = shell.tasks.open(s.ui.tagging && truth() ? "books" : null);
    if (!now) return;
    const b = bookById(s.model?.books, s.ui.selected);
    const box = b ? item(b, s) : missedTools(!!s.model?.noneMissed);
    /** @type {Element} */ (now.querySelector(".task-body")).append(box);
    paintedIn = s;
    const to = focusTo?.id === s.ui.selected ? /** @type {HTMLInputElement | null} */ (box.querySelector(`input[data-field="${focusTo.field}"]`)) : null;
    if (to) { focusTo = null; to.focus({ preventScroll: true }); to.setSelectionRange(to.value.length, to.value.length); }
    // a title to retype takes the focus once the card shows (the watch below)
    else if (typing && !(b && s.study.selectFor === b.id)) { const f = /** @type {HTMLInputElement | null} */ (box.querySelector(`input[data-field="${typing.field}"]`)) ?? box.querySelector("input"); f?.focus({ preventScroll: true }); f?.setSelectionRange(typing.s, typing.e); }
  }
  // a book opened, its title not yet approved selected to retype once the card shows it: kept until a box still on the
  // page takes it, as the book may be drawn again before the next frame
  w.watch("retype", (s) => ({ id: s.ui.selected, retype: s.study.selectFor }), ({ id, retype }) => {
    if (id === null || retype !== id) return;
    requestAnimationFrame(() => {
      const t = /** @type {HTMLInputElement | null} */ (document.querySelector(".bs-item input")), s = w.get();
      if (t && s.study.selectFor === s.ui.selected && s.ui.selected === id) { w.set({ selectFor: null }); t.focus({ preventScroll: true }); t.select(); }
    });
  }, { same: w.shallow });
  // the open book's picture, which follows a corner being dragged
  w.watch("picture", (s) => { const b = bookById(s.shown?.books, s.ui.selected); return b && { id: b.id, corners: b.corners, turn: b.turn, regions: b.regions }; },
    (now, was, s) => { if (now && paintedIn !== s) repaint(); }, { same: w.shallow });

  // the book's picture in the task, drawn here from the photo the viewer shows, at the book's turn
  /**
   * @param {HTMLCanvasElement} cv
   * @param {ShownBook} b
   */
  function paint(cv, b) {
    if (!st.plain) { cv.hidden = true; return; }
    const up = rotate(picture(st.plain, b.corners), b.turn || 0), g = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
    if (cv.width !== up.width) cv.width = up.width;
    if (cv.height !== up.height) cv.height = up.height;
    g.putImageData(new ImageData(up.data, up.width, up.height), 0, 0);
    // where the reader read each field, in its colour, dark under light so it shows on any cover, its letter on its corner
    const lw = Math.max(2, Math.round(Math.max(cv.width, cv.height) / 160)), focused = /** @type {HTMLElement | null} */ (document.activeElement)?.dataset?.field;
    for (const [k, r] of /** @type {[Field, Region | undefined][]} */ (Object.entries(b.regions ?? {}))) {
      if (!FIELD[k] || !r) continue;
      const [x0, y0, x1, y1] = turned(r, b.turn || 0), X = x0 * cv.width, Y = y0 * cv.height, w = (x1 - x0) * cv.width, h = (y1 - y0) * cv.height;
      const thick = k === focused ? 2 : 1;
      g.lineWidth = lw * thick + 2; g.strokeStyle = "#000"; g.strokeRect(X, Y, w, h);
      g.lineWidth = lw * thick; g.strokeStyle = /** @type {string} */ (shell.look(`field-${k}`).colour); g.strokeRect(X, Y, w, h);
      const fs = Math.max(10, lw * 5);
      g.font = `bold ${fs}px sans-serif`; g.fillStyle = "#000"; g.fillRect(X, Y, fs * 0.9, fs * 1.1);
      g.fillStyle = /** @type {string} */ (shell.look(`field-${k}`).colour); g.fillText(FIELD[k].letter, X + fs * 0.12, Y + fs * 0.92);
    }
  }
  let painting = 0;
  const repaint = () => {
    cancelAnimationFrame(painting);
    painting = requestAnimationFrame(() => { const cv = /** @type {HTMLCanvasElement | null} */ (document.querySelector(".bs-item canvas")), s = w.get(), b = bookById(s.shown?.books, s.ui.selected); if (cv && b) paint(cv, b); });
  };
  // the title or the author typed, before it is committed too: only then does one Enter approve
  /** @type {(b: Book) => boolean} */
  const typedNow = (b) => ALWAYS.some((k) => b.typedFields?.[k] || (pending?.id === b.id && k in pending.fields));
  // the fields a book's task shows: Title and Author always, another once it holds text or the tagger opened it, and the
  // library mark on every book once any book of the photo carries one
  /** @type {(b: Book) => Field[]} */
  const shown = (b) => FIELDS.filter((k) => ALWAYS.includes(k) || b.fields?.[k] || (pending?.id === b.id && pending.fields[k])
    || opened.has(`${b.id}:${k}`) || (k === "library" && library(books())));
  /** @type {(b: Book, k: Field) => string | undefined} */
  const valueOf = (b, k) => (pending?.id === b.id && k in pending.fields ? pending.fields[k] : b.fields?.[k] ?? "");
  // two fields of a book trade their texts; two empty ones have nothing to trade
  /** @param {BookRef} id @param {Field} a @param {Field} b */
  function swap(id, a, b) {
    const { fields } = /** @type {Book} */ (bookById(books(), id));
    if (fields[a] || fields[b]) act({ type: "swap-fields", book: id, a, b });
  }
  // a field swapped with its neighbour below (+1) or above (-1), or only the text selected in it moved there
  /** @param {number} by */
  function moveField(by) {
    const el = /** @type {HTMLInputElement | null} */ (document.activeElement), b = bookById(books(), w.get().ui.selected);
    if (!b || !el?.matches?.(".bs-item input[data-field]")) return;
    const list = shown(b), k = /** @type {Field} */ (el.dataset.field), other = list[list.indexOf(k) + by];
    if (!other) return;
    const s = /** @type {number} */ (el.selectionStart), e = /** @type {number} */ (el.selectionEnd), v = el.value;
    commitTitle();
    const now = /** @type {Book} */ (bookById(books(), b.id));
    focusTo = { id: b.id, field: other };
    if (s < e && !(s === 0 && e === v.length)) {
      const there = now.fields?.[other] ?? "", moved = v.slice(s, e).trim(), rest = (v.slice(0, s) + " " + v.slice(e)).replace(/\s+/g, " ").trim();
      act({ type: "set-fields", book: b.id, fields: { [k]: rest, [other]: by > 0 ? [moved, there].filter(Boolean).join(" ") : [there, moved].filter(Boolean).join(" ") } });
    } else swap(b.id, k, other);
    // drawn again here, the focus moved with the field: the card's watch then leaves it
    quiet = model();
    card(w.get());
  }
  // the book on show: its picture, Flip, its text and the verdict
  /**
   * @param {Book} b
   * @param {Now} s
   * @returns {HTMLElement}
   */
  function item(b, s) {
    const box = /** @type {HTMLElement} */ (shell.template("bs-item").firstElementChild);
    paint(/** @type {HTMLCanvasElement} */ (box.querySelector("canvas")), bookById(s.shown?.books, b.id) ?? b);
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="flip"]')).onclick = () => { commitTitle(); act({ type: "flip", book: b.id }); };
    /** @type {HTMLElement} */ (box.querySelector(".bs-reading")).hidden = !s.study.reading.includes(b.id);
    /** @type {HTMLElement} */ (box.querySelector(".bs-confirm")).hidden = asked !== b.id;
    // a box per field shown, in its order, a swap between each two, and a small link for each field not shown
    const list = shown(b), rows = /** @type {Element} */ (box.querySelector(".bs-fields"));
    list.forEach((k, i) => {
      if (i) {
        const sw = Object.assign(document.createElement("button"), { type: "button", className: "bs-swap", tabIndex: -1, textContent: "⇅" }); sw.dataset.log = "swap-fields"; sw.dataset.help = `Swap ${FIELD[list[i - 1]].name} and ${FIELD[k].name} (Alt+↑ / Alt+↓)`;
        sw.onclick = () => { commitTitle(); swap(b.id, list[i - 1], k); };
        rows.append(sw);
      }
      const row = /** @type {HTMLElement} */ (shell.template("bs-field").firstElementChild);
      row.style.setProperty("--field", `var(--look-field-${k})`);
      /** @type {Element} */ (row.querySelector(".bs-chip")).textContent = FIELD[k].letter;
      const t = /** @type {HTMLInputElement} */ (row.querySelector("input"));
      Object.assign(t, { value: valueOf(b, k), placeholder: k === "title" ? "The title, as printed" : `${FIELD[k].name}, as printed` });
      t.dataset.field = k; t.dataset.log = `field.${k}`; t.setAttribute("aria-label", FIELD[k].name);
      t.oninput = () => { pending = { id: b.id, fields: { ...(pending?.id === b.id ? pending.fields : {}), [k]: t.value } }; asked = null; /** @type {HTMLElement} */ (box.querySelector(".bs-confirm")).hidden = true; };
      t.onblur = () => { if (!rightDown) commitTitle(); };
      t.onfocus = () => repaint();
      rows.append(row);
    });
    // redrawn whole: links, a click on which moves the keyboard to its field
    /** @type {Element} */ (box.querySelector(".bs-add")).replaceChildren(...FIELDS.filter((k) => !list.includes(k)).map((k) => {
      const a = Object.assign(document.createElement("a"), { textContent: `+ ${FIELD[k].name}`, tabIndex: -1 });
      a.dataset.open = k; a.dataset.log = `field.${k}.add`;
      a.onclick = () => { commitTitle(); opened.add(`${b.id}:${k}`); focusTo = { id: b.id, field: k }; quiet = model(); card(w.get()); };
      return a;
    }));
    for (const v of /** @type {const} */ (["right", "wrong"])) {
      const k = /** @type {HTMLButtonElement} */ (box.querySelector(`[data-do="${v}"]`));
      k.setAttribute("aria-pressed", String(b.verdict === v)); k.onclick = () => verdict(v);
      if (v === "right") k.onpointerdown = () => { rightDown = true; };
    }
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="next"]')).onclick = () => step(1);
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="back"]')).onclick = () => step(-1);
    return box;
  }
  /**
   * @param {boolean} noneMissed
   * @returns {HTMLElement}
   */
  function missedTools(noneMissed) {
    const box = /** @type {HTMLElement} */ (shell.template("bs-missed").firstElementChild);
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="none"]')).textContent = noneMissed ? "Done" : "None missed";
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="none"]')).disabled = noneMissed;
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="draw"]')).onclick = () => w.set({ drawing: Object.freeze([]) });
    /** @type {HTMLButtonElement} */ (box.querySelector('[data-do="none"]')).onclick = () => { commitTitle(); act({ type: "checked", kind: "missed", box: [0, 0, st.W, st.H] }); };
    return box;
  }
  function submit() {
    commitTitle();
    const kept = books().filter((b) => b.verdict === "right");
    /** @type {TruthCheck[]} */
    const items = [{ ok: true, text: `${kept.filter((b) => b.source === "found").length} books the finder proposed kept` },
      { ok: true, text: `${kept.filter((b) => b.source === "missed").length} missed books added` },
      ...(kept.some((b) => !b.fields?.title) ? [/** @type {TruthCheck} */ ({ ok: false, level: "warn", text: `${kept.filter((b) => !b.fields?.title).length} books with no title typed` })] : []),
      // a library's shelf: the books walked before its first mark was seen may lack theirs
      ...(kept.some((b) => b.fields?.library) && kept.some((b) => !b.fields?.library)
        ? [/** @type {TruthCheck} */ ({ ok: false, level: "warn", text: `${kept.filter((b) => b.fields?.library).length} books with a library mark, ${kept.filter((b) => !b.fields?.library).length} without` })] : [])];
    shell.submitTruth({ count: kept.length, items, empty: "No book marked right yet." });
  }

  // ---------- the keyboard (req/shelves/truth/keys, req/shell/image/keys) ----------
  // the shell presses the open book's buttons by the keys study.json gives them; Right's key, on a title still as
  // the reader read it, first asks for a second press
  shell.actions.handle({
    right: (phase, { control }) => {
      const b = bookById(books(), w.get().ui.selected);
      if (!b) return;
      if (!typedNow(b) && asked !== b.id) { asked = b.id; /** @type {HTMLElement} */ (document.querySelector(".bs-item .bs-confirm")).hidden = false; return; }
      /** @type {HTMLElement} */ (control).click();
    },
    down: () => moveField(1),
    up: () => moveField(-1),
  });

  return {
    // the photo alone, with no book
    blank: () => blank({ W: st.W, H: st.H }),
  };
}
