// The tips in the empty viewer (req/shell/image/tips, req/shell/image/idle): one tip at a time on the card in the viewer's
// middle, from the page's tips and the study's own, those that fit the study and the device and are not closed; paged
// with ‹ and ›, put away by Esc for this visit, kept from the next ones by its box, a key or a control's first use
// closing its tip; with tips off, nothing. It needs of the shell the settings' storage, what the study and the device have, and
// what Show me rings.
"use strict";
import { put } from "../../base/redrawn.js";
import { TIPS, TIPS_OFF } from "../../base/follows.js";
import { pageTips } from "../../base/tips.js";
import { after } from "../../base/pacing.js";
import { work } from "../../base/pending.js";
import { random } from "../../base/random.js";
import { busy } from "../actions.js";
import { drawTip } from "./tip_card.js";
import { ring } from "./tip_ring.js";

/** @import { Tip, TipNeed } from "../../base/tips.js" */
/** @import { Query } from "../../shell/page.js" */

// how long Copy link says Copied, or that it could not
const COPIED_MS = 2000;

// a tip's id among the closed tips: the page's by number, a study's by its code's id and its number
/** @param {Tip} t @param {string | null} study */
const idOf = (t, study) => (t.n >= 101 && study ? `tip-${study}-${t.n}` : `tip-${t.n}`);

/**
 * @param {{
 *   $: Query,
 *   readJSON: (key: string, fallback?: unknown) => unknown,
 *   writeJSON: (key: string, value: unknown) => void,
 *   noteJSON: (key: string, value: unknown) => void,
 *   store: () => string, stores: () => string,
 *   has: Record<TipNeed, () => boolean>,
 *   newcomer: boolean,
 * }} shell
 */
export function idleTips({ $, readJSON, writeJSON, noteJSON, store, stores, has, newcomer }) {
  let /** @type {Tip[]} */ studyTips = [], /** @type {string | null} */ study = null, /** @type {Tip | null} */ shown = null;
  const closed = () => new Set(/** @type {string[]} */ (readJSON(TIPS, [])));
  const off = () => readJSON(TIPS_OFF, false) === true;
  const all = () => [...pageTips().map((t) => ({ t, id: idOf(t, null) })), ...studyTips.map((t) => ({ t, id: idOf(t, study) }))];

  // put away: by Esc, until the next visit or tips are turned on again; ticked: turned off by the card's own box, which stays
  let putAway = false, ticked = false, wasOff = off();

  // a tip closed by using what it teaches waits for the user's next save
  /** @param {string} id */
  function close(id) {
    const was = closed();
    if (was.has(id)) return;
    noteJSON(TIPS, [...was, id]);
  }
  // the tips that fit now, in their order, paged round and round: what each needs is asked afresh each time, as a
  // sign-in may end after the card is drawn
  const fits = () => {
    const shut = closed();
    return all().filter(({ t, id }) => !shut.has(id) && (t.needs || []).every((n) => has[n]())).map(({ t }) => t);
  };
  // the tip shown first, at random, one that teaches a feature weighing three times one that does not; on a first visit one
  // for everyone, as a newcomer has no role in the study yet
  function choose() {
    const fit = fits(), forAll = newcomer ? fit.filter((t) => !t.for) : [], list = forAll.length ? forAll : fit, weights = list.map((t) => (t.retires ? 3 : 1)), sum = weights.reduce((a, b) => a + b, 0);
    let r = random() * sum;
    shown = list[Math.max(0, weights.findIndex((w) => (r -= w) < 0))] ?? null;
  }

  function draw() {
    const card = $("#idle-tip");
    const list = fits();
    if (shown && !list.includes(shown)) shown = list[0] ?? null;
    const isOff = off();
    if (wasOff && !isOff) putAway = false;
    wasOff = isOff;
    const t = putAway || (isOff && !ticked) ? null : shown;
    put(card, { hidden: !t });
    if (!t) return;
    put(card, { attrs: { "data-tip": String(t.n) } });
    drawTip({ role: $("#idle-tip-for"), n: $("#idle-tip-n"), title: $("#idle-tip-title"), demo: $("#idle-tip-demo"), text: $("#idle-tip-text") }, t, { study: study ?? "", store: store(), stores: stores() });
    put(/** @type {HTMLInputElement} */ ($("#idle-tip-off")), { checked: isOff });
    put($("#idle-tip-show"), { hidden: !t.show || !document.querySelector(t.show)?.checkVisibility() });
    put($("#idle-tip-copy"), { hidden: !t.copy });
    put($("#idle-tip-prev"), { disabled: list.length < 2 }); put($("#idle-tip-next"), { disabled: list.length < 2 });
  }

  /** @param {number} by */
  function step(by) {
    const list = fits(), i = shown ? list.indexOf(shown) : -1;
    if (list.length) shown = list[(i + by + list.length) % list.length];
    draw();
  }
  $("#idle-tip-prev").onclick = () => step(-1);
  $("#idle-tip-next").onclick = () => step(1);
  $("#idle-tip-off").onchange = (/** @type {Event} */ e) => {
    ticked = /** @type {HTMLInputElement} */ (e.target).checked;
    writeJSON(TIPS_OFF, ticked); draw();
  };
  // what else is open is asked before Esc closes it, so one press never closes both
  let esc = false;
  addEventListener("keydown", (e) => { esc = e.key === "Escape" && !busy(); }, true);
  addEventListener("keydown", (e) => {
    if (!esc || e.key !== "Escape" || e.defaultPrevented || !$("#idle-tip").checkVisibility({ visibilityProperty: true })) return;
    e.preventDefault(); putAway = true; ticked = false; draw();
  });
  // Show me: the control rung
  $("#idle-tip-show").onclick = () => {
    const t = shown, target = t?.show && /** @type {HTMLElement | null} */ (document.querySelector(t.show));
    if (!target) return;
    ring(target);
  };
  // Copy link: the tip's address on the clipboard, the button saying so a moment
  let uncopy = () => {};
  $("#idle-tip-copy").onclick = work.counting("the tip's address copied", async () => {
    const copy = shown?.copy, button = $("#idle-tip-copy");
    if (!copy) return;
    // the browser may refuse the clipboard: the button says so, as Copy log does
    button.textContent = await navigator.clipboard.writeText(copy).then(() => "Copied", () => "Not copied");
    uncopy(); uncopy = after(COPIED_MS, () => { button.textContent = "Copy link"; });
  });
  // a control a tip teaches, used for the first time, closes that tip
  document.addEventListener("click", (e) => {
    const hit = /** @type {Element} */ (e.target).closest?.("button, summary, a, [role=button]");
    if (!hit || hit.closest("#idle-tip")) return;
    for (const { t, id } of all()) if (t.retires?.clicks?.some((s) => hit.matches(s))) close(id);
  }, true);

  return {
    // the study on show, or none: its own tips join the page's; the tip on show stays while it still fits, so the card
    // never changes under the reader as the study arrives
    /** @param {{ code: string, tips?: readonly Tip[] } | null} m */
    study(m) { study = m?.code ?? null; studyTips = m?.tips ? [...m.tips] : []; if (!shown || !fits().includes(shown)) choose(); draw(); },
    // a key acted: the tips it retires are closed (the card on show keeps its tip until the next visit)
    /** @param {string} key */
    used(key) { for (const { t, id } of all()) if (t.retires?.keys?.includes(key)) close(id); },
    // what the tips read changed (Settings, a sign-in): the tip on show stays while it still fits
    redraw() { if (!shown) choose(); draw(); },
  };
}
