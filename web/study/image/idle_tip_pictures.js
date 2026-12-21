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
// the 3D view's stack: a solid block, the image on its top, its edges drawn
const BLOCK = html`<path class="tp-side" d="M30 30 L60 42 L60 60 L30 48 Z"/><path class="tp-side tp-dark" d="M60 42 L90 30 L90 48 L60 60 Z"/>
<path class="tp-image" d="M30 30 L60 18 L90 30 L60 42 Z"/><g transform="matrix(.5 -.2 .5 .2 30 30)">${cells(0, 0, 0.5)}</g>
<path class="tp-edge3d" d="M30 30 L60 18 L90 30 L90 48 L60 60 L30 48 Z M30 30 L60 42 L90 30 M60 42 V60"/>`;
const POINTER = "M0 0 L0 15 L4 11.5 L7 18 L9.5 17 L6.6 10.6 L11.5 10.6 Z";
// the viewer's undo, redo and Edit History buttons, at its bottom right
/** @param {boolean} here */
const UNDO_BAR = (here) => html`<rect class="tp-panel" width="62" height="22" rx="4"/>
<path class="tp-icon" d="M8 6 L5 9 L8 12 M5 9 H12 a3.5 3.5 0 0 1 0 7 H10"/><path class="tp-icon" d="M31 6 L34 9 L31 12 M34 9 H27 a3.5 3.5 0 0 0 0 7 H29"/>
<path class="tp-sep" d="M41 4 V18"/><path class="tp-icon${here ? " tp-now" : ""}" d="M49 7 H57 M49 11 H57 M49 15 H57 M45.5 7 h0.5 M45.5 11 h0.5 M45.5 15 h0.5"/>`;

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
<g transform="translate(14 58)"><rect class="tp-tile" width="40" height="40" rx="4"/><g class="tp-ring">${[[11, 12, 5], [28, 10, 4], [20, 22, 6]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}"/>`)}</g><rect class="tp-tile-label" y="30" width="40" height="10" rx="2"/><text class="tp-tile-text" x="20" y="38.5">Model</text><rect class="tp-badge" x="33" y="-4" width="11" height="11" rx="2"/><text class="tp-badge-text" x="38.5" y="5">1</text></g>
<g transform="translate(66 58)"><rect class="tp-tile tp-tile-on" width="40" height="40" rx="4"/><g class="tp-dots">${[[11, 12, 5], [28, 10, 4], [20, 22, 6]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}"/>`)}</g><rect class="tp-tile-label tp-on" x="-4" y="30" width="48" height="10" rx="2"/><text class="tp-tile-text" x="20" y="38.5">Markings</text><rect class="tp-badge tp-on" x="33" y="-4" width="11" height="11" rx="2"/><text class="tp-badge-text" x="38.5" y="5">2</text></g>
<g transform="translate(326 78)">${UNDO_BAR(false)}</g>
${arrow(150, 16, 110, 54, 14)}</svg>`,

  // the left bar's boxes, each with its coloured left edge, the pointer on one and its reason in a bubble
  edges: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
${[["Image", 8, "tp-yes"], ["Analysis", 40, "tp-warn"], ["Summary", 72, "tp-yes"]].map(([name, y, edge]) => html`<g transform="translate(70 ${y})"><rect class="tp-panel" width="150" height="26" rx="6"/><path class="tp-edge ${edge}" d="M3 2 V24"/><text class="tp-title" x="12" y="17">${name}</text></g>`)}
<circle class="tp-alert" cx="72" cy="42" r="5"/><text class="tp-alert-text" x="72" y="45">!</text>
<path class="tp-pointer" transform="translate(74 45)" d="${POINTER}"/>
<g transform="translate(232 40)"><rect class="tp-bubble" width="140" height="28" rx="5"/><rect class="tp-skel-line" x="8" y="8" width="120" height="4" rx="2"/><rect class="tp-skel-line" x="8" y="16" width="80" height="4" rx="2"/></g>
${arrow(16, 92, 66, 46, 18)}</svg>`,

  // Edit History, opened from the viewer's bottom right: the Common Model's edits in blue, this device's in orange
  history: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
<g transform="translate(250 8)"><rect class="tp-panel" width="138" height="70" rx="6"/><text class="tp-head-text" x="8" y="14">Edit History</text>
${[["tp-shared", 22, false], ["tp-shared", 33, false], ["tp-local", 44, true], ["tp-local", 55, false]].map(([c, y, here]) => html`<g transform="translate(4 ${y})">${here ? html`<rect class="tp-here" x="-2" y="-2" width="134" height="10" rx="2"/><circle class="tp-dot" cx="5" cy="3" r="2.2"/>` : ""}<rect class="tp-skel-line" x="12" y="1" width="76" height="4" rx="2"/><rect class="tp-when ${c}" x="96" y="1" width="30" height="4" rx="2"/></g>`)}</g>
<g transform="translate(326 84)">${UNDO_BAR(true)}</g>
${arrow(262, 95, 320, 95, 0)}</svg>`,

  // the area map at the viewer's bottom left: areas done, begun and not started, the one on show ringed
  areas: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
<g transform="translate(12 10)"><rect class="tp-panel" width="94" height="94" rx="6"/><rect class="tp-image" x="4" y="4" width="86" height="86"/>${cells(4, 10, 0.7)}
${AREAS}</g>
${arrow(200, 70, 112, 70, 10)}</svg>`,

  // a damaged area on the image: darkened inside its dotted line
  damaged: () => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">
<rect class="tp-image" x="0.5" y="0.5" width="399" height="109" rx="8"/>${cells(10, 6, 1.4)}${cells(200, 10, 1.3)}
<path class="tp-damaged" d="M196 14 C240 4 300 10 318 34 C334 60 300 98 252 96 C214 94 184 70 186 44 Z"/>
${arrow(140, 100, 190, 66, -12)}</svg>`,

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
<g class="tp-cube"><rect class="tp-page" width="120" height="72"/>${BLOCK}</g></svg>${key("3")}`,

  // [4] from the area being worked to the whole image, the area framed in it, and back
  whole: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-image" width="120" height="72"/>
<g class="tp-wholeimg">${cells(0, 0, 1)}${cells(60, 30, 0.6)}<rect class="tp-areaframe" x="52" y="30" width="34" height="22"/></g>
<g class="tp-areaview"><rect class="tp-image" width="120" height="72"/>${cells(-60, -60, 2.2)}<rect class="tp-areaframe" x="2" y="2" width="116" height="68"/></g></svg>${key("4")}`,

  // the 3D view turned, panned with [Shift] held, and seen from the top again with [R]
  turn3d: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-page" width="120" height="72"/>
<g class="tp-pan"><g class="tp-turn">${BLOCK}</g></g>
<g class="tp-top"><rect class="tp-image" x="36" y="12" width="48" height="48"/>${cells(36, 12, 0.4)}<rect class="tp-edge3d" x="36" y="12" width="48" height="48"/></g>
<path class="tp-pointer tp-drag3d" d="${POINTER}"/></svg><span class="tp-keys"><kbd class="tp-key tp-shift">Shift</kbd><kbd class="tp-key tp-r">R</kbd></span>`,

  // the 3D view scrolled: the wheel rolled up and down zooms, the thumb wheel turned sideways rolls the stack about the
  // line of sight
  scroll3d: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 162 96" aria-hidden="true"><rect class="tp-page" width="162" height="96"/>
<g transform="translate(0 8)"><g class="tp-zoomroll">${BLOCK}</g></g>
<g transform="translate(106 12)"><path class="tp-mouse" d="M18 2 C34 -1 44 10 45 26 C46 46 42 64 30 70 C20 74 10 70 8 62 C6 55 2 52 2 44 C2 36 6 32 8 26 C8 14 9 4 18 2 Z"/>
<path class="tp-mouse-line" d="M27 1 V22 M8 26 C20 22 34 22 45 24"/>
<rect class="tp-wheel" x="24" y="6" width="6" height="13" rx="3"/><path class="tp-wheel-stripes" d="M25 9 H29 M25 12.5 H29 M25 16 H29"/>
<rect class="tp-wheel" x="-1" y="38" width="11" height="5" rx="2.5"/><path class="tp-thumb-stripes" d="M2 39 V42 M4.5 39 V42 M7 39 V42"/>
<g class="tp-wheel-way tp-ud" data-way="up-down"><path d="M36 6 V18 M33.5 8.5 L36 6 L38.5 8.5 M33.5 15.5 L36 18 L38.5 15.5"/></g>
<g class="tp-wheel-way tp-sideways" data-way="sideways"><path d="M-3 49 H11 M-0.5 46.5 L-3 49 L-0.5 51.5 M8.5 46.5 L11 49 L8.5 51.5"/></g></g></svg>`,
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
