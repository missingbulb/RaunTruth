// The Bookshelf Reader's model edit layer: the open book's corners and the book being drawn, over the photo; the pointer
// dragging a corner or clicking a missed book's four; and a book's text edited in place on the photo. What it needs of
// the page, and what it adds for the others, is the page module's shared.
import { FIELDS } from "../ground-truth-tasks/gt_actions.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "edit.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell, bs) {
  const $ = shell.$, st = shell.state, here = { signal: shell.signal }, S = bs.state;
  const { FIELD, tagging, byId, cur, act, changed, commitTitle, draw, drawBoxes } = bs;
  // the current book's corners and the book being drawn are edit glyphs (req/shell/image/layers)
  const glyphs = () => shell.viewer.layer("bs-edit", "edit");
  const el = shell.svg;
  bs.drawEdit = () => {
    const e = glyphs();
    e.replaceChildren();
    if (S.curId && byId(S.curId) && tagging()) e.append(...cur().corners.map((p, i) => el("circle", { class: "bs-corner", cx: p[0], cy: p[1], r: 7 / st.zoom, "data-corner": i })));
    if (S.drawing?.pts.length) e.append(el("polyline", { class: "bs-book current", points: S.drawing.pts.map((p) => p.join(",")).join(" "), fill: "none", stroke: "#ffd400" }));
  };

  // ---------- a book's text edited in place on the photo, in edit mode (req/shelves/truth/menu) ----------
  // editing: the book whose text is open, {id, form}; Enter or leaving it commits what changed, as one set-fields
  let editing = null;
  function editText(id) {
    closeText(true);
    const b = byId(id);
    if (!b || !tagging()) return;
    commitTitle();
    // the task's own field gives up the focus it was to take
    S.selectFor = null;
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
    form.addEventListener("focusout", (e) => { if (!form.contains(e.relatedTarget)) closeText(true); });
    editing = { id, form };
    document.body.append(form);
    // over the book's middle, inside the window
    const xs = b.corners.map((q) => q[0]), ys = b.corners.map((q) => q[1]), r = $("#base").getBoundingClientRect();
    const box = { left: r.left + Math.min(...xs) * st.zoom, right: r.left + Math.max(...xs) * st.zoom, top: r.top + Math.min(...ys) * st.zoom, bottom: r.top + Math.max(...ys) * st.zoom };
    shell.popup(form, { anchor: box, side: "center" }).place();
    const first = form.querySelector("input");
    first.focus({ preventScroll: true }); first.select();
  }
  function closeText(commit) {
    if (!editing) return;
    const { id, form } = editing;
    editing = null;
    const fields = Object.fromEntries([...form.querySelectorAll("input")].map((t) => [t.dataset.field, t.value]));
    form.remove();
    const b = commit && byId(id), now = b && changed(b, fields);
    if (now) act({ type: "set-fields", book: id, fields: now });
  }
  // the view moving under it, it is committed where it stands
  $("#scroller").addEventListener("scroll", () => closeText(true), here);
  shell.signal.addEventListener("abort", () => closeText(false));

  // ---------- a missed book drawn by its four corners ----------
  function startDrawing() {
    S.drawing = { pts: [] };
    $("#scroller").classList.add("bs-drawing"); shell.hint("Click the book's four corners", endDrawing); draw();
  }
  function endDrawing() { S.drawing = null; $("#scroller").classList.remove("bs-drawing"); shell.hint(null); draw(); }
  function drew(pts) { endDrawing(); bs.added(pts); }

  // ---------- the pointer: dragging the current book's corners, drawing a missed one ----------
  const sc = $("#scroller"), at = (e) => shell.viewer.toImage(e);
  // a corner may go past the photo's edge, for a book the camera cut off, but no further than a photo's width
  const past = (v, n) => Math.round(Math.min(Math.max(v, -n), 2 * n) * 10) / 10;
  sc.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !S.opened) return;
    if (S.drawing) { e.preventDefault(); S.drawing.pts.push(at(e)); if (S.drawing.pts.length === 4) drew(S.drawing.pts); else draw(); return; }
    const k = e.target.closest?.(".bs-corner"), book = cur();
    if (!k || !book) return;
    e.preventDefault();
    S.drag = { id: book.id, corner: +k.dataset.corner, corners: book.corners.map((p) => [...p]) };
    shell.drag(sc, e, { move, drop, cancel: () => { S.drag = null; drawBoxes(); bs.repaint(); } });
  }, here);
  // the corner follows the pointer; the log holds nothing until it is dropped
  function move(e) {
    if (!S.drag) return;
    const [x, y] = at(e);
    S.drag.corners[S.drag.corner] = [past(x, st.W), past(y, st.H)];
    drawBoxes(); bs.repaint();
  }
  // one GT action; the reading follows the corners
  function drop() {
    if (!S.drag) return;
    const { id, corners } = S.drag;
    S.drag = null;
    if (act({ type: "move-corners", book: id, corners })) bs.reread(id); else { drawBoxes(); bs.repaint(); }
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.drawing) endDrawing(); }, here);

  Object.assign(bs, { editText, closeText, startDrawing });
  return {
    capturesPointer: () => !!S.drawing || S.drag !== null,
  };
}
