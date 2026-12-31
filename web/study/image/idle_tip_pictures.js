// The pictures of the empty viewer's tips (req/shell/image/tips): each a part of the page drawn as it looks, in the
// page's colours, with a little of what surrounds it. A tip teaching an act plays it: the pointer comes and clicks, or the
// key goes down, and what it does shows; one that only names a thing stands still, an arrow to it. While animations are
// off each is still on its most telling frame, the act done. Their stylesheet plays them.
"use strict";
import { html } from "../../base/dom.js";
import { CAP, CAP_SHADES, capBody } from "../key_caps.js";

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
// the area map's 4 by 4 areas: six done, two begun, the rest not started
const AREAS = Array.from({ length: 16 }, (_, i) => html`<rect class="tp-area${i < 6 ? " tp-done" : i < 8 ? " tp-part" : ""}" x="${4 + (i % 4) * 21.5}" y="${4 + Math.floor(i / 4) * 21.5}" width="21.5" height="21.5"/>`);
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

// a picture's frame, as wide as the card
/** @param {unknown} inner */
const wide = (inner) => html`<svg class="tp-pic tp-wide" viewBox="0 0 400 110" aria-hidden="true">${inner}</svg>`;
// the pointer coming to (x, y) and clicking there; two: by way of a first click, which the stylesheet places by the demo
/** @param {number} x @param {number} y @param {boolean} [two] */
const pointer = (x, y, two = false) => html`<g transform="translate(${x} ${y})"><g class="${two ? "tp-two" : "tp-moving"}"><circle class="tp-click" r="7"/><path class="tp-pointer" d="${POINTER}"/></g></g>`;
/** @param {number} x @param {number} y @param {number} w @param {string} [c] */
const line = (x, y, w, c = "tp-skel-line") => html`<rect class="${c}" x="${x}" y="${y}" width="${w}" height="4" rx="2"/>`;
/** @param {number} x @param {number} y @param {string} s @param {string} [c] */
const say = (x, y, s, c = "tp-label") => html`<text class="${c}" x="${x}" y="${y}">${s}</text>`;
/** @param {number} x @param {number} y @param {number} w @param {number} h */
const panel = (x, y, w, h) => html`<rect class="tp-panel" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`;
/** @param {number} x @param {number} y @param {number} s */
const thumb = (x, y, s) => html`<rect class="tp-image" x="${x}" y="${y}" width="${s * 120}" height="${s * 72}" rx="2"/>${cells(x, y, s)}`;
/** @param {number} x @param {number} y @param {number} s @param {readonly number[][]} [of] */
const marks = (x, y, s, of = CELLS) => html`<g class="tp-marks" transform="translate(${x} ${y}) scale(${s})">${of.map(([cx, cy, rx, ry]) => html`<ellipse cx="${cx}" cy="${cy}" rx="${rx + 2}" ry="${ry + 2}"/>`)}</g>`;
// a tag, as the page draws one
/** @param {number} x @param {number} y @param {string} s @param {number} [w] */
const tag = (x, y, s, w = 34) => html`<rect class="tp-tag" x="${x}" y="${y}" width="${w}" height="13" rx="6.5"/><text class="tp-tag-text" x="${x + w / 2}" y="${y + 9.5}">${s}</text>`;
const FOLDER = "M0 2 a1.5 1.5 0 0 1 1.5 -1.5 H5 L6.5 2.5 H12.5 a1.5 1.5 0 0 1 1.5 1.5 V10 a1.5 1.5 0 0 1 -1.5 1.5 H1.5 A1.5 1.5 0 0 1 0 10 Z";
const TORN = "M262 20 C300 8 340 14 352 36 C364 60 336 92 298 92 C268 92 248 72 248 48 C248 34 252 26 262 20 Z";
// the status bar's icon, online and offline, as the page's own
const ONLINE = html`<path class="tp-icon" d="M1.5 6.3a9.3 9.3 0 0 1 13 0M3.7 8.8a6.1 6.1 0 0 1 8.6 0M5.9 11.2a2.9 2.9 0 0 1 4.2 0"/><circle class="tp-dim" cx="8" cy="13.4" r="1"/>`;
const OFFLINE = html`<path class="tp-icon tp-off" d="M6.2 4.4a4.1 4.1 0 0 1 6 2.9 2.6 2.6 0 0 1 .9 4.9M10.8 12.6H4.6a3 3 0 0 1-.6-5.9M2 2l12 12"/>`;
// an image's row in a list
/** @param {number} x @param {number} y @param {number} i */
const hideRow = (x, y, i) => html`${thumb(x, y, 0.24)}${line(x + 38, y + 7, [84, 66, 76][i])}`;
const CHECK = "M0 3 L3 6 L8 0";
// the page small, light or dark whatever the page's own theme
/** @param {boolean} dark */
const PAGE = (dark) => html`<g class="${dark ? "tp-night" : "tp-day"}"><rect class="tp-p-bg" width="150" height="90" rx="5"/><rect class="tp-p-panel" width="150" height="16" rx="5"/><rect class="tp-p-line" x="8" y="6" width="34" height="4" rx="2"/>
${[24, 44, 64].map((y) => html`<rect class="tp-p-panel" x="8" y="${y}" width="42" height="15" rx="3"/><rect class="tp-p-line" x="13" y="${y + 5}" width="20" height="4" rx="2"/>`)}<rect class="tp-p-panel" x="58" y="24" width="84" height="58" rx="3"/>${dark ? html`<circle class="tp-p-line" cx="138" cy="8" r="3.5"/>` : html`<path class="tp-p-line" d="M139 4.5 a4 4 0 1 0 3 6 a3.4 3.4 0 0 1 -3 -6 Z"/>`}</g>`;
const LAPTOP = html`<path class="tp-dim" d="M-14 94 H164 L158 100 H-8 Z"/><rect class="tp-screen" x="-3" y="-3" width="156" height="96" rx="7"/>`;

/** @type {Record<NonNullable<Tip["demo"]>, (at: { study: string, store: string }) => Markup>} */
export const PICTURES = {
  // the model alone, the image bare, the markings blinking: one picture, a key pressed in each loop
  alone: () => CELL_DEMO, markings: () => CELL_DEMO, blink: () => CELL_DEMO,
  // two channels, the first going and coming as its key is held
  channel: () => CHANNEL_DEMO,

  // the browser's address bar, the page's address in it as the browser writes it, arrows to the study and the image
  address: ({ study }) => html`<div class="tp-browser"><div class="tp-tabs"><span class="tp-tab"><i class="tp-favicon"></i><i class="tp-skel"></i></span></div>
<div class="tp-bar"><span class="tp-nav">‹ › ↻</span><span class="tp-url"><svg class="tp-lock" viewBox="0 0 10 12" aria-hidden="true"><rect x="1" y="5" width="8" height="7" rx="1"/><path d="M3 5V3.5a2 2 0 0 1 4 0V5"/></svg><span class="tp-host">rauntruth.com/app/</span><span class="tp-at"><span class="tp-study">${study}</span>${ARROW_UP}<em>study</em></span>#<span class="tp-at">3fa9c21${ARROW_UP}<em>image</em></span>+model</span></div></div>`,

  // the viewer's bottom left corner, where the keys that act now are listed: the pointer clicks one, and it acts
  keys: () => wide(html`<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
${thumb(170, 12, 1.15)}<g class="tp-after">${marks(170, 12, 1.15)}</g>
<g transform="translate(14 58)"><rect class="tp-tile" width="40" height="40" rx="4"/><g class="tp-ring">${[[11, 12, 5], [28, 10, 4], [20, 22, 6]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}"/>`)}</g><rect class="tp-tile-label" y="30" width="40" height="10" rx="2"/><text class="tp-tile-text" x="20" y="38.5">Model</text><rect class="tp-badge" x="33" y="-4" width="11" height="11" rx="2"/><text class="tp-badge-text" x="38.5" y="5">Q</text></g>
<g transform="translate(66 58)"><rect class="tp-tile" width="40" height="40" rx="4"/><g class="tp-dots">${[[11, 12, 5], [28, 10, 4], [20, 22, 6]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}"/>`)}</g><g class="tp-after"><rect class="tp-tile-on" width="40" height="40" rx="4"/></g><rect class="tp-tile-label" x="-4" y="30" width="48" height="10" rx="2"/><text class="tp-tile-text" x="20" y="38.5">Markings</text><rect class="tp-badge" x="33" y="-4" width="11" height="11" rx="2"/><text class="tp-badge-text" x="38.5" y="5">W</text></g>
${pointer(88, 74)}`),

  // the same three keys, an old keyboard's and a laptop's in turn
  keylooks: () => html`${["keyboard", "laptop"].map((look) => html`<div class="keys-legend tp-look-${look}" data-keys-look="${look}">${CAP_SHADES}<div class="key-tiles">${[["1", "Red", true], ["2", "Green", false], ["3", "Blue", true]].map(([k, name, on]) => html`<div class="key-row key-tile" data-channel="${k}"><span class="key-chip" aria-pressed="${String(on)}">${capBody(CAP)}<span class="key-thumb"></span><span class="key-label">${name}</span></span><kbd class="key-hint">${k}</kbd></div>`)}</div></div>`)}`,

  // the left bar's boxes, each with its coloured left edge: the pointer comes to one, and its reason shows in a bubble
  edges: () => wide(html`${[["Image", 8, "tp-yes"], ["Analysis", 40, "tp-warn"], ["Summary", 72, "tp-yes"]].map(([name, y, edge]) => html`<g transform="translate(70 ${y})"><rect class="tp-panel" width="150" height="26" rx="6"/><path class="tp-edge ${edge}" d="M3 2 V24"/><text class="tp-title" x="12" y="17">${name}</text></g>`)}
<circle class="tp-alert" cx="72" cy="42" r="5"/><text class="tp-alert-text" x="72" y="45">!</text>
<g class="tp-after"><g transform="translate(232 40)"><rect class="tp-bubble" width="140" height="28" rx="5"/><rect class="tp-skel-line" x="8" y="8" width="120" height="4" rx="2"/><rect class="tp-skel-line" x="8" y="16" width="80" height="4" rx="2"/></g></g>
<g transform="translate(74 47)"><g class="tp-moving"><path class="tp-pointer" d="${POINTER}"/></g></g>`),

  // Edit History, the Common Model's edits in blue and this device's in orange: a click on an earlier row, and the image
  // is as it was then
  history: () => wide(html`<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
${thumb(20, 12, 1.15)}${marks(20, 12, 1.15, CELLS.slice(0, 2))}<g class="tp-before">${marks(20, 12, 1.15, CELLS.slice(2))}</g>
<g transform="translate(250 8)"><rect class="tp-panel" width="138" height="70" rx="6"/><text class="tp-head-text" x="8" y="14">Edit History</text>
${[["tp-shared", 22, "tp-after"], ["tp-shared", 33, ""], ["tp-local", 44, ""], ["tp-local", 55, "tp-before"]].map(([c, y, here]) => html`<g transform="translate(4 ${y})">${here ? html`<g class="${here}"><rect class="tp-here" x="-2" y="-2" width="134" height="10" rx="2"/><circle class="tp-dot" cx="5" cy="3" r="2.2"/></g>` : ""}<rect class="tp-skel-line" x="12" y="1" width="76" height="4" rx="2"/><rect class="tp-when ${c}" x="96" y="1" width="30" height="4" rx="2"/></g>`)}</g>
<g transform="translate(326 84)">${UNDO_BAR(true)}</g>
${pointer(300, 34)}`),

  // the area map, its areas done, begun and not started: a click on one, and the viewer goes there
  areas: () => wide(html`<rect class="tp-stage" x="0.5" y="0.5" width="399" height="109" rx="8"/>
<g transform="translate(12 10)"><rect class="tp-panel" width="94" height="94" rx="6"/><rect class="tp-image" x="4" y="4" width="86" height="86"/>${cells(4, 10, 0.7)}
${AREAS}<g class="tp-before"><rect class="tp-area tp-now" x="68.5" y="25.5" width="21.5" height="21.5"/></g><g class="tp-after"><rect class="tp-area tp-now" x="25.5" y="47" width="21.5" height="21.5"/></g></g>
<rect class="tp-image" x="190" y="8" width="150" height="94" rx="3"/><g class="tp-before">${cells(200, 14, 1.1)}</g>
<g class="tp-after"><g class="tp-cells"><ellipse cx="225" cy="40" rx="22" ry="15"/><ellipse cx="298" cy="66" rx="25" ry="17"/></g></g><rect class="tp-areaframe" x="190" y="8" width="150" height="94" rx="3"/>
${pointer(48, 68)}`),

  // Damaged areas' + clicked, and the torn part lassoed on the image: darkened inside its dotted line
  damaged: () => wide(html`${panel(0.5, 8, 138, 30)}${say(12, 27, "Damaged areas")}<path class="tp-icon tp-now" d="M124 17 V29 M118 23 H130"/>
<rect class="tp-image" x="160" y="0.5" width="239" height="109" rx="8"/>${cells(170, 6, 1)}${cells(270, 26, 1)}
<path class="tp-lasso" pathLength="1" d="${TORN}"/><path class="tp-damaged tp-then" d="${TORN}"/>
<g transform="translate(262 20)"><g class="tp-lassoing"><circle class="tp-click" r="7"/><path class="tp-pointer" d="${POINTER}"/></g></g>`),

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
<g class="tp-cube"><rect class="tp-page" width="120" height="72"/>${BLOCK}</g></svg>${key("E")}`,

  // [4] from the area being worked to the whole image, the area framed in it, and back
  whole: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-image" width="120" height="72"/>
<g class="tp-wholeimg">${cells(0, 0, 1)}${cells(60, 30, 0.6)}<rect class="tp-areaframe" x="52" y="30" width="34" height="22"/></g>
<g class="tp-areaview"><rect class="tp-image" width="120" height="72"/>${cells(-60, -60, 2.2)}<rect class="tp-areaframe" x="2" y="2" width="116" height="68"/></g></svg>${key("T")}`,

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

  // [Ctrl]+[Z] takes the last edit back, [Ctrl]+[Y] makes it again
  undo: () => html`<svg class="tip-pic tp-pic" viewBox="0 0 120 72" aria-hidden="true"><rect class="tp-image" width="120" height="72"/>${cells(0, 0, 1)}${marks(0, 0, 1, CELLS.slice(0, 4))}
<g class="tp-undone">${marks(0, 0, 1, CELLS.slice(4))}</g></svg><span class="tp-keys"><kbd class="tp-key tp-ctrl">Ctrl</kbd><span class="tp-keyrow"><kbd class="tp-key tp-z">Z</kbd><kbd class="tp-key tp-y">Y</kbd></span></span>`,

  // the image closed with edits on it, opened again bare, and Resume bringing them back
  resume: () => wide(html`${panel(0.5, 14, 150, 80)}${say(12, 33, "Analysis", "tp-title")}<rect class="tp-primary" x="12" y="50" width="70" height="26" rx="6"/>${say(47, 67, "Resume", "tp-primary-text")}
<rect class="tp-stage" x="170" y="0.5" width="229" height="109" rx="8"/><g class="tp-closing">${thumb(200, 8, 1.3)}</g><g class="tp-kept">${marks(200, 8, 1.3)}</g>${pointer(62, 66)}`),

  // the Image box's selector clicked, the images opened lately under it, and one of them opened
  recents: () => wide(html`${panel(0.5, 0.5, 190, 109)}<rect class="tp-field" x="10" y="10" width="170" height="20" rx="5"/>${line(18, 18, 76)}<path class="tp-dim" d="M164 18 H172 L168 23 Z"/>
<g class="tp-r1"><rect class="tp-bubble" x="10" y="33" width="170" height="70" rx="5"/><rect class="tp-here tp-r2" x="13" y="57" width="164" height="21" rx="3"/>${[["5m", 36], ["2h", 58], ["3d", 80]].map(([ago, y]) => html`${thumb(18, Number(y) + 3, 0.2)}${line(50, Number(y) + 8, 78)}${say(170, Number(y) + 14, String(ago), "tp-ago")}`)}</g>
<rect class="tp-stage" x="210" y="0.5" width="189" height="109" rx="8"/><g class="tp-r2">${thumb(232, 10, 1.25)}</g>${pointer(120, 68, true)}`),

  // a tag above the list clicked, and only the images that hold it left
  filter: () => wide(html`${panel(60, 0.5, 280, 109)}<g class="tp-before">${tag(72, 8, "mouse", 40)}</g><g class="tp-after tp-tag-on">${tag(72, 8, "mouse", 40)}</g>${tag(118, 8, "40x")}
<g class="tp-before">${[28, 48, 68, 88].map((y, i) => html`${thumb(72, y, 0.22)}${line(106, y + 6, [110, 84, 122, 96][i])}${i % 2 ? tag(290, y + 1, "40x") : tag(284, y + 1, "mouse", 40)}`)}</g>
<g class="tp-after">${[28, 48].map((y, i) => html`${thumb(72, y, 0.22)}${line(106, y + 6, [110, 122][i])}${tag(284, y + 1, "mouse", 40)}`)}</g>${pointer(94, 15)}`),

  // Image Properties... clicked, and what the file says under it
  properties: () => wide(html`${panel(70, 0.5, 260, 109)}<rect class="tp-field" x="82" y="8" width="180" height="18" rx="5"/>${line(90, 15, 90)}${say(82, 44, "Image Properties...")}
<g class="tp-after">${[["Size", "2048 × 2048", 61], ["Channels", "3", 79], ["Pixel size", "0.16 µm", 97]].map(([k, v, y]) => html`${say(92, Number(y), String(k), "tp-faint")}${say(170, Number(y), String(v))}`)}</g>${pointer(130, 41)}`),

  // the Image box's download icon clicked, and the file coming down to the computer
  download: () => wide(html`${panel(40, 30, 170, 50)}${line(54, 53, 92)}<path class="tp-icon tp-now" d="M186 46 V58 M181 54 L186 59 L191 54 M178 63 H194"/>
<g transform="translate(270 12)"><path class="tp-dim" d="M-8 80 H88 L82 86 H-2 Z"/><rect class="tp-stage" width="80" height="78" rx="5"/></g>
<g class="tp-fly">${thumb(280, 28, 0.5)}</g>${pointer(187, 55)}`),

  // the status bar's online icon clicked, the study kept, and the connection gone with the image still there
  offline: () => wide(html`<rect class="tp-stage" x="0.5" y="0.5" width="399" height="86" rx="8"/>${thumb(60, 8, 0.98)}<rect class="tp-panel" x="0.5" y="88" width="399" height="21" rx="4"/>
<g transform="translate(330 90.5)"><g class="tp-b2">${ONLINE}</g><g class="tp-r2">${OFFLINE}</g></g>
<g class="tp-r1"><rect class="tp-bubble" x="236" y="36" width="140" height="44" rx="5"/>${line(268, 48, 90)}${line(268, 60, 64)}<path class="tp-check" transform="translate(248 50)" d="${CHECK}"/></g><g transform="translate(338 99)"><g class="tp-once"><circle class="tp-click" r="7"/><path class="tp-pointer" d="${POINTER}"/></g></g>`),

  // the header's switch clicked, and the page dark
  dark: () => wide(html`<g transform="translate(110 4) scale(1.13)"><g class="tp-before">${PAGE(false)}</g><g class="tp-after">${PAGE(true)}</g></g>${pointer(267, 14)}`),

  // signed in, the page made dark on one computer, and dark on the other
  travel: () => wide(html`<g transform="translate(22 6)">${LAPTOP}${PAGE(false)}<g class="tp-r1">${PAGE(true)}</g></g><g transform="translate(228 6)">${LAPTOP}${PAGE(false)}<g class="tp-r2">${PAGE(true)}</g></g>
<g class="tp-sent"><path class="tp-cloud" d="M190 62 a7 7 0 0 1 2 -13.5 a9 9 0 0 1 17 1.5 a6 6 0 0 1 -1 12 Z"/></g><g transform="translate(161 15)"><g class="tp-once"><circle class="tp-click" r="7"/><path class="tp-pointer" d="${POINTER}"/></g></g>`),

  // the study switcher clicked, and Add my Study at the end of its menu
  addstudy: () => wide(html`${panel(90, 0.5, 220, 24)}<rect class="tp-tile" x="98" y="7" width="11" height="11" rx="2"/>${line(116, 11, 70)}<path class="tp-dim" d="M196 10 H204 L200 15 Z"/>
<g class="tp-r1"><rect class="tp-bubble" x="98" y="28" width="170" height="80" rx="6"/>${[36, 52, 68].map((y, i) => html`<rect class="tp-tile" x="108" y="${y}" width="9" height="9" rx="2"/>${line(124, y + 3, [84, 66, 92][i])}`)}<path class="tp-sep" d="M98 84 H268"/><rect class="tp-here tp-r2" x="101" y="87" width="164" height="18" rx="4"/>${say(108, 100, "+ Add my Study", "tp-link")}</g>${pointer(172, 98, true)}`),

  // a colour chosen in Study Setup, and the live picture beside it drawn with it
  looks: () => wide(html`${panel(40, 0.5, 320, 109)}${say(54, 59, "Marks")}<rect class="tp-panel" x="110" y="45" width="40" height="20" rx="4"/><g class="tp-before"><rect class="tp-mark-fill" x="115" y="50" width="30" height="10"/></g><g class="tp-after"><rect class="tp-pink-fill" x="115" y="50" width="30" height="10"/></g>
${thumb(190, 10, 1.25)}<g class="tp-before">${marks(190, 10, 1.25)}</g><g class="tp-after tp-chosen">${marks(190, 10, 1.25)}</g>${pointer(132, 57)}`),

  // a tag put on a folder, and on every image in it
  tagfolder: () => wide(html`${panel(60, 0.5, 280, 109)}<path class="tp-folder" transform="translate(74 9)" d="${FOLDER}"/>${line(96, 13, 70)}<g class="tp-before">${say(294, 19, "Add", "tp-link")}</g><g class="tp-after">${tag(284, 8, "mouse", 40)}</g>
<path class="tp-sep" d="M60 28 H340"/>${[36, 60, 84].map((y, i) => html`${thumb(92, y, 0.25)}${line(130, y + 7, [96, 74, 108][i])}<g class="tp-after">${tag(284, y + 2, "mouse", 40)}</g>`)}${pointer(302, 16)}`),

  // an image hidden in Study Setup: still in place there, and gone from what the members see
  hide: () => wide(html`${panel(0.5, 0.5, 220, 109)}${say(12, 17, "Study Setup", "tp-head-text")}${panel(250, 0.5, 149, 109)}${say(262, 17, "Members see", "tp-head-text")}
<rect class="tp-here" x="6" y="44" width="209" height="21" rx="3"/>${[24, 46, 68].map((y, i) => (i === 1
    ? html`<g class="tp-before">${hideRow(12, y, i)}${hideRow(262, y, i)}</g><g class="tp-after"><g class="tp-hidden">${hideRow(12, y, i)}</g>${hideRow(262, y, 2)}</g>`
    : html`${hideRow(12, y, i)}${i ? html`<g class="tp-before">${hideRow(262, y, i)}</g>` : hideRow(262, y, i)}`))}
<rect class="tp-field" x="13" y="93" width="10" height="10" rx="2"/><path class="tp-check tp-after" transform="translate(14.5 95)" d="${CHECK}"/>${say(30, 102, "Hidden from members")}${pointer(18, 98)}`),

  // someone added to the sharing of the study's folder, and in the study from then on
  sharing: ({ store }) => wide(html`${panel(0.5, 8, 160, 94)}<path class="tp-folder" transform="translate(12 20)" d="${FOLDER}"/>${say(34, 30, store, "tp-title")}<circle class="tp-blue" cx="22" cy="54" r="8"/>${line(38, 52, 70)}<g class="tp-r1"><circle class="tp-orange" cx="22" cy="82" r="8"/>${line(38, 80, 84)}</g>
<rect class="tp-primary" x="112" y="16" width="40" height="20" rx="5"/>${say(132, 30, "Share", "tp-primary-text")}<g class="tp-sent">${arrow(172, 55, 206, 55)}</g>
${panel(220, 8, 179, 94)}${say(232, 30, "People & sharing", "tp-title")}<circle class="tp-blue" cx="242" cy="54" r="8"/>${line(258, 52, 70)}<path class="tp-check" transform="translate(372 51)" d="${CHECK}"/><g class="tp-r2"><circle class="tp-orange" cx="242" cy="82" r="8"/>${line(258, 80, 84)}<path class="tp-check" transform="translate(372 79)" d="${CHECK}"/></g><g transform="translate(138 28)"><g class="tp-once"><circle class="tp-click" r="7"/><path class="tp-pointer" d="${POINTER}"/></g></g>`),

  // the storage systems a study's images may be in, and the images from them
  stores: () => wide(html`${panel(60, 6, 96, 44)}<use href="#remote-logo" x="93" y="15" width="30" height="26"/>${panel(60, 58, 96, 44)}<use href="#dropbox-logo" x="93" y="67" width="30" height="26"/>${arrow(164, 28, 214, 46, -6)}${arrow(164, 80, 214, 62, 6)}${panel(222, 8, 130, 94)}${cells(232, 16, 0.92)}`),

  // GitHub's Star clicked, and the star filled
  star: () => wide(html`${panel(110, 30, 180, 50)}${line(124, 53, 60)}<rect class="tp-field" x="206" y="42" width="72" height="26" rx="6"/><g class="tp-before"><path class="tp-star" transform="translate(222 55)" d="${STAR}"/>${say(236, 59, "Star")}</g><g class="tp-after"><path class="tp-star tp-star-on" transform="translate(222 55)" d="${STAR}"/>${say(236, 59, "Starred")}</g>${pointer(226, 58)}`),
};

const STAR = "M0 -7 L2 -2.2 L7 -2 L3.2 1.2 L4.4 6 L0 3.4 L-4.4 6 L-3.2 1.2 L-7 -2 L-2 -2.2 Z";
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
// two channels over each other, each in its own colour
const CHANNEL_DEMO = html`<svg class="tip-pic" viewBox="0 0 120 72" aria-hidden="true">
<rect class="tip-bg" width="120" height="72"/>
<g class="tip-second">${[[16, 58], [44, 14], [66, 34], [104, 52]].map(([x, y]) => html`<circle cx="${x}" cy="${y}" r="7"/>`)}</g>
<g class="tip-cells">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`)}</g>
</svg><kbd class="tip-key"></kbd>`;
