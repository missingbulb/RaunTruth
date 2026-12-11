// The Bookshelf Reader's model view layer: each book's outline on the photo, its text over it, each drawn alone as it
// enters, changes or leaves; the book open marked; the book under a point, a click opening it and a double-click its
// text, and the curated ground truth's final results.
import { lines as textOf, placement, backing } from "./book_text.js";
import { bookAt, shownBooks, approvedOf } from "../model/books.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell) {
  const st = shell.state, w = shell.watched, el = shell.svg;
  const at = (e) => shell.viewer.toImage(e);
  const truth = () => shell.makesTruth;
  const tagging = () => truth() && shell.tasks.tagging();
  // the books on view: a curated file's, else the model's as it shows now, a corner being dragged where the drag has it
  const books = (s) => shownBooks(s.study.truth, s.shown);
  // the book open is marked while the tagger tags, and in view mode
  const marked = (s) => (s.ui.tagging || !truth() ? s.ui.selected : null);

  // the books' outlines are the model (req/shell/image/layers)
  const layer = () => shell.viewer.layer("bs", "model");
  const pts = (b) => b.corners.map((p) => p.join(",")).join(" ");
  function book(b, current) {
    const k = el("g", { class: `bs-book ${b.view}${b.id === current ? " current" : ""}${b.verdict ? " done" : ""}` });
    k.append(el("polygon", { class: "under", points: pts(b) }), el("polygon", { class: "over", points: pts(b) }));
    const t = bookText(b);
    if (t) k.append(t);
    return k;
  }
  // each book its group, in the books' order; a layer the viewer made anew (another photo) is drawn whole
  const drawn = new Map();
  let into = null, entering = [], current = null;
  w.watchEach("books", books, (b) => b.id, {
    enter: (b, i) => entering.push([b, i]),
    update: (b) => { const was = drawn.get(b.id); if (!was) return; const k = book(b, current); was.replaceWith(k); drawn.set(b.id, k); },
    exit: (b) => { drawn.get(b.id)?.remove(); drawn.delete(b.id); },
    done: (items) => {
      if (!into?.isConnected && !items.length) { into = null; drawn.clear(); entering = []; return; }
      const g = into?.isConnected ? into : layer();
      if (g !== into) {
        into = g; drawn.clear();
        g.replaceChildren(...items.map((b) => { const k = book(b, current); drawn.set(b.id, k); return k; }));
      } else for (const [b, i] of entering) { const k = book(b, current); drawn.set(b.id, k); g.insertBefore(k, g.children[i] ?? null); }
      entering = [];
    },
  });
  w.watch("current", marked, (id) => {
    drawn.get(current)?.classList.remove("current");
    current = id;
    drawn.get(id)?.classList.add("current");
  });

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
      fit(t);
      g.append(t);
    });
    return g;
  }
  // a line longer than its backing, the font's letters wider than the layout took them to be, pressed to fit it before
  // its book is drawn: each size, weight and text measured once, in a text of the labels' style the page never shows
  const lengths = new Map();
  let probe = null;
  function fit(t) {
    const key = `${t.getAttribute("font-size")}|${t.getAttribute("class")}|${t.textContent}`;
    if (!lengths.has(key)) {
      if (!probe?.isConnected) probe = document.querySelector("#bs-measure text");
      if (!probe) {
        const box = el("svg", { id: "bs-measure", "aria-hidden": "true", style: "position: absolute; width: 0; height: 0; overflow: hidden; visibility: hidden" });
        const g = el("g", { class: "bs-label" });
        probe = el("text");
        g.append(probe); box.append(g); document.body.append(box);
      }
      probe.setAttribute("font-size", t.getAttribute("font-size"));
      probe.setAttribute("class", t.getAttribute("class") ?? "");
      probe.textContent = t.textContent;
      const n = probe.getComputedTextLength();
      if (n > 0) lengths.set(key, n);
    }
    const room = +t.dataset.room;
    if (lengths.get(key) > room) { t.setAttribute("textLength", room); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
  }

  return {
    // a curated ground truth's final results (req/shell/ground-truth/view): the books a person approved, each boxed, with
    // none of the task's marks
    showTruth(doc) {
      const shown = Object.freeze(approvedOf(doc));
      w.set({ truth: shown, selected: null });
      const titled = shown.filter((b) => b.text).length;
      return `${shown.length} book${shown.length === 1 ? "" : "s"}, ${titled} with a title`;
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { w.set({ truth: null, selected: null }); },
    pickAt(e) { return bookAt(books(w.get()), at(e)); },
    // in view mode a book clicked on the photo is the one shown; annotating, the shell opens it in the task
    pick(b) { if (!b || w.get().study.drawing || truth()) return; w.set({ selected: b.id }); },
    // a book double-clicked in edit mode, opened in the task as a click opens it, opens its text in place
    open(b) { if (b && tagging() && !w.get().study.drawing) w.set({ editing: b.id, selectFor: null }); },
  };
}
