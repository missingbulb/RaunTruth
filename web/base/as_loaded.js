// Parts of the page as it loaded, put back on demand (req/shell/study/switch-in-place): each element under them
// gets back its attributes, its form value, its text and, where its children changed, the very nodes it held, with
// their listeners. An attribute or a child element keep(el, what) claims, or a part of the page claims with owning(), is left
// as it is now, for what another part of the page owns there (the holds offline puts on a control, the key an action shows
// on it, the help a control is described by).
"use strict";
import { owned } from "./redrawn.js";

/** @typedef {(HTMLElement | SVGElement) & Partial<Pick<HTMLInputElement, "value" | "checked">>} Loaded */
/**
 * @param {Iterable<Element>} roots
 * @param {(el: HTMLElement | SVGElement, what: string | Element) => boolean} [keep]
 * @returns {() => void}
 */
export function asLoaded(roots, keep = () => false) {
  /** @type {{el: Loaded, attrs: [string, string][], kids: ChildNode[], texts: [Text, string][], value: string | undefined, checked: boolean | undefined}[]} */
  const taken = [];
  for (const root of roots) {
    for (const el of /** @type {Loaded[]} */ ([root, ...root.querySelectorAll("*")])) {
      taken.push({
        el, attrs: [...el.attributes].map(/** @returns {[string, string]} */ (a) => [a.name, a.value]), kids: [...el.childNodes],
        texts: [...el.childNodes].filter(/** @returns {n is Text} */ (n) => n.nodeType === 3).map(/** @returns {[Text, string]} */ (n) => [n, n.data]),
        value: "value" in el && el.tagName !== "BUTTON" ? el.value : undefined, checked: el.checked,
      });
    }
  }
  const kept = (/** @type {HTMLElement | SVGElement} */ el, /** @type {string | Element} */ what) => keep(el, what) || owned(el, what);
  return function restore() {
    for (const { el, attrs, kids, texts, value, checked } of taken) {
      const was = new Map(attrs);
      for (const a of [...el.attributes]) if (!was.has(a.name) && !kept(el, a.name)) el.removeAttribute(a.name);
      for (const [n, v] of was) if (el.getAttribute(n) !== v && !kept(el, n)) el.setAttribute(n, v);
      const now = [...el.childNodes], want = [...kids, ...now.filter((n) => n instanceof Element && !kids.includes(n) && kept(el, n))];
      // redrawn whole: the nodes it loaded with, themselves put back
      if (want.length !== now.length || want.some((k, i) => now[i] !== k)) el.replaceChildren(...want);
      for (const [n, d] of texts) if (n.data !== d) n.data = d;
      if (value !== undefined && el.value !== value) el.value = value;
      if (typeof checked === "boolean") el.checked = checked;
    }
  };
}
