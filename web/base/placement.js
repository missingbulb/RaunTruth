// Where every popup, menu and floating panel of the page opens (req/shell/popups/placement): on its preferred side of
// its anchor, an element, a rectangle or a point; on the other side where that one has no room, then shifted along the
// anchor to stay inside the window, a margin from each edge; and where it still does not fit, its size capped, its
// content scrolling. It places again as it opens, as its content changes, and as the window, the left bar or the
// page's scrolling move its anchor. A popup the page shows takes part by being registered here, the shell's or a
// study's through the shell; its data-side says the side it opened on, for a pointer drawn on its edge.
//   const at = popup(menu, { side: "bottom", align: "start", gap: 0 });   anchored where at.at() says
//   at.at({ x: e.clientX, y: e.clientY });                                and placed there now
//   popup(pop, { anchor: button, side: "top", align: "end", gap: 10 });    anchored to an element, a rect, or a function of either;
//                                                                          side "center" over its middle, "over" from its top corner
//   popup(pop, { anchor: el, side: "right", row: () => rects });           on the right where it fits beside the rects, else below
//   menusIn(root);                                                         each details.menu's .pop under root, under its summary
"use strict";

/** @typedef {{left: number, top: number, right: number, bottom: number}} Edges */
/** @typedef {Edges & {width: number, height: number}} Rect */
/** @typedef {{x: number, y: number}} Point */
/** @typedef {Element | Edges | Point | null} AnchorAt */
/** @typedef {AnchorAt | (() => AnchorAt)} Anchor */
/** @typedef {"top" | "bottom" | "left" | "right" | "center" | "over"} Side */
/** @typedef {"start" | "end" | "center"} Align */
/** @typedef {{anchor?: Anchor, side?: Side, align?: Align, gap?: number, width?: boolean, row?: (() => Edges[]) | null}} PopupOptions */
/** @typedef {{at: (to: Anchor) => Popup, place: () => void}} Popup */
/** @typedef {{watch: MutationObserver, joined?: boolean, anchor: Anchor, side: Side, align: Align, gap: number, width: boolean, row: (() => Edges[]) | null}} Placed */

export const MARGIN = 8;
/** @type {Record<"top" | "bottom" | "left" | "right", "top" | "bottom" | "left" | "right">} */
const OTHER = { top: "bottom", bottom: "top", left: "right", right: "left" };
// each popup registered: {anchor, side, align, gap, width (at least its anchor's), row, watch}
/** @type {Map<HTMLElement, Placed>} */
const all = new Map();

// the anchor as a rectangle in the window, null where it is none or not on the page
/**
 * @param {Anchor} a
 * @returns {Rect | null}
 */
function rectOf(a) {
  if (typeof a === "function") a = a();
  if (!a) return null;
  if (a instanceof Element) return a.isConnected && a.getClientRects().length ? a.getBoundingClientRect() : null;
  if ("left" in a) return { left: a.left, top: a.top, right: a.right, bottom: a.bottom, width: a.right - a.left, height: a.bottom - a.top };
  return { left: a.x, top: a.y, right: a.x, bottom: a.y, width: 0, height: 0 };
}

// where a box of length size starts along one axis: before (lo) or after (hi) an anchor's edges, on the side preferred
// unless only the other has room, its length capped to the room of the side taken
/**
 * @param {number} lo
 * @param {number} hi
 * @param {number} size
 * @param {number} gap
 * @param {number} view
 * @param {boolean} after
 * @returns {{at: number, after: boolean, cap: number | null}}
 */
function along(lo, hi, size, gap, view, after) {
  const roomBefore = lo - gap - MARGIN, roomAfter = view - MARGIN - (hi + gap);
  if (after ? size > roomAfter && roomBefore > roomAfter : size > roomBefore && roomAfter > roomBefore) after = !after;
  const room = Math.max(0, after ? roomAfter : roomBefore), cap = size > room ? room : null;
  const len = cap ?? size;
  return { at: clamp(after ? hi + gap : lo - gap - len, len, view), after, cap };
}
// where a box of length size starts across: lined up with the anchor's start, end or middle, the other end where the
// one asked runs past the window, then shifted inside it
/**
 * @param {number} lo
 * @param {number} hi
 * @param {number} size
 * @param {number} view
 * @param {Align} align
 * @returns {number}
 */
function across(lo, hi, size, view, align) {
  const start = lo, end = hi - size, fits = /** @param {number} x */ (x) => x >= MARGIN && x + size <= view - MARGIN;
  const x = align === "center" ? (lo + hi - size) / 2 : align === "end" ? (fits(end) || !fits(start) ? end : start) : (fits(start) || !fits(end) ? start : end);
  return clamp(x, size, view);
}
/** @type {(x: number, size: number, view: number) => number} */
const clamp = (x, size, view) => Math.max(MARGIN, Math.min(x, view - MARGIN - size));

const PLACED = ["position", "inset", "left", "top", "margin", "width", "min-width", "max-width", "max-height", "overflow", "visibility", "--anchor-x", "--anchor-y"];
// an element anchor, or a function of one, which can leave the page while the popup is open
/** @param {Placed} s */
const follows = (s) => s.anchor instanceof Element || typeof s.anchor === "function";

/**
 * @param {HTMLElement} pop
 * @param {Placed} s
 */
function place(pop, s) {
  if (pop.isConnected) s.joined = true;
  // closed, it keeps nothing of where it was last open
  if (!pop.isConnected || !pop.checkVisibility()) {
    if (pop.style.position) { for (const k of PLACED) pop.style.removeProperty(k); pop.dataset.side = s.side; }
    return;
  }
  const a = rectOf(s.anchor), st = pop.style, scroll = [pop.scrollLeft, pop.scrollTop];
  // what it is about not shown: neither is it, till that is back
  if (s.anchor instanceof Element) watchAround(s.anchor);
  if (!a) { if (follows(s)) st.visibility = "hidden"; return; }
  st.visibility = "";
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  Object.assign(st, { position: "fixed", inset: "auto", left: "0px", top: "0px", margin: "0px", width: "", minWidth: s.width ? `${a.width}px` : "", maxWidth: "", maxHeight: "", overflow: "" });
  // its width as it is at the window's left, kept wherever it goes: a box that shrinks to fit would wrap at the right
  st.width = `${Math.min(pop.offsetWidth, vw - 2 * MARGIN)}px`;
  if (pop.offsetHeight > vh - 2 * MARGIN) st.maxHeight = `${vh - 2 * MARGIN}px`;
  let w = pop.offsetWidth, h = pop.offsetHeight, x, y, side = s.side, capped = !!st.maxHeight || w < pop.scrollWidth;
  // on the right only where it fits there and covers none of the rectangles of its anchor's row, else below
  if (side === "right" && s.row) {
    const l = a.right + s.gap, t = clamp(a.top, h, vh);
    if (l + w > vw - MARGIN || s.row().some((r) => r.left < l + w && r.right > l && r.top < t + h && r.bottom > t)) side = "bottom";
  }
  if (side === "center") {
    x = clamp((a.left + a.right - w) / 2, w, vw); y = clamp((a.top + a.bottom - h) / 2, h, vh);
  } else if (side === "over") {
    // over its anchor from its top corner, kept as near each edge as the anchor itself is, up to the margin
    const m = /** @param {number} d */ (d) => Math.max(0, Math.min(MARGIN, d));
    x = Math.max(m(a.left), Math.min(s.align === "end" ? a.right - w : a.left, vw - m(vw - a.right) - w));
    y = Math.max(m(a.top), Math.min(a.top, vh - m(vh - a.bottom) - h));
  } else if (side === "top" || side === "bottom") {
    const m = along(a.top, a.bottom, h, s.gap, vh, side === "bottom");
    if (m.cap != null) { st.maxHeight = `${m.cap}px`; h = m.cap; capped = true; }
    side = m.after ? "bottom" : "top"; y = m.at; x = across(a.left, a.right, w, vw, s.align);
  } else {
    const m = along(a.left, a.right, w, s.gap, vw, side === "right");
    if (m.cap != null) { st.width = `${m.cap}px`; w = m.cap; h = pop.offsetHeight; capped = true; }
    if (h > vh - 2 * MARGIN) { st.maxHeight = `${vh - 2 * MARGIN}px`; h = pop.offsetHeight; }
    side = m.after ? "right" : "left"; x = m.at; y = across(a.top, a.bottom, h, vh, s.align);
  }
  if (capped) st.overflow = "auto";
  // where a left and top of 0 put it: off the window's corner inside a box that moves what it holds (a dialog as it grows)
  const o = pop.getBoundingClientRect();
  Object.assign(st, { left: `${Math.round(x - o.left)}px`, top: `${Math.round(y - o.top)}px` });
  st.setProperty("--anchor-x", `${Math.round((a.left + a.right) / 2 - x)}px`);
  st.setProperty("--anchor-y", `${Math.round((a.top + a.bottom) / 2 - y)}px`);
  pop.dataset.side = side;
  [pop.scrollLeft, pop.scrollTop] = scroll;
}

// an element anchor and what it sits in, watched for a change of size: a box above it folding or a list redrawn moves
// it, and its going hides it, with no resize or scroll of the window's. Not inside another popup: placing that popup
// resizes it, which would be seen while the sizes seen are still being answered, and never with those it answers
const moves = new ResizeObserver(() => everyOpen()), watched = new WeakSet();
/** @param {Element} el */
function watchAround(el) {
  const around = [];
  for (let e = /** @type {Element | null} */ (el); e && !watched.has(e); e = e.parentElement) {
    if (all.has(/** @type {HTMLElement} */ (e))) return;
    around.push(e);
  }
  for (const e of around) { watched.add(e); moves.observe(e); }
}

// placed in a microtask, once whatever opened or changed the popup is done, before the page is painted
/** @type {Set<HTMLElement>} */
const due = new Set();
/** @param {HTMLElement} pop */
function soon(pop) {
  if (!due.size) queueMicrotask(() => { const now = [...due]; due.clear(); for (const p of now) if (all.has(p)) place(p, /** @type {Placed} */ (all.get(p))); });
  due.add(pop);
}
// a popup the page has taken away, once it had it, is kept no longer: an editor closed, a study gone
function letGo() {
  for (const [pop, s] of all) if (!pop.isConnected && s.joined) { s.watch.disconnect(); all.delete(pop); }
}
/** @param {Event} [e] */
function everyOpen(e) {
  letGo();
  for (const pop of all.keys()) {
    if (e?.type === "scroll" && e.target instanceof Node && pop.contains(e.target)) continue;
    soon(pop);
  }
}
addEventListener("resize", everyOpen);
addEventListener("scroll", everyOpen, { capture: true, passive: true });
const bars = new ResizeObserver(() => everyOpen());
const watchBar = () => { const bar = document.getElementById("left"); if (bar) bars.observe(bar); };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchBar, { once: true }); else watchBar();

// pop placed by its anchor from now on, opts as the head of this file says; registering it again changes them, and
// popup(pop) alone, of one registered, is its handle as it was
/**
 * @param {HTMLElement} pop
 * @param {PopupOptions} [opts]
 * @returns {Popup}
 */
export function popup(pop, opts) {
  let s = all.get(pop);
  /** @type {Popup} */
  const handle = { at(to) { /** @type {Placed} */ (s).anchor = to; place(pop, /** @type {Placed} */ (s)); return handle; }, place: () => place(pop, /** @type {Placed} */ (s)) };
  if (s && !opts) return handle;
  if (!s) {
    letGo();
    const watch = new MutationObserver(() => soon(pop));
    watch.observe(pop, { attributes: true, attributeFilter: ["hidden", "open"], childList: true, subtree: true, characterData: true });
    const details = pop.closest("details");
    if (details) watch.observe(details, { attributes: true, attributeFilter: ["open"] });
    // a popover the browser opens itself (an interest invoker's) is open only once its beforetoggle's microtasks have
    // run: placed again before the frame that first shows it
    pop.addEventListener("beforetoggle", (e) => { soon(pop); if (e.newState === "open") requestAnimationFrame(() => soon(pop)); });
    s = /** @type {Placed} */ ({ watch });
    all.set(pop, s);
  }
  const { anchor = null, side = "bottom", align = "start", gap = 4, width = false, row = null } = opts ?? {};
  Object.assign(s, { anchor, side, align, gap, width, row });
  pop.dataset.side = side;
  soon(pop);
  return handle;
}

// each details.menu under root, its .pop under its summary: lined up with its start, or its end for a .pop.right
/** @param {ParentNode} root */
export function menusIn(root) {
  for (const pop of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll("details.menu > .pop"))) {
    if (all.has(pop)) continue;
    popup(pop, { anchor: /** @type {HTMLElement} */ (pop.parentElement).querySelector(":scope > summary"), align: pop.classList.contains("right") ? "end" : "start" });
  }
}

// a hover popup closes the stylesheet's moment after the pointer and the focus leave it and what opened it: .leaving
// waits on its transition, and the end of it closes the popup unless the user came back (keep())
/**
 * @param {HTMLElement} pop
 * @param {() => boolean} [keep]
 * @returns {{stay: () => void, leave: () => void}}
 */
export function closesOnLeave(pop, keep = () => false) {
  pop.classList.add("hover-pop");
  pop.addEventListener("transitionend", (e) => { // ends with animations off: its grace keeps a rule in the stylesheets' motion layer
    if (e.target !== pop || e.propertyName !== "opacity" || !pop.classList.contains("leaving")) return;
    pop.classList.remove("leaving");
    if (!keep() && pop.matches(":popover-open")) pop.hidePopover();
  });
  pop.addEventListener("focusin", () => pop.classList.remove("leaving"));
  return { stay: () => pop.classList.remove("leaving"), leave: () => pop.classList.add("leaving") };
}
