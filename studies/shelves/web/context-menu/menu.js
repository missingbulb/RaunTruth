// The Bookshelf Reader's right-click menu (req/shelves/truth/menu): a book added anywhere and, on a book, in edit mode,
// its own edits too, each the GT action its task's control makes. What it needs of the study's page is the page
// module's shared.
export function mount(shell, b) {
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  return {
    menuAt(e) {
      if (!b.opened() || !tagging() || b.drawing()) return [];
      const p = shell.viewer.toImage(e), book = b.bookAt(p);
      // a box drawn over two books hides one of them: a book may be added on a box too
      return [{ label: "Add a book here", run: () => b.addAt(p) },
        ...(book ? [{ label: "Edit text", run: () => b.editText(book.id) },
          ...(book.verdict === "right" ? [] : [{ label: "Approve this book", run: () => b.approve(book.id) }]),
          ...(book.fields?.title || book.fields?.author ? [{ label: "Swap title and author", run: () => { b.commitTitle(); shell.gt.act({ type: "swap-fields", book: book.id, a: "title", b: "author" }); } }] : []),
          { label: "Flip upside down", run: () => { b.show(book.id); b.flip(book.id); } }, { label: "Delete this book", run: () => b.remove(book.id) }] : [])];
    },
  };
}
