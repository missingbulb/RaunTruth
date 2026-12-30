// Every drag on the page (req/shell/drag/escape): from a press to its release the pointer is the drag's alone,
// and Escape before the release cancels it. drag(el, down, {move, drop, cancel}) holds the pointer `down` pressed
// on `el`: move(e) hears each move, drop(e) the release, cancel() a pointercancel or an Escape, and puts back what
// the drag changed. After an Escape the rest of that press, its moves, its release and the click it would make,
// reaches no one, nor does the Escape itself. cancellable() says whether a held pointer has moved in a drag, but for
// one that says it only changes the view ({view: true}), and whenCancellable(fn) hears it change
// (req/shell/drag/hint).
//
// These listeners are on the window, capturing, and added when the page first imports this module, ahead of the
// page's own: they hear each event before any other listener can.
import { after } from "./pacing.js";

/** @typedef {{move?: (e: PointerEvent) => void, drop?: (e: PointerEvent) => void, cancel?: () => void, view?: boolean}} DragHandlers */
/** @typedef {DragHandlers & {el: Element, x: number, y: number, moved: boolean}} Drag */
/** @type {Map<number, Drag>} */
const live = new Map(); // pointerId → {el, move, drop, cancel, view, x, y, moved}
/** @type {Set<number>} */
const cancelled = new Set(); // pointers whose press was cancelled and is not yet let go
let eatClick = false;

export const cancellable = () => [...live.values()].some((d) => d.moved && !d.view);
/** @type {(() => void)[]} */
const hearing = [];
/** @param {() => void} fn */
export function whenCancellable(fn) { hearing.push(fn); }
let was = false;
function told() {
  if (was === cancellable()) return;
  was = !was;
  for (const fn of hearing) fn();
}

/** @param {Event} e */
const hush = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
/** @param {number} id */
function end(id) {
  const d = /** @type {Drag} */ (live.get(id));
  live.delete(id);
  told();
  if (d.el.hasPointerCapture?.(id)) d.el.releasePointerCapture(id);
  return d;
}

addEventListener("pointermove", (e) => {
  if (cancelled.has(e.pointerId)) return hush(e);
  const d = live.get(e.pointerId);
  if (!d) return;
  if (!d.moved && (e.clientX !== d.x || e.clientY !== d.y)) { d.moved = true; told(); }
  d.move?.(e);
}, true);
addEventListener("pointerup", (e) => {
  if (cancelled.delete(e.pointerId)) {
    hush(e);
    // the click this release makes comes in the same task
    eatClick = true; after(0, () => { eatClick = false; });
    return;
  }
  if (live.has(e.pointerId)) end(e.pointerId).drop?.(e);
}, true);
addEventListener("pointercancel", (e) => {
  cancelled.delete(e.pointerId);
  if (live.has(e.pointerId)) end(e.pointerId).cancel?.();
}, true);
addEventListener("click", (e) => { if (eatClick) { eatClick = false; hush(e); } }, true);
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !live.size) return;
  hush(e);
  for (const id of [...live.keys()]) { cancelled.add(id); end(id).cancel?.(); }
}, true);

export const dragging = () => live.size > 0;

/**
 * @param {Element} el
 * @param {PointerEvent} down
 * @param {DragHandlers} [handlers]
 */
export function drag(el, down, { move, drop, cancel, view } = {}) {
  if (live.has(down.pointerId)) end(down.pointerId);
  el.setPointerCapture(down.pointerId);
  live.set(down.pointerId, { el, move, drop, cancel, view, x: down.clientX, y: down.clientY, moved: false });
}
