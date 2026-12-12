// The Bookshelf Reader's summary: the titles, what the summary counts and the matcher is sent, every book of the photo,
// in view and edit mode alike, each row drawn alone as its book enters, changes or leaves, and the matcher's file.
import { bookById, shownBooks, tally, bounds, opening, FRAMED } from "../model/books.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";
export function mount(shell) {
  const $ = shell.$, st = shell.state, w = shell.watched;
  const truth = () => shell.makesTruth;
  // the books listed: a curated file's while one is shown, else the model's, which a drag changes only once dropped
  const books = (s) => shownBooks(s.study.truth, s.model);

  w.watch("count", (s) => ({ books: books(s), found: s.study.found, truth: truth() }), ({ books: shown, found, truth: t }) => {
    const n = tally(shown);
    $("#bs-count").textContent = found ? `${n.books} book${n.books === 1 ? "" : "s"}: ${n.spines} spines, ${n.covers} covers.` : "";
    // the matcher's file is the finder's, not the ground truth's
    $("#bs-export").disabled = t || !shown.length;
    // the summary as the shell's Download Summary saves it (req/shell/summary/download): the counts, then each book's text
    shell.summary.set(found ? { over: "the whole photo", rows: [
      { measurement: "Books", unit: "count", value: n.books },
      { measurement: "Spines", unit: "count", value: n.spines },
      { measurement: "Covers", unit: "count", value: n.covers },
      ...shown.map((b, i) => ({ measurement: `Book ${i + 1} (${b.view})`, unit: "text", value: b.text ?? "" }))] } : null);
  }, { same: w.shallow });

  // a book's row: its text, numbered by its place in the list
  const rows = new Map();
  let current = null;
  const fill = (li, b) => {
    li.querySelector(".bs-text").textContent = b.text || "";
    li.dataset.help = `${b.view}${b.confidence != null ? `, ${Math.round(b.confidence * 100)}% sure` : ""}`;
  };
  function row(b) {
    const li = document.createElement("li"); li.className = b.id === current ? "current" : "";
    li.innerHTML = `<span class="bs-text" dir="auto"></span>`;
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
  let entering = [];
  w.watchEach("list", books, (b) => b.id, {
    enter: (b, i) => entering.push([b, i]),
    update: (b) => { const li = rows.get(b.id); if (li) fill(li, b); },
    exit: (b) => { rows.get(b.id)?.remove(); rows.delete(b.id); },
    done: (items) => {
      const list = $("#bs-list");
      for (const [b, i] of entering) { const li = row(b); rows.set(b.id, li); list.insertBefore(li, list.children[i] ?? null); }
      entering = [];
      items.forEach((b, i) => { const li = rows.get(b.id); if (li.value !== i + 1) li.value = i + 1; });
    },
  });
  w.watch("current", (s) => s.ui.selected, (id) => {
    if (rows.get(current)?.className === "current") rows.get(current).className = "";
    current = id;
    if (rows.has(id)) rows.get(id).className = "current";
  });

  $("#bs-export").onclick = () => {
    const name = st.fileName.replace(/\.[^.]*$/, "");
    shell.saveFile(name + "_books.json", JSON.stringify(matcherDoc(books(w.get())), null, 1), "application/json");
  };
  // what the database matcher is sent: each book's text, where it is, and how sure the reading is
  const matcherDoc = (shown) => ({ image: st.fileName, W: st.W, H: st.H,
    books: shown.map((b, i) => ({ id: i + 1, view: b.view, text: b.text ?? "", fields: { ...(b.fields ?? (b.text ? { title: b.text } : {})) }, confidence: b.confidence ?? null, reader: b.reader ?? null, corners: b.corners })) });
  return {};
}
