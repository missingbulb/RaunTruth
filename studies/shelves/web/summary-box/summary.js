// The Bookshelf Reader's summary: the titles, what the summary counts and the matcher is sent, every book of the photo,
// in view and edit mode alike, and the matcher's file. What it needs of the page is the page module's shared.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";
export function mount(shell, bs) {
  const $ = shell.$, st = shell.state, S = bs.state;
  const { truth, draw } = bs;
  bs.list = () => {
    const shown = S.books;
    $("#bs-count").textContent = S.found ? `${shown.length} book${shown.length === 1 ? "" : "s"}: ${shown.filter((b) => b.view === "spine").length} spines, ${shown.filter((b) => b.view === "cover").length} covers.` : "";
    // the matcher's file is the finder's, not the ground truth's
    $("#bs-export").disabled = truth() || !shown.length;
    // the summary as the shell's Download Summary saves it (req/shell/summary/download): the counts, then each book's text
    shell.summary.set(S.found ? { over: "the whole photo", rows: [
      { measurement: "Books", unit: "count", value: shown.length },
      { measurement: "Spines", unit: "count", value: shown.filter((b) => b.view === "spine").length },
      { measurement: "Covers", unit: "count", value: shown.filter((b) => b.view === "cover").length },
      ...shown.map((b) => ({ measurement: `Book ${S.books.indexOf(b) + 1} (${b.view})`, unit: "text", value: b.text ?? "" }))] } : null);
    $("#bs-list").replaceChildren(...shown.map((b) => {
      const li = document.createElement("li"); li.className = b.id === S.curId ? "current" : ""; li.value = S.books.indexOf(b) + 1;
      li.innerHTML = `<span class="bs-text" dir="auto"></span>`; li.querySelector(".bs-text").textContent = b.text || "";
      li.dataset.help = `${b.view}${b.confidence != null ? `, ${Math.round(b.confidence * 100)}% sure` : ""}`;
      li.onclick = () => { if (bs.tagging()) return bs.show(b.id); S.curId = b.id; bs.focus(b); draw(); };
      return li;
    }));
  };
  $("#bs-export").onclick = () => {
    const name = st.fileName.replace(/\.[^.]*$/, "");
    shell.saveFile(name + "_books.json", JSON.stringify(matcherDoc(), null, 1), "application/json");
  };
  // what the database matcher is sent: each book's text, where it is, and how sure the reading is
  const matcherDoc = () => ({ image: st.fileName, W: st.W, H: st.H,
    books: S.books.map((b, i) => ({ id: i + 1, view: b.view, text: b.text ?? "", fields: { ...(b.fields ?? (b.text ? { title: b.text } : {})) }, confidence: b.confidence ?? null, reader: b.reader ?? null, corners: b.corners })) });
  return {};
}
