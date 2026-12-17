// An SVG element with its attributes, for whatever draws over the image: the shell's own layers and a study's (shell.svg).
/**
 * @template {keyof SVGElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, string | number>} [attrs]
 * @returns {SVGElementTagNameMap[K]}
 */
export const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, /** @type {string} */ (attrs[k]));
  return n;
};
