// The drawings in one of a study's pictures of its looks (req/setup/settings/looks): a file of the page's own deploy,
// one nested <svg> a drawing, each ready to stand on the page and take its colours.
"use strict";
import { parseDocument, trusted } from "../base/dom.js";

/**
 * @param {string} text the picture file's own text
 * @returns {SVGSVGElement[]}
 */
export function drawingsIn(text) {
  return [...parseDocument(trusted(text), "image/svg+xml").documentElement.children]
    .filter((k) => k.localName === "svg").map((k) => /** @type {SVGSVGElement} */ (document.importNode(k, true)));
}
