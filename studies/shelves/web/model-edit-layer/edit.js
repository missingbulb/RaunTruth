// The Bookshelf Reader's model edit layer: the open book's corners and the book being drawn, over the photo; the pointer
// dragging a corner, shown as a preview while it moves (req/shell/study/drag-preview), or clicking a missed book's four;
// and a book's text edited in place on the photo.
import { FIELDS, run, nextAdded, clockwise } from "../model/gt_actions.js";
import { bookById, changedFields, opening, bounds, FRAMED } from "../model/books.js";
/** @import { Frozen } from "../../../../web/study/study_contract.d.ts" */
/** @import { Book, BookRef, Model, Point } from "../model/gt_actions.js" */
/** @import { Part, Shared } from "../shelves.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "edit.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
/**
 * @param {Part} shell
 * @param {Frozen<Shared>} shared
 */
export function mount(shell, { FIELD }) {
  const $ = shell.$, st = shell.state, w = shell.watched, here = { signal: shell.signal }, el = shell.svg;
  const model = () => w.get().model, books = () => model()?.books ?? [];
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  // the current book's corners and the book being drawn are edit glyphs (req/shell/image/layers)
  const glyphs = () => shell.viewer.layer("bs-edit", "edit");

  // the open book's corners, where a drag has them, while the tagger tags: another book's drawn anew, a dragged one's moved
  /** @type {SVGGElement | null} */
  let handles = null, /** @type {BookRef | null} */ of = null;
  w.watch("handles", (s) => ({ book: s.ui.tagging && shell.makesTruth ? bookById(s.shown?.books, s.ui.selected) : null, zoom: s.ui.zoom }), ({ book, zoom }) => {
    if (!book) { handles?.remove(); handles = of = null; return; }
    const r = 7 / zoom, /** @type {(c: Element, k: string, v: number) => void} */ put = (c, k, v) => { if (c.getAttribute(k) !== String(v)) c.setAttribute(k, String(v)); };
    if (handles?.isConnected && of === book.id) {
      book.corners.forEach((p, i) => { const c = /** @type {SVGGElement} */ (handles).children[i]; put(c, "cx", p[0]); put(c, "cy", p[1]); put(c, "r", r); });
      return;
    }
    if (!handles?.isConnected) { handles = el("g", {}); glyphs().prepend(handles); }
    of = book.id;
    handles.replaceChildren(...book.corners.map((p, i) => el("circle", { class: "bs-corner", cx: p[0], cy: p[1], r, "data-corner": i })));
  }, { same: w.shallow });

  // ---------- a missed book drawn by its four corners ----------
  /** @type {SVGPolylineElement | null} */
  let line = null;
  w.watch("drawing", (s) => s.study.drawing, (pts, was) => {
    line?.remove(); line = null;
    if (pts?.length) glyphs().append(line = el("polyline", { class: "bs-book current", points: pts.map((p) => p.join(",")).join(" "), fill: "none" }));
    if (pts && !was) { /** @type {HTMLElement} */ ($("#scroller")).classList.add("bs-drawing"); shell.hint("Click the book's four corners", () => w.set({ drawing: null })); }
    else if (!pts && was) { /** @type {HTMLElement} */ ($("#scroller")).classList.remove("bs-drawing"); shell.hint(null); }
  });
  // a book the finder missed: one more book on the photo, open now, and read
  /** @param {readonly Point[]} corners */
  function added(corners) {
    const m = model();
    if (!m) return;
    const id = nextAdded(m);
    if (!shell.gt.act({ type: "add", book: id, corners: clockwise(corners) })) return;
    w.set(opening(books(), id));
    shell.viewer.frame(bounds(/** @type {Book} */ (bookById(books(), id))), FRAMED);
  }

  // ---------- a book's text edited in place on the photo, in edit mode (req/shelves/truth/menu) ----------
  // editing: the book whose text is open, {id, form}; Enter or leaving it commits what changed, as one set-fields
  /** @type {{ id: BookRef, form: HTMLDivElement } | null} */
  let editing = null;
  w.watch("text", (s) => s.study.editing, (id) => {
    if (editing && editing.id !== id) closeText(id !== null);
    if (id === null || editing) return;
    const b = bookById(w.get().model?.books, id);
    if (!b || !tagging()) { w.set({ editing: null }); return; }
    const form = document.createElement("div");
    form.className = "bs-text-edit";
    for (const k of FIELDS.filter((k) => k === "title" || b.fields?.[k])) {
      const t = Object.assign(document.createElement("input"), { type: "text", dir: "auto", value: b.fields?.[k] ?? (k === "title" ? b.text ?? "" : "") });
      t.dataset.field = k; t.setAttribute("aria-label", FIELD[k].name);
      form.append(t);
    }
    form.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); closeText(true); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeText(false); }
    });
    form.addEventListener("focusout", (e) => { if (!form.contains(/** @type {Node | null} */ (e.relatedTarget))) closeText(true); });
    editing = { id, form };
    document.body.append(form);
    // over the book's middle, inside the window
    const xs = b.corners.map((q) => q[0]), ys = b.corners.map((q) => q[1]), r = /** @type {Element} */ ($("#base")).getBoundingClientRect();
    const box = { left: r.left + Math.min(...xs) * st.zoom, right: r.left + Math.max(...xs) * st.zoom, top: r.top + Math.min(...ys) * st.zoom, bottom: r.top + Math.max(...ys) * st.zoom };
    shell.popup(form, { anchor: box, side: "center" }).place();
    const first = /** @type {HTMLInputElement} */ (form.querySelector("input"));
    first.focus({ preventScroll: true }); first.select();
  });
  /** @param {boolean} commit */
  function closeText(commit) {
    if (!editing) return;
    const { id, form } = editing;
    editing = null;
    const fields = Object.fromEntries([...form.querySelectorAll("input")].map((t) => [/** @type {string} */ (t.dataset.field), t.value]));
    form.remove();
    const b = commit && bookById(books(), id), now = b && changedFields(b, fields);
    if (now) shell.gt.act({ type: "set-fields", book: id, fields: now });
    if (!shell.signal.aborted && w.get().study.editing === id) w.set({ editing: null });
  }
  // the view moving under it, or zoomed, it is committed where it stands
  /** @type {HTMLElement} */ ($("#scroller")).addEventListener("scroll", () => closeText(true), here);
  w.watch("zoom", (s) => s.ui.zoom, () => closeText(true));
  shell.signal.addEventListener("abort", () => closeText(false));

  // ---------- the pointer: dragging the current book's corners, drawing a missed one ----------
  const sc = /** @type {HTMLElement} */ ($("#scroller")), /** @type {(e: MouseEvent) => Point} */ at = (e) => shell.viewer.toImage(e);
  // a corner may go past the photo's edge, for a book the camera cut off, but no further than a photo's width
  /** @type {(v: number, n: number) => number} */
  const past = (v, n) => Math.round(Math.min(Math.max(v, -n), 2 * n) * 10) / 10;
  // the corner being dragged: {base: the model it is dragged on, id, corner, corners}
  /** @type {{ base: Model | null, id: BookRef, corner: number, corners: Point[] } | null} */
  let drag = null;
  sc.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !shell.page.get("image")) return;
    const pts = w.get().study.drawing;
    if (pts) {
      e.preventDefault();
      const now = Object.freeze([...pts, at(e)]);
      if (now.length < 4) return w.set({ drawing: now });
      w.set({ drawing: null });
      return added(now);
    }
    const k = /** @type {SVGCircleElement | null | undefined} */ (/** @type {Element} */ (e.target).closest?.(".bs-corner")), base = model(), book = bookById(base?.books, w.get().ui.selected);
    if (!k || !book) return;
    e.preventDefault();
    drag = { base, id: book.id, corner: +/** @type {string} */ (k.dataset.corner), corners: book.corners };
    shell.drag(sc, e, { move, drop, cancel: () => { drag = null; w.set({ preview: null }); } });
  }, here);
  // the corner follows the pointer, the books drawn as the drop would leave them; the log holds nothing until it is dropped
  /** @param {PointerEvent} e */
  function move(e) {
    if (!drag) return;
    const [x, y] = at(e);
    drag.corners = drag.corners.map((p, i) => (i === /** @type {NonNullable<typeof drag>} */ (drag).corner ? [past(x, st.W), past(y, st.H)] : p));
    const shown = run(/** @type {Model} */ (drag.base), { type: "move-corners", book: drag.id, corners: drag.corners });
    w.set({ preview: shown.skip ? null : shown });
  }
  // one GT action, which the page reads the book again after
  function drop() {
    if (!drag) return;
    const { id, corners } = drag;
    drag = null;
    if (!shell.gt.act({ type: "move-corners", book: id, corners })) w.set({ preview: null });
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && w.get().study.drawing) w.set({ drawing: null }); }, here);

  return {
    capturesPointer: () => !!w.get().study.drawing || drag !== null,
  };
}
