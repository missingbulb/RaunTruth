// The pictures of the empty viewer's tips (req/shell/image/tips): each a part of the page drawn as it looks, in the
// page's colours, with a little of what surrounds it and an arrow to what the tip names; moving only where the tip
// teaches an act, and still on its most telling frame while animations are off. Their stylesheet plays them.
"use strict";
import { html } from "../../base/dom.js";

/** @import { Markup } from "../../base/dom.js" */
/** @import { Tip } from "../../base/tips.js" */

// an arrow from (x1, y1) to (x2, y2), bowed by bend, its head at the end
/** @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 @param {number} [bend] */
function arrow(x1, y1, x2, y2, bend = 0) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const cx = mx - (dy / len) * bend, cy = my + (dx / len) * bend;
  const a = Math.atan2(y2 - cy, x2 - cx), h = 7, w = 0.45;
  const p = (/** @type {number} */ t) => `${(x2 - h * Math.cos(a + t)).toFixed(1)} ${(y2 - h * Math.sin(a + t)).toFixed(1)}`;
  return html`<g class="tp-arrow"><path d="M${x1} ${y1} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}"/><path class="tp-head" d="M${x2} ${y2} L${p(w)} L${p(-w)} Z"/></g>`;
}

// a field of cells, as an image of the studies shows them
const CELLS = [[22, 22, 9, 7], [58, 38, 11, 8], [94, 20, 8, 6], [36, 58, 9, 6], [98, 54, 10, 7]];
/** @param {number} x @param {number} y @param {number} s */
const cells = (x, y, s) => html`<g class="tp-cells" transform="translate(${x} ${y}) scale(${s})">${CELLS.map(([cx, cy, rx, ry]) => html`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`)}</g>`;
// the area map's 4 by 4 areas: six done, two begun, the rest not started, the eighth the one on show
const AREAS = Array.from({ length: 16 }, (_, i) => html`<rect class="tp-area${i < 6 ? " tp-done" : i < 8 ? " tp-part" : ""}${i === 7 ? " tp-now" : ""}" x="${4 + (i % 4) * 21.5}" y="${4 + Math.floor(i / 4) * 21.5}" width="21.5" height="21.5"/>`);
const POINTER = "M0 0 L0 15 L4 11.5 L7 18 L9.5 17 L6.6 10.6 L11.5 10.6 Z";
const KEY_ICONS = html`<g class="tp-icon"><path d="M8 4 L4 8 L8 12 M4 8 H13"/></g>`;

/** @type {Record<NonNullable<Tip["demo"]>, (at: { study: string }) => Markup>} */
export const PICTURES = {
  // the model alone, the image bare, the markings blinking: one picture, a key pressed in each loop
  alone: () => CELL_DEMO, markings: () => CELL_DEMO, blink: () => CELL_DEMO,

  // the browser's address bar, the page's address in it as the browser writes it, arrows to the study and the image
  address: ({ study }) => html`<div class="tp-browser"><div class="tp-tabs"><span class="tp-tab"><i class="tp-favicon"></i><i class="tp-skel"></i></span></div>
<div class="tp-bar"><span class="tp-nav">‹ › ↻</span><span class="tp-url"><svg class="tp-lock" viewBox="0 0 10 12" aria-hidden="true"><rect x="1" y="5" width="8" height="7" rx="1"/><path d="M3 5V3.5a2 2 0 0 1 4 0V5"/></svg><span class="tp-host">rauntruth.com/app/</span><span class="tp-at"><span class="tp-study">${study}</span>${ARROW_UP}<em>study</em></span>#<span class="tp-at">3fa9c21${ARROW_UP}<em>image</em></span>+model</span></div></div>`,

  // the viewer's bottom left corner, where the keys that act now are listed
  keys: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
<rect class="tp-image" x="170" y="18" width="70" height="44"/>${cells(170, 18, 0.55)}
<g transform="translate(16 64)"><rect class="tp-tile" width="34" height="34" rx="4"/><g class="tp-ring">${[[9, 11, 4], [23, 9, 3.5], [17, 20, 5]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}"/>`)}</g><rect class="tp-tile-label" y="25" width="34" height="9" rx="2"/><text class="tp-tile-text" x="17" y="32.5">Model</text><rect class="tp-badge" x="28" y="-4" width="10" height="10" rx="2"/><text class="tp-badge-text" x="33" y="4">1</text></g>
<g transform="translate(58 64)"><rect class="tp-tile tp-tile-on" width="34" height="34" rx="4"/><g class="tp-dots">${[[9, 11, 4], [23, 9, 3.5], [17, 20, 5]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}"/>`)}</g><rect class="tp-tile-label tp-on" x="-3" y="25" width="40" height="9" rx="2"/><text class="tp-tile-text" x="17" y="32.5">Markings</text><rect class="tp-badge tp-on" x="28" y="-4" width="10" height="10" rx="2"/><text class="tp-badge-text" x="33" y="4">2</text></g>
<g transform="translate(330 78)"><rect class="tp-panel" width="58" height="22" rx="4"/><g class="tp-icon" transform="translate(4 3)">${KEY_ICONS}</g><g class="tp-icon" transform="translate(37 3) scale(-1 1) translate(-13 0)">${KEY_ICONS}</g><path class="tp-icon" d="M42 7 H52 M42 11 H52 M42 15 H52"/></g>
${arrow(150, 50, 100, 72, -14)}</svg>`,

  // the left bar's boxes, each with its coloured left edge, the pointer on one and its reason in a bubble
  edges: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
${[["Image", 8, "tp-yes"], ["Analysis", 40, "tp-warn"], ["Summary", 72, "tp-yes"]].map(([name, y, edge]) => html`<g transform="translate(70 ${y})"><rect class="tp-panel" width="150" height="26" rx="6"/><path class="tp-edge ${edge}" d="M3 2 V24"/><text class="tp-title" x="12" y="17">${name}</text></g>`)}
<path class="tp-pointer" transform="translate(74 52)" d="${POINTER}"/>
<g transform="translate(232 40)"><rect class="tp-bubble" width="140" height="28" rx="5"/><rect class="tp-skel-line" x="8" y="8" width="120" height="4" rx="2"/><rect class="tp-skel-line" x="8" y="16" width="80" height="4" rx="2"/></g>
${arrow(14, 96, 66, 58, 18)}</svg>`,

  // Edit History, opened from the viewer's bottom right: the Common Model's edits in blue, this device's in orange
  history: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
<g transform="translate(250 8)"><rect class="tp-panel" width="138" height="70" rx="6"/><text class="tp-head-text" x="8" y="14">Edit History</text>
${[["tp-blue", 22], ["tp-blue", 33], ["tp-orange", 44], ["tp-orange", 55]].map(([c, y]) => html`<g transform="translate(8 ${y})"><circle class="${c}" cx="3" cy="4" r="3"/><rect class="tp-skel-line" x="10" y="2" width="${Number(y) % 2 ? 90 : 110}" height="4" rx="2"/></g>`)}</g>
<g transform="translate(330 84)"><rect class="tp-panel" width="58" height="22" rx="4"/><g class="tp-icon" transform="translate(4 3)">${KEY_ICONS}</g><g class="tp-icon" transform="translate(37 3) scale(-1 1) translate(-13 0)">${KEY_ICONS}</g><path class="tp-icon tp-now" d="M42 7 H52 M42 11 H52 M42 15 H52"/></g>
${arrow(262, 96, 324, 96, 0)}</svg>`,

  // the area map at the viewer's bottom left: areas done, begun and not started, the one on show ringed
  areas: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
<g transform="translate(12 10)"><rect class="tp-panel" width="94" height="94" rx="6"/><rect class="tp-image" x="4" y="4" width="86" height="86"/>${cells(4, 10, 0.7)}
${AREAS}</g>
${arrow(200, 40, 112, 56, 16)}</svg>`,

  // a damaged area on the image: darkened inside its dotted line
  damaged: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-image" x="0.5" y="0.5" width="399" height="109" rx="8"/>${cells(10, 6, 1.4)}${cells(200, 10, 1.3)}
<path class="tp-damaged" d="M196 14 C240 4 300 10 318 34 C334 60 300 98 252 96 C214 94 184 70 186 44 Z"/>
${arrow(120, 90, 190, 72, -14)}</svg>`,

  // a right-click on the image in edit mode: the pointer comes, and the edits' menu opens where it clicked
  rightclick: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-image" x="0.5" y="0.5" width="399" height="109" rx="8"/>${cells(20, 8, 1.3)}${cells(230, 12, 1.2)}
<g class="tp-menu" transform="translate(186 40)"><rect class="tp-panel" width="104" height="62" rx="5"/>${[10, 24, 38, 52].map((y, i) => html`<rect class="tp-skel-line" x="10" y="${y - 2}" width="${[70, 84, 60, 76][i]}" height="4" rx="2"/>`)}</g>
<g class="tp-moving"><circle class="tp-click" cx="186" cy="40" r="7"/><path class="tp-pointer" transform="translate(186 40)" d="${POINTER}"/></g></svg>`,

  // the left bar's edge dragged wider, and put back by a double-click on it
  leftbar: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-page" x="0.5" y="0.5" width="399" height="109" rx="8"/>
${[8, 40, 72].map((y) => html`<g transform="translate(10 ${y})"><rect class="tp-panel" width="220" height="26" rx="6"/><rect class="tp-skel-line" x="10" y="11" width="44" height="5" rx="2"/></g>`)}
<g class="tp-dragged"><rect class="tp-page" x="108" y="1" width="291" height="108"/><rect class="tp-stage" x="120" y="8" width="270" height="94" rx="6"/>${cells(200, 22, 0.75)}
<path class="tp-grip" d="M112 30 V80"/><path class="tp-pointer" transform="translate(110 52)" d="${POINTER}"/><circle class="tp-click" cx="110" cy="52" r="7"/></g>
${arrow(116, 18, 150, 18, 0)}</svg>`,

  // [3] switching a stack between the flat view and the 3D one
  stack: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-image" width="120" height="72"/>
<g class="tp-flat"><rect class="tp-slice" x="30" y="10" width="60" height="52"/>${cells(30, 10, 0.5)}</g>
<g class="tp-cube">${[0, 1, 2, 3].map((i) => html`<path class="tp-slice" d="M${30} ${48 - i * 9} L${60} ${60 - i * 9} L${90} ${48 - i * 9} L${60} ${36 - i * 9} Z"/>`)}</g></svg>${key("3")}`,

  // [4] from the area being worked to the whole image, the area framed in it, and back
  whole: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-image" width="120" height="72"/>
<g class="tp-wholeimg">${cells(0, 0, 1)}${cells(60, 30, 0.6)}<rect class="tp-areaframe" x="52" y="30" width="34" height="22"/></g>
<g class="tp-areaview"><rect class="tp-image" width="120" height="72"/>${cells(-60, -60, 2.2)}<rect class="tp-areaframe" x="2" y="2" width="116" height="68"/></g></svg>${key("4")}`,

  // the 3D view turned, panned with [Shift] held, and seen from the top again with [R]
  turn3d: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-image" width="120" height="72"/>
<g class="tp-pan"><g class="tp-turn">${[0, 1, 2, 3].map((i) => html`<path class="tp-slice" d="M30 ${48 - i * 9} L60 ${60 - i * 9} L90 ${48 - i * 9} L60 ${36 - i * 9} Z"/>`)}</g></g>
<g class="tp-top"><rect class="tp-slice" x="34" y="10" width="52" height="52"/>${cells(34, 10, 0.44)}</g></svg><span class="tp-keys"><kbd class="tp-key tp-shift">Shift</kbd><kbd class="tp-key tp-r">R</kbd></span>`,
};

const ARROW_UP = html`<svg class="tp-arrow tp-up" viewBox="0 0 12 22" aria-hidden="true"><path d="M6 21 V3"/><path class="tp-head" d="M6 0 L10.5 7 L1.5 7 Z"/></svg>`;
/** @param {string} k */
const key = (k) => html`<kbd class="tip-key tp-key">${k}</kbd>`;

// the cells, the markings over them and the model alone, one cell the model missed
const CELL_DEMO = html`<svg class="tip-pic" viewBox="0 0 120 72" aria-hidden="true">
<rect class="tip-bg" width="120" height="72"/>
<g class="tip-cells">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`)}<ellipse cx="74" cy="62" rx="5" ry="4"/></g>
<g class="tip-marks">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx + 1.5}" ry="${ry + 1.5}"/>`)}</g>
<g class="tip-model">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx + 1}" ry="${ry + 1}"/>`)}</g>
</svg><kbd class="tip-key"></kbd>`;
