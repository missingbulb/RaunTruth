// The Bookshelf Reader's actions of before shelves/2 as they are said now: a book by its number in the model the action
// was made on, Right as the shell's approve of the book's id, None missed as the shell's check of the whole photo for a
// missed book.
import { idIn } from "../../../studies/shelves/web/ground-truth-tasks/gt_actions.js";

export function upgrade(a, model) {
  if (!model) return a;
  const idOf = (id) => idIn(model, id);
  if (a.type === "none-missed") {
    const { type: _t, on, ...rest } = a;
    return { ...rest, type: on ? "checked" : "unchecked", kind: "missed", box: [0, 0, model.W ?? 0, model.H ?? 0] };
  }
  if (a.book === undefined) return a;
  const { book, ...rest } = a;
  if (a.type !== "approve") return { ...rest, book: idOf(book) };
  const { text, ...kept } = rest;
  return { ...kept, id: idOf(book), ...(text !== undefined && kept.fields === undefined ? { fields: { title: text } } : {}) };
}
