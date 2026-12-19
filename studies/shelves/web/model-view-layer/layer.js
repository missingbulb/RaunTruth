// The Bookshelf Reader's model view layer: each book's outline on the photo, its text over it, each drawn alone as it
// enters, changes or leaves; the book open marked; the book under a point, a click opening it and a double-click its
// text, and the curated ground truth's final results.
import { lines as textOf, placement, backing } from "./book_text.js";
import { bookAt, shownBooks, approvedOf } from "../model/books.js";
/** @import { Snapshot } from "../../../../web/study/study_contract.d.ts" */
/** @import { Action, BookRef, Doc, Model } from "../model/gt_actions.js" */
/** @import { ShownBook } from "../model/books.js" */
/** @import { Part, ShelvesKeys, ShelvesView } from "../shelves.js" */
/** @typedef {Snapshot<ShelvesView, Model, Action, ShelvesKeys>} Now */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
/** @param {Part} shell */
export function mount(shell) {
  const st = shell.state, w = shell.watched, el = shell.svg;
  /** @type {(e: MouseEvent) => number[]} */
  const at = (e) => shell.viewer.toImage(e);
  const truth = () => shell.makesTruth;
  const tagging = () => truth() && shell.tasks.tagging();
  // the books on view: a curated file's, else the model's as it shows now, a corner being dragged where the drag has it
  /** @type {(s: Now) => readonly ShownBook[]} */
  const books = (s) => shownBooks(s.study.truth, s.shown);
  // the book open is marked while the tagger tags, and in view mode
  /** @type {(s: Now) => BookRef | null} */
  const marked = (s) => (s.ui.tagging || !truth() ? s.ui.selected : null);

  // the books' outlines are the model (req/shell/image/layers)
  const layer = () => shell.viewer.layer("bs", "model");
  /** @type {(b: ShownBook) => string} */
  const pts = (b) => b.corners.map((p) => p.join(",")).join(" ");
  /**
   * @param {ShownBook} b
   * @param {BookRef | null} current
   * @returns {SVGGElement}
   */
  function book(b, current) {
    const k = el("g", { class: `bs-book ${b.view}${b.id === current ? " current" : ""}${b.verdict ? " done" : ""}` });
    k.append(el("polygon", { class: "under", points: pts(b) }), el("polygon", { class: "over", points: pts(b) }));
    const t = bookText(b);
    if (t) k.append(t);
    return k;
  }
  // each book its group, in the books' order; a layer the viewer made anew (another photo) is drawn whole
  /** @type {Map<BookRef | null, SVGGElement>} */
  const drawn = new Map();
  /** @type {SVGGElement | null} */
  let into = null, /** @type {[ShownBook, number][]} */ entering = [], /** @type {BookRef | null} */ current = null;
  w.watchEach("books", books, (b) => b.id, {
    enter: (b, i) => entering.push([b, i]),
    // a book drawn again is the same group, changed where it differs (req/shell/rendering/no-rebuild)
    update: (b) => { const was = drawn.get(b.id); if (!was) return; const k = book(b, current); was.setAttribute("class", /** @type {string} */ (k.getAttribute("class"))); shell.replaceChanged(was, ...k.childNodes); },
    exit: (b) => { drawn.get(b.id)?.remove(); drawn.delete(b.id); },
    done: (items) => {
      if (!into?.isConnected && !items.length) { into = null; drawn.clear(); entering = []; return; }
      const g = into?.isConnected ? into : layer();
      if (g !== into) {
        into = g; drawn.clear();
        shell.redraw(g, ...items.map((b) => book(b, current)));
        // the groups that stand: a redraw keeps the ones already on the page
        items.forEach((b, i) => drawn.set(b.id, /** @type {SVGGElement} */ (g.children[i])));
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
  /** @type {import("./book_text.js").Backing | null} */
  let tint = null, /** @type {HTMLCanvasElement | null | undefined} */ tintOf;
  function tinted() {
    const im = st.plain ?? null;
    if (tint && tintOf === im) return tint;
    let data = new Uint8ClampedArray(0);
    if (im) {
      const c = new OffscreenCanvas(64, 64), g = /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: true }));
      g.drawImage(im, 0, 0, 64, 64);
      data = g.getImageData(0, 0, 64, 64).data;
    }
    tintOf = im;
    return (tint = backing(data));
  }
  /**
   * @param {ShownBook} b
   * @returns {SVGGElement | null}
   */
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
  /** @type {Map<string, number>} */
  const lengths = new Map();
  /** @type {SVGTextElement | null} */
  let probe = null;
  /** @param {SVGTextElement} t */
  function fit(t) {
    const key = `${t.getAttribute("font-size")}|${t.getAttribute("class")}|${t.textContent}`;
    if (!lengths.has(key)) {
      if (!probe?.isConnected) probe = /** @type {SVGTextElement | null} */ (document.querySelector("#bs-measure text"));
      if (!probe) {
        const box = el("svg", { id: "bs-measure", "aria-hidden": "true", style: "position: absolute; width: 0; height: 0; overflow: hidden; visibility: hidden" });
        const g = el("g", { class: "bs-label" });
        probe = el("text");
        g.append(probe); box.append(g); document.body.append(box);
      }
      probe.setAttribute("font-size", /** @type {string} */ (t.getAttribute("font-size")));
      probe.setAttribute("class", t.getAttribute("class") ?? "");
      probe.textContent = t.textContent;
      const n = probe.getComputedTextLength();
      if (n > 0) lengths.set(key, n);
    }
    const room = +/** @type {string} */ (t.dataset.room);
    if ((lengths.get(key) ?? NaN) > room) { t.setAttribute("textLength", String(room)); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
  }

  // the Model menu's Book text (req/shelves/books/text-toggle): off, the outlines alone
  const textShown = () => shell.$("#overlay")?.classList.toggle("bs-no-text", !(/** @type {HTMLInputElement | null} */ (shell.$("#bs-show-text"))?.checked ?? true));
  textShown();
  shell.$("#bs-show-text")?.addEventListener("input", textShown, { signal: shell.signal });

  return {
    // a curated ground truth's final results (req/shell/ground-truth/view): the books a person approved, each boxed, with
    // none of the task's marks
    /** @param {Doc} doc */
    showTruth(doc) {
      const shown = Object.freeze(approvedOf(doc));
      w.set({ truth: shown, selected: null });
      const titled = shown.filter((b) => b.text).length;
      return `${shown.length} book${shown.length === 1 ? "" : "s"}, ${titled} with a title`;
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { w.set({ truth: null, selected: null }); },
    /** @param {MouseEvent} e */
    pickAt(e) { return bookAt(books(w.get()), at(e)); },
    // in view mode a book clicked on the photo is the one shown; annotating, the shell opens it in the task
    /** @param {ShownBook | null} b */
    pick(b) { if (!b || w.get().study.drawing || truth()) return; w.set({ selected: b.id }); },
    // a book double-clicked in edit mode, opened in the task as a click opens it, opens its text in place
    /** @param {ShownBook} b */
    open(b) { if (b && tagging() && !w.get().study.drawing) w.set({ editing: b.id, selectFor: null }); },
  };
}
