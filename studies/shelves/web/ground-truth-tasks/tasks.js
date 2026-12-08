// The Bookshelf Reader's ground-truth controls: one task, every book in the order they stand, then the missed ones,
// then Submit. The book open shows its picture, Flip, its fields and the verdict; with none open, the tools for the
// missed books. What it needs of the page, and what it adds for the others, is the page module's shared.
import { FIELDS, final } from "./gt_actions.js";
import { homography } from "./straighten.js";
import { rotate } from "../services/reading.js";

// the longest side of a book's picture in the task, in its pixels
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";
const PICTURE = 640;
const ALWAYS = ["title", "author"];
// a share of the book's crop at its first turn, (x0, y0, x1, y1), as the same share of it turned k quarter turns clockwise
function turned([x0, y0, x1, y1], k) {
  const to = [(x, y) => [x, y], (x, y) => [1 - y, x], (x, y) => [1 - x, 1 - y], (x, y) => [y, 1 - x]][((k % 4) + 4) % 4];
  const pts = [to(x0, y0), to(x1, y1)];
  return [Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])];
}

// the photo as the viewer shows it (a canvas of the image's size), through a book's corners into an upright picture
// as wide as its top and bottom edges and as tall as its sides, on average, at most PICTURE long; black off the photo
export function picture(photo, corners) {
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
  const part = new OffscreenCanvas(rw, rh), ctx = part.getContext("2d", { willReadFrequently: true });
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

export function mount(shell, bs) {
  const st = shell.state, here = { signal: shell.signal }, S = bs.state;
  const { FIELD, truth, tagging, byId, cur, readOf, act, commitTitle, draw, walk, show, next, verdict, flip } = bs;
  const noneMissed = () => !!shell.gt.model()?.noneMissed;
  // one task: every book, found or added, decided, and none left missed. The mode changes in place (req/shell/analysis/modes):
  // edit mode opens the walk where it is, with the old draft on offer; view mode lets the book open go and lists the titles
  shell.tasks.list([{ key: "books", name: "Books", title: "Every book on the photo, each checked, the missed ones added" }], { submit, pick: () => { if (!S.curId) next(null); else draw(); },
    // a book on the photo is the task's item, the view left where it is while the book is partly in it (req/shell/ground-truth/selection)
    itemsOf: (b) => (S.drawing || !byId(b.id) ? [] : [{ task: "books", item: b.id, done: !!b.verdict }]),
    go: ({ item }) => show(item, !!byId(item) && bs.inView(byId(item))),
    current: () => ({ task: "books", item: S.curId }),
    tagging: (on) => {
      if (!on) { commitTitle(); if (!truth()) S.curId = null; draw(); return; }
      if (shell.gt.model()) bs.legacy();
      if (S.curId) show(S.curId); else next();
    } });
  // Right pressed with the pointer takes the field's focus before its click lands: the title typed waits for that click,
  // and goes with the verdict as one GT action; let go anywhere else, it is committed as the field left is
  let rightDown = false;
  const released = (e) => { if (!rightDown) return; rightDown = false; if (!e.target.closest?.('.bs-item [data-do="right"]')) commitTitle(); };
  document.addEventListener("pointerup", released, here); document.addEventListener("pointercancel", released, here);

  const open = () => S.books.filter((b) => !b.verdict);
  // Back and Next: the book beside this one along the shelves, whatever its verdict
  function step(by) {
    const all = walk();
    if (!all.length) return;
    const at = S.curId ? all.findIndex((b) => b.id === S.curId) : by > 0 ? -1 : 0;
    show(all[(at + by + all.length) % all.length].id);
  }
  function tasks(rebuild = true) {
    if (!truth()) { shell.actions.report({ tagging: false, book: false, drawing: false }); return; }
    const all = S.books, decided = all.length - open().length, m = shell.gt.model(), whole = !!m && final(m);
    shell.tasks.count("books", decided, all.length, whole);
    if (rebuild) {
      const row = shell.tasks.row("books")?.querySelector(".task-body");
      // the title being typed keeps its place while the book is drawn again
      const typing = document.activeElement?.closest?.(".bs-item input") ? { field: document.activeElement.dataset.field, s: document.activeElement.selectionStart, e: document.activeElement.selectionEnd } : null;
      row?.replaceChildren();
      const now = shell.tasks.open(tagging() ? "books" : null);
      if (now) {
        const box = S.curId && byId(S.curId) ? item(cur()) : missedTools();
        now.querySelector(".task-body").append(box);
        const t = box.querySelector("input"), to = S.focusTo?.id === S.curId ? box.querySelector(`input[data-field="${S.focusTo.field}"]`) : null;
        // kept until a box still on the page takes it: the book may be drawn again before the next frame
        if (to) { S.focusTo = null; to.focus({ preventScroll: true }); to.setSelectionRange(to.value.length, to.value.length); }
        else if (t && S.selectFor === S.curId) requestAnimationFrame(() => { if (t.isConnected && S.selectFor === S.curId) { S.selectFor = null; t.focus({ preventScroll: true }); t.select(); } });
        else if (typing) { const f = box.querySelector(`input[data-field="${typing.field}"]`) ?? t; f?.focus({ preventScroll: true }); f?.setSelectionRange(typing.s, typing.e); }
      }
    }
    shell.tasks.ready(whole);
    shell.actions.report({ tagging: tagging(), book: !!S.curId, drawing: !!S.drawing });
  }
  // the book's picture in the task, drawn here from the photo the viewer shows, at the book's turn
  function paint(cv, b) {
    if (!st.plain) { cv.hidden = true; return; }
    const up = rotate(picture(st.plain, b.corners), b.turn || 0), g = cv.getContext("2d");
    cv.width = up.width; cv.height = up.height; g.putImageData(new ImageData(up.data, up.width, up.height), 0, 0);
    // where the reader read each field, in its colour, dark under light so it shows on any cover, its letter on its corner
    const lw = Math.max(2, Math.round(Math.max(cv.width, cv.height) / 160)), focused = document.activeElement?.dataset?.field;
    for (const [k, r] of Object.entries(b.regions ?? {})) {
      if (!FIELD[k] || !r) continue;
      const [x0, y0, x1, y1] = turned(r, b.turn || 0), X = x0 * cv.width, Y = y0 * cv.height, w = (x1 - x0) * cv.width, h = (y1 - y0) * cv.height;
      const thick = k === focused ? 2 : 1;
      g.lineWidth = lw * thick + 2; g.strokeStyle = "#000"; g.strokeRect(X, Y, w, h);
      g.lineWidth = lw * thick; g.strokeStyle = FIELD[k].colour; g.strokeRect(X, Y, w, h);
      const fs = Math.max(10, lw * 5);
      g.font = `bold ${fs}px sans-serif`; g.fillStyle = "#000"; g.fillRect(X, Y, fs * 0.9, fs * 1.1);
      g.fillStyle = FIELD[k].colour; g.fillText(FIELD[k].letter, X + fs * 0.12, Y + fs * 0.92);
    }
  }
  let painting = 0;
  const repaint = () => {
    cancelAnimationFrame(painting);
    painting = requestAnimationFrame(() => { const cv = document.querySelector(".bs-item canvas"), b = cur(); if (cv && b) paint(cv, b); });
  };
  // the title or the author typed, before it is committed too: only then does one Enter approve
  const typedNow = (b) => ALWAYS.some((k) => b.typedFields?.[k] || (S.pending?.id === b.id && k in S.pending.fields));
  // the fields a book's task shows: Title and Author always, another once it holds text or the tagger opened it, and the
  // library mark on every book once any book of the photo carries one
  const library = () => S.books.some((b) => b.fields?.library);
  const shown = (b) => FIELDS.filter((k) => ALWAYS.includes(k) || b.fields?.[k] || (S.pending?.id === b.id && S.pending.fields[k])
    || S.openedFields.has(`${b.id}:${k}`) || (k === "library" && library()));
  const valueOf = (b, k) => (S.pending?.id === b.id && k in S.pending.fields ? S.pending.fields[k] : b.fields?.[k] ?? "");
  // a field swapped with its neighbour below (+1) or above (-1), or only the text selected in it moved there
  function moveField(by) {
    const el = document.activeElement, b = cur();
    if (!b || !el?.matches?.(".bs-item input[data-field]")) return;
    const list = shown(b), k = el.dataset.field, other = list[list.indexOf(k) + by];
    if (!other) return;
    const s = el.selectionStart, e = el.selectionEnd, v = el.value;
    commitTitle();
    const now = byId(b.id);
    S.focusTo = { id: b.id, field: other };
    if (s < e && !(s === 0 && e === v.length)) {
      const there = now.fields?.[other] ?? "", moved = v.slice(s, e).trim(), rest = (v.slice(0, s) + " " + v.slice(e)).replace(/\s+/g, " ").trim();
      act({ type: "set-fields", book: b.id, fields: { [k]: rest, [other]: by > 0 ? [moved, there].filter(Boolean).join(" ") : [there, moved].filter(Boolean).join(" ") } });
    } else act({ type: "swap-fields", book: b.id, a: k, b: other });
    draw();
  }
  // the book on show: its picture, Flip, its text and the verdict
  function item(b) {
    const box = document.createElement("div"); box.className = "bs-item";
    box.innerHTML = `<div class="bs-tools"><a data-do="back">Back</a><a data-do="next">Next</a></div><canvas></canvas>
      <div class="bs-row"><button type="button" data-do="flip" data-help="Turn the picture upside down">Flip</button></div>
      <div class="bs-fields"></div><div class="bs-add"></div><p class="bs-reading dim" hidden>Reading again…</p>
      <p class="bs-confirm hint" role="status" hidden>Left as read: Enter again if it is exactly right</p>
      <div class="bs-verdicts"><button type="button" class="primary" data-do="right">Right</button><button type="button" data-do="wrong">Not a book</button></div>`;
    paint(box.querySelector("canvas"), b);
    box.querySelector('[data-do="flip"]').onclick = () => flip(b.id);
    box.querySelector(".bs-reading").hidden = !readOf(b.id).reading;
    box.querySelector(".bs-confirm").hidden = S.asked !== b.id;
    // a box per field shown, in its order, a swap between each two, and a small link for each field not shown
    const list = shown(b), rows = box.querySelector(".bs-fields");
    list.forEach((k, i) => {
      if (i) {
        const sw = Object.assign(document.createElement("button"), { type: "button", className: "bs-swap", tabIndex: -1, textContent: "⇅" }); sw.dataset.help = `Swap ${FIELD[list[i - 1]].name} and ${FIELD[k].name} (Alt+↑ / Alt+↓)`;
        sw.onclick = () => { commitTitle(); act({ type: "swap-fields", book: b.id, a: list[i - 1], b: k }); };
        rows.append(sw);
      }
      const row = document.createElement("label");
      row.className = "bs-field"; row.style.setProperty("--field", FIELD[k].colour);
      row.innerHTML = `<span class="bs-chip" aria-hidden="true"></span><input type="text" dir="auto">`;
      row.querySelector(".bs-chip").textContent = FIELD[k].letter;
      const t = row.querySelector("input");
      Object.assign(t, { value: valueOf(b, k), placeholder: k === "title" ? "The title, as printed" : `${FIELD[k].name}, as printed` });
      t.dataset.field = k; t.setAttribute("aria-label", FIELD[k].name);
      t.oninput = () => { S.pending = { id: b.id, fields: { ...(S.pending?.id === b.id ? S.pending.fields : {}), [k]: t.value } }; S.asked = null; box.querySelector(".bs-confirm").hidden = true; };
      t.onblur = () => { if (!rightDown) commitTitle(); };
      t.onfocus = () => repaint();
      rows.append(row);
    });
    box.querySelector(".bs-add").replaceChildren(...FIELDS.filter((k) => !list.includes(k)).map((k) => {
      const a = Object.assign(document.createElement("a"), { textContent: `+ ${FIELD[k].name}`, tabIndex: -1 });
      a.dataset.open = k;
      a.onclick = () => { commitTitle(); S.openedFields.add(`${b.id}:${k}`); S.focusTo = { id: b.id, field: k }; draw(); };
      return a;
    }));
    for (const v of ["right", "wrong"]) {
      const k = box.querySelector(`[data-do="${v}"]`);
      k.setAttribute("aria-pressed", String(b.verdict === v)); k.onclick = () => verdict(v);
      if (v === "right") k.onpointerdown = () => { rightDown = true; };
    }
    box.querySelector('[data-do="next"]').onclick = () => step(1);
    box.querySelector('[data-do="back"]').onclick = () => step(-1);
    return box;
  }
  function missedTools() {
    const box = document.createElement("div");
    box.innerHTML = `<p class="hint">Right-click the photo where a book was missed: Add a book here.</p>
      <div class="bs-verdicts"><button type="button" data-do="draw">Draw a book</button><button type="button" data-do="none">${noneMissed() ? "Done" : "None missed"}</button></div>`;
    box.querySelector('[data-do="draw"]').onclick = () => bs.startDrawing();
    box.querySelector('[data-do="none"]').onclick = () => { commitTitle(); act({ type: "none-missed", on: true }); };
    return box;
  }
  function submit() {
    commitTitle();
    const kept = S.books.filter((b) => b.verdict === "right");
    const items = [{ ok: true, text: `${S.books.filter((b) => b.source === "found" && b.verdict === "right").length} books the finder proposed kept` },
      { ok: true, text: `${S.books.filter((b) => b.source === "missed" && b.verdict === "right").length} missed books added` },
      ...(kept.some((b) => !b.fields?.title) ? [{ ok: false, level: "warning", text: `${kept.filter((b) => !b.fields?.title).length} books with no title typed` }] : []),
      // a library's shelf: the books walked before its first mark was seen may lack theirs
      ...(kept.some((b) => b.fields?.library) && kept.some((b) => !b.fields?.library)
        ? [{ ok: false, level: "warning", text: `${kept.filter((b) => b.fields?.library).length} books with a library mark, ${kept.filter((b) => !b.fields?.library).length} without` }] : [])];
    shell.submitTruth({ count: kept.length, items, empty: "No book marked right yet." });
  }

  // ---------- the keyboard (req/shelves/truth/keys, req/shell/image/keys) ----------
  // the shell presses the open book's buttons by the keys study.json gives them; Right's key, on a title still as
  // the reader read it, first asks for a second press
  shell.actions.handle({
    right: (phase, { control }) => {
      const b = cur();
      if (!b) return;
      if (!typedNow(b) && S.asked !== b.id) { S.asked = b.id; document.querySelector(".bs-item .bs-confirm").hidden = false; return; }
      control.click();
    },
    down: () => moveField(1),
    up: () => moveField(-1),
  });

  Object.assign(bs, { tasks, repaint });
  return {
    blank: () => bs.blankDoc(),
  };
}
