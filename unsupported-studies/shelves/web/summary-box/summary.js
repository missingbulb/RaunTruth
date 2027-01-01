// The Bookshelf Reader's summary: the titles, what the summary counts and the matcher is sent, every book of the photo,
// in view and edit mode alike, each row drawn alone as its book enters, changes or leaves, and the matcher's file.
import { bookById, shownBooks, tally, bounds, opening, FRAMED } from "../model/books.js";
import { sureOf } from "../model/gt_actions.js";
/** @import { BookRef } from "../model/gt_actions.js" */
/** @import { ShownBook } from "../model/books.js" */
/** @import { Part } from "../shelves.js" */
/** @import { Now } from "../model-view-layer/layer.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";
/** @param {Part} shell */
export function mount(shell) {
  const $ = shell.$, st = shell.state, w = shell.watched;
  const truth = () => shell.makesTruth;
  // the books listed: a curated file's while one is shown, else the model's, which a drag changes only once dropped
  /** @type {(s: Now) => readonly ShownBook[]} */
  const books = (s) => shownBooks(s.study.truth, s.model);

  w.watch("count", (s) => ({ books: books(s), found: !!s.result && (!!s.read || s.study.found), truth: truth() }), ({ books: shown, found, truth: t }) => {
    const n = tally(shown);
    shell.put(/** @type {HTMLElement} */ ($("#bs-count")), { textContent: found ? `${n.books} book${n.books === 1 ? "" : "s"}: ${n.spines} spines, ${n.covers} covers.` : "" });
    // the matcher's file is the finder's, not the ground truth's
    shell.put(/** @type {HTMLButtonElement} */ ($("#bs-export")), { disabled: t || !shown.length });
    // the summary as the shell's Download Summary saves it (req/shell/summary/download): the counts, then each book's text
    shell.summary.set(found ? { over: "the whole photo", rows: [
      { measurement: "Books", unit: "count", value: n.books },
      { measurement: "Spines", unit: "count", value: n.spines },
      { measurement: "Covers", unit: "count", value: n.covers },
      ...shown.map((b, i) => ({ measurement: `Book ${i + 1} (${b.view})`, unit: "text", value: b.text ?? "" }))] } : null);
  }, { same: w.shallow });

  // a book's row: its text, numbered by its place in the list
  /** @type {Map<BookRef | null, HTMLLIElement>} */
  const rows = new Map();
  /** @type {BookRef | null} */
  let current = null;
  // how sure the reader was of a book, said only to a tagger, of a book not yet approved
  /** @type {(s: Now, b: ShownBook) => number | null} */
  const sure = (s, b) => (s.ui.tagging && !s.study.truth && b.verdict !== "right" ? sureOf(s.model, b.id) : null);
  /** @type {(li: HTMLLIElement, b: ShownBook) => void} */
  const fill = (li, b) => {
    /** @type {HTMLElement} */ (li.querySelector(".bs-text")).textContent = b.text || "";
    const p = sure(w.get(), b);
    li.dataset.help = `${b.view}${p != null ? `, ${Math.round(p * 100)}% sure` : ""}`;
  };
  /**
   * @param {ShownBook} b
   * @returns {HTMLLIElement}
   */
  function row(b) {
    const li = document.createElement("li"); li.className = b.id === current ? "current" : "";
    shell.setHTML(li, shell.html`<span class="bs-text" dir="auto"></span>`);
    fill(li, b);
    const id = b.id;
    li.onclick = () => {
      const s = w.get(), now = bookById(books(s), id);
      if (!now) return;
      if (shell.makesTruth && shell.tasks.tagging()) w.set(opening(books(s), id));
      else w.set({ selected: id });
      shell.viewer.frame(bounds(now), FRAMED);
    };
    return li;
  }
  /** @type {[ShownBook, number][]} */
  let entering = [];
  w.watchEach("list", books, (b) => b.id, {
    enter: (b, i) => entering.push([b, i]),
    update: (b) => { const li = rows.get(b.id); if (li) fill(li, b); },
    exit: (b) => { rows.get(b.id)?.remove(); rows.delete(b.id); },
    done: (items) => {
      const list = /** @type {HTMLOListElement} */ ($("#bs-list"));
      for (const [b, i] of entering) { const li = row(b); rows.set(b.id, li); list.insertBefore(li, list.children[i] ?? null); }
      entering = [];
      items.forEach((b, i) => { const li = /** @type {HTMLLIElement} */ (rows.get(b.id)); if (li.value !== i + 1) li.value = i + 1; });
    },
  });
  w.watch("sure", (s) => ({ tagging: s.ui.tagging, hints: s.model?.hints }), () => {
    for (const b of books(w.get())) { const li = rows.get(b.id); if (li) fill(li, b); }
  }, { same: w.shallow });
  w.watch("current", (s) => s.ui.selected, (id) => {
    if (rows.get(current)?.className === "current") /** @type {HTMLLIElement} */ (rows.get(current)).className = "";
    current = id;
    if (rows.has(id)) /** @type {HTMLLIElement} */ (rows.get(id)).className = "current";
  });

  /** @type {HTMLButtonElement} */ ($("#bs-export")).onclick = () => {
    const name = st.fileName.replace(/\.[^.]*$/, "");
    shell.saveFile(name + "_books.json", JSON.stringify(matcherDoc(books(w.get())), null, 1), "application/json");
  };
  // what the database matcher is sent: each book's text, where it is, and how sure the reading is
  /** @type {(shown: readonly ShownBook[]) => object} */
  const matcherDoc = (shown) => ({ image: st.fileName, W: st.W, H: st.H,
    books: shown.map((b, i) => ({ id: i + 1, view: b.view, text: b.text ?? "", fields: { ...(b.fields ?? (b.text ? { title: b.text } : {})) }, confidence: sureOf(w.get().model, b.id), reader: b.reader ?? null, corners: b.corners })) });
  return {};
}
