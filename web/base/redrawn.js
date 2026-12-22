// A part of the page drawn again (req/shell/rendering/no-rebuild): redraw(parent, ...nodes) stands in for
// parent.replaceChildren(...nodes), redrawHTML(parent, html) for parent.innerHTML = html, and each changes only what
// differs. A child that stands where it equals the new one stays, matched in order among the children of its kind; one that differs only in its attributes, text or
// children is brought up to it; a child keyed by its id or data-id is matched by key wherever it stood. Only an element
// of another kind is replaced, and a canvas, whose pixels are not in its markup. A node kept takes the new node's on*
// handlers, its own properties and a form control's value, so it acts as the new one would; a listener added with
// addEventListener is the kept node's own. A node already on the page is put in place as itself. What a part of the page
// that said so with owning() puts on another's element (an action's key on its control) is left as it is.
// put(el, { hidden, textContent, ..., attrs, classes }) stands in for a run of plain writes to one element, each made only
// where it differs: a write of what an element already holds is still a change of the page to the browser.
"use strict";
import { setHTML } from "./dom.js";

/** @type {string[] | undefined} */
let handlers;
// the element's on* handlers, but Firefox's prefixed ones, which warn as they are read and which the page never sets
const HANDLERS = () => (handlers ??= [...new Set(Object.getOwnPropertyNames(HTMLElement.prototype).concat(Object.getOwnPropertyNames(Element.prototype))
  .filter((k) => k.startsWith("on") && !k.startsWith("onmoz")))]);

/** @type {((el: Element, what: string | Element) => boolean)[]} */
const owners = [];
/** @param {(el: Element, what: string | Element) => boolean} keep the attributes and children it claims on an element */
export function owning(keep) { owners.push(keep); }
/** whether a part of the page claimed what on el with owning() */
export const owned = (/** @type {Element} */ el, /** @type {string | Element} */ what) => owners.some((k) => k(el, what));

/** @param {Node} n */
const kindOf = (n) => (n instanceof Element ? `${n.namespaceURI} ${n.nodeName}` : n.nodeName);
/** @param {Node} n */
const keyOf = (n) => (n instanceof Element ? n.id || n.getAttribute("data-id") || null : null);

/**
 * @param {Element} was
 * @param {Element} now
 */
function takeOver(was, now) {
  for (const a of [...was.attributes]) if (!now.hasAttribute(a.name) && !owned(was, a.name)) was.removeAttribute(a.name);
  for (const a of now.attributes) if (was.getAttribute(a.name) !== a.value) was.setAttribute(a.name, a.value);
  for (const k of HANDLERS()) if (k in was && Reflect.get(was, k) !== Reflect.get(now, k)) Reflect.set(was, k, Reflect.get(now, k));
  // its own named properties: a select's or a form's indexed ones are its options and controls
  for (const k of Object.keys(now)) if (!/^\d+$/.test(k)) Reflect.set(was, k, Reflect.get(now, k));
}

/**
 * The node that stands for now once was is brought up to it: was itself, or now where was cannot be.
 * @param {ChildNode} was
 * @param {ChildNode} now
 * @returns {ChildNode}
 */
function brought(was, now) {
  if (was === now) return was;
  if (was.nodeType !== now.nodeType || was.nodeName !== now.nodeName || (was instanceof Element && was.namespaceURI !== /** @type {Element} */ (now).namespaceURI)) return now;
  if (was instanceof CharacterData) {
    if (was.data !== /** @type {CharacterData} */ (now).data) was.data = /** @type {CharacterData} */ (now).data;
    return was;
  }
  if (!(was instanceof Element) || was instanceof HTMLCanvasElement) return now;
  takeOver(was, /** @type {Element} */ (now));
  children(was, [...now.childNodes]);
  if (was instanceof HTMLInputElement) {
    const n = /** @type {HTMLInputElement} */ (now);
    if (was.value !== n.value) was.value = n.value;
    if (was.checked !== n.checked) was.checked = n.checked;
    if (was.indeterminate !== n.indeterminate) was.indeterminate = n.indeterminate;
  } else if (was instanceof HTMLTextAreaElement || was instanceof HTMLSelectElement) {
    const n = /** @type {HTMLTextAreaElement | HTMLSelectElement} */ (now);
    if (was.value !== n.value) was.value = n.value;
  } else if (was instanceof HTMLOptionElement && was.selected !== /** @type {HTMLOptionElement} */ (now).selected) {
    was.selected = /** @type {HTMLOptionElement} */ (now).selected;
  }
  return was;
}

/**
 * @param {ParentNode & Node} parent
 * @param {ChildNode[]} nodes
 */
function children(parent, nodes) {
  const theirs = [...parent.childNodes].filter((n) => n instanceof Element && parent instanceof Element && !nodes.includes(n) && owned(parent, n));
  const stood = [...parent.childNodes].filter((n) => !theirs.includes(n)), byKey = new Map(), /** @type {Map<string, ChildNode[]>} */ loose = new Map(), live = new Set(nodes.filter((n) => n.isConnected));
  for (const n of stood) {
    if (live.has(n)) continue;
    const k = keyOf(n);
    if (k !== null && !byKey.has(k)) byKey.set(k, n);
    else loose.set(kindOf(n), [...(loose.get(kindOf(n)) || []), n]);
  }
  const want = nodes.map((n) => {
    if (live.has(n)) return n;
    const k = keyOf(n), was = k !== null ? byKey.get(k) : loose.get(kindOf(n))?.shift();
    if (k !== null) byKey.delete(k);
    return was ? brought(was, n) : n;
  }).concat(theirs);
  const keep = new Set(want);
  for (const n of stood) if (!keep.has(n)) n.remove();
  want.forEach((n, k) => { if (parent.childNodes[k] !== n) parent.insertBefore(n, parent.childNodes[k] ?? null); });
}

/**
 * The element brought to what it should show: each property (hidden, disabled, checked, textContent, tabIndex, ...) set, each
 * attribute (data-help, aria-label, ...) set, removed where null or false and present empty where true, and each class on or
 * off, each only where it differs from what the element holds.
 * @param {HTMLElement} el
 * @param {Record<string, unknown> & { attrs?: Record<string, string | boolean | null>, classes?: Record<string, boolean> }} what
 */
export function put(el, { attrs = {}, classes = {}, ...props }) {
  for (const [k, v] of Object.entries(props)) if (Reflect.get(el, k) !== v) Reflect.set(el, k, v);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === false) { if (el.hasAttribute(k)) el.removeAttribute(k); continue; }
    const text = v === true ? "" : v;
    if (el.getAttribute(k) !== text) el.setAttribute(k, text);
  }
  for (const [k, on] of Object.entries(classes)) if (el.classList.contains(k) !== on) el.classList.toggle(k, on);
}

/**
 * @param {ParentNode & Node} parent
 * @param {...(Node | string)} nodes
 */
export function redraw(parent, ...nodes) {
  children(parent, nodes.map((n) => (typeof n === "string" ? document.createTextNode(n) : n)).flatMap((n) => (n instanceof DocumentFragment ? [...n.childNodes] : [/** @type {ChildNode} */ (n)])));
}

/**
 * @param {Element} parent
 * @param {import("./dom.js").Markup} html
 */
export function redrawHTML(parent, html) {
  const read = /** @type {Element} */ (parent.cloneNode(false));
  setHTML(read, html);
  children(parent, [...read.childNodes]);
}

// a node's markup, less what another part of the page owns on it
/** @param {Node} n */
function markup(n) {
  if (!(n instanceof Element)) return `${n.nodeName} ${n.nodeValue}`;
  if (!owners.length) return n.outerHTML;
  const c = /** @type {Element} */ (n.cloneNode(true));
  for (const e of [c, ...c.querySelectorAll("*")]) {
    for (const a of [...e.attributes]) if (owned(e, a.name)) e.removeAttribute(a.name);
    for (const k of [...e.children]) if (owned(e, k)) k.remove();
  }
  return c.outerHTML;
}

/**
 * replaceChanged(parent, ...nodes) stands in for parent.replaceChildren(...nodes) where most of a part changes at once (a zoom, a
 * summary written again): a child whose markup stands the same, matched in order, stays; every other is swapped in, in
 * as few changes as that takes, never brought up to the new one attribute by attribute.
 * @param {ParentNode & Node} parent
 * @param {...(Node | string)} nodes
 */
export function replaceChanged(parent, ...nodes) {
  const now = nodes.map((n) => (typeof n === "string" ? document.createTextNode(n) : n)).flatMap((n) => (n instanceof DocumentFragment ? [...n.childNodes] : [/** @type {ChildNode} */ (n)]));
  const theirs = [...parent.childNodes].filter((n) => n instanceof Element && parent instanceof Element && !now.includes(n) && owned(parent, n));
  /** @type {Map<string, ChildNode[]>} */
  const stood = new Map();
  for (const n of parent.childNodes) if (!theirs.includes(n) && !now.includes(n)) stood.set(markup(n), [...(stood.get(markup(n)) || []), n]);
  const want = now.map((n) => (n.isConnected ? n : stood.get(markup(n))?.shift() ?? n)).concat(theirs);
  if (want.length === parent.childNodes.length && want.every((n, k) => parent.childNodes[k] === n)) return;
  const kept = new Set(want.filter((n) => n.parentNode === parent));
  // the fewer changes of the two: every child put in at once, each kept one moved with them, or only the changed ones
  const changed = [...parent.childNodes].filter((n) => !kept.has(n)).length + want.filter((n) => !kept.has(n)).length;
  // redrawn whole: fewer changes than one by one, the kept nodes among them
  if (kept.size + 1 <= changed) return parent.replaceChildren(...want);
  for (const n of [...parent.childNodes]) if (!kept.has(n)) n.remove();
  want.forEach((n, k) => { if (parent.childNodes[k] !== n) parent.insertBefore(n, parent.childNodes[k] ?? null); });
}

/**
 * @param {Element} parent
 * @param {import("./dom.js").Markup} html
 */
export function replaceChangedHTML(parent, html) {
  const read = /** @type {Element} */ (parent.cloneNode(false));
  setHTML(read, html);
  replaceChanged(parent, ...read.childNodes);
}
