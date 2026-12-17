// The Bookshelf Reader's right-click menu (req/shelves/truth/menu): a book added anywhere and, on a book, in edit mode,
// its own edits too, each the GT action its task's control makes.
import { nextAdded } from "../model/gt_actions.js";
import { bookAt, bookById, addedAt, nextOpen, previousOf, opening, bounds, FRAMED } from "../model/books.js";
/** @import { MenuItem } from "../../../../web/study/study_contract.d.ts" */
/** @import { Action, BookRef, Model } from "../model/gt_actions.js" */
/** @import { Part } from "../shelves.js" */
/** @param {Part} shell */
export function mount(shell) {
  const w = shell.watched, st = shell.state;
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  const books = () => w.get().model?.books ?? [];
  /** @type {(a: Action) => Model | null} */
  const act = (a) => shell.gt.act(a);
  // a book made the open one, framed in the view
  /** @param {BookRef | null} id */
  function show(id) {
    const b = bookById(books(), id);
    w.set(opening(books(), id));
    if (b) shell.viewer.frame(bounds(b), FRAMED);
  }
  // a book added at a point of the photo, open now, and read
  /** @param {readonly number[]} p */
  function addAt(p) {
    const m = /** @type {Model} */ (w.get().model), id = nextAdded(m);
    if (act({ type: "add", book: id, corners: addedAt(m.books, p, st.W, st.H) })) show(id);
  }
  // Right on the book open in the task moves the walk on; on another, the task stays where it is
  /** @param {BookRef} id */
  function approve(id) {
    if (!act({ type: "approve", id })) return;
    if (id === w.get().ui.selected) show(nextOpen(books(), id));
  }
  // a book taken off the photo and out of the walk: the open one, the walk goes on from the book before it
  /** @param {BookRef} id */
  function remove(id) {
    const after = previousOf(books(), id), wasOpen = w.get().ui.selected === id;
    if (act({ type: "delete", book: id }) && wasOpen) show(nextOpen(books(), after));
  }
  return {
    /**
     * @param {MouseEvent} e
     * @returns {MenuItem[]}
     */
    menuAt(e) {
      const s = w.get();
      if (!shell.page.get("image") || !tagging() || s.study.drawing || !s.model) return [];
      const p = shell.viewer.toImage(e), book = bookAt(s.model.books, p);
      // a box drawn over two books hides one of them: a book may be added on a box too
      return [{ label: "Add a book here", run: () => addAt(p) },
        ...(book ? [{ label: "Edit text", run: () => w.set({ editing: book.id, selectFor: null }) },
          ...(book.verdict === "right" ? [] : [{ label: "Approve this book", run: () => approve(book.id) }]),
          ...(book.fields?.title || book.fields?.author ? [{ label: "Swap title and author", run: () => act({ type: "swap-fields", book: book.id, a: "title", b: "author" }) }] : []),
          { label: "Flip upside down", run: () => { show(book.id); act({ type: "flip", book: book.id }); } }, { label: "Delete this book", run: () => remove(book.id) }] : [])];
    },
  };
}
