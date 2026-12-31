// The image's cursor a study declares (req/shell/image/cursor): its study.json's `cursors`, each the states it waits on
// (`when`, as an action's) and either a CSS keyword (`cursor`) or an icon on the page (`icon`, a selector of an <svg>)
// drawn as the pointer, its `hotspot` the point it acts at in the icon's own units. The first whose states all hold is
// the cursor over the 2D image, its overlay's marks included; none holding leaves the viewer's own.
/** @import { StudyCursor } from "../study_contract.js" */

// the cursor's size in pixels: what every browser draws as a pointer
const SIZE = 24;
const FALLBACK = "crosshair";

/** @typedef {{ viewBox: string, inner: string }} Icon */

// an icon as a cursor: drawn white over a dark outline, so it reads on dark and bright images alike
/** @param {Icon} icon @param {readonly [x: number, y: number]} hotspot */
export function iconCursor({ viewBox, inner }, hotspot) {
  const [, , w, h] = viewBox.split(/[\s,]+/).map(Number);
  const at = (/** @type {number} */ v, /** @type {number} */ of) => Math.min(SIZE - 1, Math.max(0, Math.round((v * SIZE) / (of || SIZE))));
  const line = (/** @type {string} */ colour, /** @type {number} */ width) => `<g stroke="${colour}" stroke-width="${width}">${inner}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="${viewBox}" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `${line("#000", 4)}${line("#fff", 2)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${at(hotspot[0], w)} ${at(hotspot[1], h)}, ${FALLBACK}`;
}

/**
 * @param {readonly StudyCursor[] | undefined} declared
 * @param {(state: string) => boolean} holds
 * @param {(selector: string) => Icon | null} svgOf
 * @param {(message: string) => void} [say]
 * @returns {string | null}
 */
export function cursorOf(declared, holds, svgOf, say = console.error) {
  const c = (declared || []).find((x) => x.when.every(holds));
  if (!c) return null;
  if ("cursor" in c) return c.cursor;
  const icon = svgOf(c.icon);
  if (!icon) { say(`the study's cursor ${c.icon} names no <svg> on the page`); return FALLBACK; }
  return iconCursor(icon, c.hotspot);
}

// the 2D image's cursor, put on the scroller as a custom property its stylesheet reads
/** @param {HTMLElement} scroller */
export function imageCursor(scroller) {
  /** @type {readonly StudyCursor[] | undefined} */
  let declared;
  /** @type {Map<string, Icon>} */
  const icons = new Map();
  /** @type {Set<string>} */
  const said = new Set();
  let held = (/** @type {string} */ _state) => false;
  /** @param {string} sel */
  const svgOf = (sel) => {
    const kept = icons.get(sel), s = kept ? null : document.querySelector(sel);
    if (kept || !(s instanceof SVGSVGElement)) return kept || null;
    const icon = { viewBox: s.getAttribute("viewBox") || `0 0 ${SIZE} ${SIZE}`, inner: s.innerHTML };
    icons.set(sel, icon);
    return icon;
  };
  const say = (/** @type {string} */ m) => { if (!said.has(m)) { said.add(m); console.error(m); } };
  /** @param {string | null} c */
  const put = (c) => {
    if (c) { if (scroller.style.getPropertyValue("--study-cursor") !== c) scroller.style.setProperty("--study-cursor", c); }
    else if (scroller.style.getPropertyValue("--study-cursor")) scroller.style.removeProperty("--study-cursor");
    if (scroller.classList.contains("study-cursor") !== !!c) scroller.classList.toggle("study-cursor", !!c);
  };
  return {
    /** @param {readonly StudyCursor[] | undefined} cursors @param {AbortSignal} signal */
    mount(cursors, signal) {
      declared = cursors; icons.clear(); said.clear();
      signal.addEventListener("abort", () => { declared = undefined; icons.clear(); put(null); });
    },
    // the icons a panel of the study's in a frame of its own holds, in the order the cursors are declared
    /** @param {readonly (Icon | null)[]} drawn */
    drawn(drawn) {
      declared?.forEach((c, i) => { const icon = drawn[i]; if ("icon" in c && icon) icons.set(c.icon, icon); });
      this.paint(held);
    },
    /** @param {(state: string) => boolean} holds */
    paint(holds) { held = holds; put(cursorOf(declared, holds, svgOf, say)); },
  };
}
