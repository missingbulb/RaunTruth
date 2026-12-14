// A part of the page drawn again (req/shell/rendering/no-rebuild): redraw(parent, ...nodes) stands in for
// parent.replaceChildren(...nodes), redrawHTML(parent, html) for parent.innerHTML = html, and each changes only what
// differs. A child that stands where it equals the new one stays, matched in order among the children of its kind; one that differs only in its attributes, text or
// children is brought up to it; a child keyed by its id or data-id is matched by key wherever it stood. Only an element
// of another kind is replaced, and a canvas, whose pixels are not in its markup. A node kept takes the new node's on*
// handlers, its own properties and a form control's value, so it acts as the new one would; a listener added with
// addEventListener is the kept node's own. A node already on the page is put in place as itself.
"use strict";

/** @type {string[] | undefined} */
let handlers;
const HANDLERS = () => (handlers ??= [...new Set(Object.getOwnPropertyNames(HTMLElement.prototype).concat(Object.getOwnPropertyNames(Element.prototype))
  .filter((k) => k.startsWith("on")))]);

/** @param {Node} n */
const kindOf = (n) => (n instanceof Element ? `${n.namespaceURI} ${n.nodeName}` : n.nodeName);
/** @param {Node} n */
const keyOf = (n) => (n instanceof Element ? n.id || n.getAttribute("data-id") || null : null);

/**
 * @param {Element} was
 * @param {Element} now
 */
function takeOver(was, now) {
  for (const a of [...was.attributes]) if (!now.hasAttribute(a.name)) was.removeAttribute(a.name);
  for (const a of now.attributes) if (was.getAttribute(a.name) !== a.value) was.setAttribute(a.name, a.value);
  const w = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (was)), n = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (now));
  for (const k of HANDLERS()) if (k in was && w[k] !== n[k]) w[k] = n[k];
  // its own named properties: a select's or a form's indexed ones are its options and controls
  for (const k of Object.keys(now)) if (!/^\d+$/.test(k)) w[k] = n[k];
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
  const stood = [...parent.childNodes], byKey = new Map(), /** @type {Map<string, ChildNode[]>} */ loose = new Map(), live = new Set(nodes.filter((n) => n.isConnected));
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
  });
  const keep = new Set(want);
  for (const n of stood) if (!keep.has(n)) n.remove();
  want.forEach((n, k) => { if (parent.childNodes[k] !== n) parent.insertBefore(n, parent.childNodes[k] ?? null); });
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
 * @param {string} html
 */
export function redrawHTML(parent, html) {
  const read = /** @type {Element} */ (parent.cloneNode(false));
  read.innerHTML = html;
  children(parent, [...read.childNodes]);
}
