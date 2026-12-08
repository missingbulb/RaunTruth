// The Bookshelf Reader's model view layer: each book's outline on the photo, its text over it, the book framed in the view,
// the book under a point, a click opening it and a double-click its text, and the curated ground truth's final results.
// What it needs of the page, and what it adds for the others, is the page module's shared.
import { lines as textOf, placement, backing } from "./book_text.js";
import { joined, pictured, shape } from "../ground-truth-tasks/gt_actions.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

function inside([x, y], poly) {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) yes = !yes;
  }
  return yes;
}

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell, bs) {
  const $ = shell.$, st = shell.state, S = bs.state;
  const { truth, tagging, live } = bs;
  const at = (e) => shell.viewer.toImage(e);
  // the books' outlines are the model (req/shell/image/layers)
  const layer = () => shell.viewer.layer("bs", "model");
  const el = shell.svg;
  bs.drawModel = () => {
    const g = layer(), pts = (b) => b.corners.map((p) => p.join(",")).join(" ");
    g.replaceChildren(...S.books.map((b) => {
      b = live(b);
      const k = el("g", { class: `bs-book ${b.view}${b.id === S.curId && (tagging() || !truth()) ? " current" : ""}${b.verdict ? " done" : ""}` });
      k.append(el("polygon", { class: "under", points: pts(b) }), el("polygon", { class: "over", points: pts(b) }));
      const t = bookText(b);
      if (t) k.append(t);
      return k;
    }));
    fitText(g);
  };

  // each book's text over it (req/shelves/books/text): its lines on a backing, along the book as its text runs, in the
  // backing and ink picked once for the photo against its own colours
  let tint = null, tintOf;
  function tinted() {
    const im = st.plain ?? null;
    if (tint && tintOf === im) return tint;
    let data = new Uint8ClampedArray(0);
    if (im) {
      const c = new OffscreenCanvas(64, 64), g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(im, 0, 0, 64, 64);
      data = g.getImageData(0, 0, 64, 64).data;
    }
    tintOf = im;
    return (tint = backing(data));
  }
  function bookText(b) {
    const texts = textOf(b);
    if (!texts.length) return null;
    const p = placement(b.corners, b.turn, texts), { back, ink } = tinted();
    const g = el("g", { class: "bs-label", transform: `translate(${p.at[0]} ${p.at[1]}) rotate(${p.angle})` });
    g.append(el("rect", { x: -p.width / 2, y: -p.height / 2, width: p.width, height: p.height, rx: p.size * 0.2, fill: back }));
    p.lines.forEach((line, i) => {
      const t = el("text", { y: (i - (p.lines.length - 1) / 2) * p.step, "font-size": p.size, fill: ink, ...(i ? {} : { class: "first" }), "data-room": p.width - p.size * 0.3 });
      t.textContent = line;
      g.append(t);
    });
    return g;
  }
  // a line longer than its backing, the font's letters wider than the layout took them to be, pressed to fit it
  const lengths = new Map();
  function fitText(g) {
    for (const t of g.querySelectorAll(".bs-label text")) {
      const key = `${t.getAttribute("font-size")}|${t.getAttribute("class")}|${t.textContent}`;
      // a layer not shown has no length to measure: measured once it is
      if (!lengths.has(key)) { const n = t.getComputedTextLength(); if (n > 0) lengths.set(key, n); }
      const room = +t.dataset.room;
      if (lengths.get(key) > room) { t.setAttribute("textLength", room); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
    }
  }

  // the book framed in the view, filling most of it
  bs.focus = (b) => {
    const xs = b.corners.map((p) => p[0]), ys = b.corners.map((p) => p[1]);
    shell.viewer.frame([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], 0.7);
  };
  // any part of the book's box on the screen
  function inView(b) {
    const v = $("#scroller").getBoundingClientRect(), r = $("#base").getBoundingClientRect();
    const xs = b.corners.map((p) => r.left + p[0] * st.zoom), ys = b.corners.map((p) => r.top + p[1] * st.zoom);
    return Math.max(...xs) > v.left && Math.min(...xs) < v.right && Math.max(...ys) > v.top && Math.min(...ys) < v.bottom;
  }
  bs.inView = inView;

  // the book under a point: of several, the last drawn
  bs.bookAt = (p) => S.books.findLast((b) => inside(p, b.corners)) || null;

  return {
    // a curated ground truth's final results (req/shell/ground-truth/view): the books a person approved, as the work
    // the shell hands with the document says (in a file of before, as each book says itself); every book where nothing
    // says which were. Each is boxed, with none of the task's marks
    showTruth(doc) {
      const approved = doc.work && new Set(doc.work.approved);
      const right = (b) => ("checked" in b || "verdict" in b ? (b.checked ?? b.verdict === "right") === true : !approved || approved.has(b.id));
      S.books = (doc.books || []).filter((b) => right(b) && Array.isArray(b.corners)).map((b, i) => { const as = pictured(b); return { id: b.id ?? i + 1, view: shape(as.corners), ...b, ...as, text: b.text ?? joined(b.fields ?? {}) }; });
      S.curId = null; bs.draw();
      const titled = S.books.filter((b) => b.text).length;
      return `${S.books.length} book${S.books.length === 1 ? "" : "s"}, ${titled} with a title`;
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { S.books = []; S.curId = null; bs.draw(); },
    pickAt(e) { return bs.bookAt(at(e)); },
    // in view mode a book clicked on the photo is the one shown; annotating, the shell opens it in the task
    pick(b) { if (!b || S.drawing || truth()) return; S.curId = b.id; bs.draw(); },
    // a book double-clicked in edit mode, opened in the task as a click opens it, opens its text in place
    open(b) { if (b && tagging() && !S.drawing) bs.editText(b.id); },
    zoomed: () => { bs.closeText(true); bs.drawBoxes(); },
  };
}
