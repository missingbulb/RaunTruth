// The tips in the empty viewer (req/shell/image/tips, req/shell/image/idle): one tip at a time on the card in the viewer's
// middle, from the page's tips and the study's own, those that fit the study and the device and are not closed; paged
// with Next tip, closed for good, turned off whole, a key or a control's first use closing its tip; with tips off, one
// of the project's plugs alone. It needs of the shell the settings' storage, what the study and the device have, and
// what Show me rings.
"use strict";
import { html, el } from "../../base/dom.js";
import { redraw, redrawHTML, put } from "../../base/redrawn.js";
import { TIPS, TIPS_OFF } from "../../base/follows.js";
import { pageTips } from "../../base/tips.js";

/** @import { Tip, TipNeed } from "../../base/tips.js" */
/** @import { Query } from "../../shell/page.js" */

const RING_MS = 4000;

// a tip's id among the closed tips: the page's by number, a study's by the study and its number
/** @param {Tip} t @param {string | null} study */
const idOf = (t, study) => (t.n >= 101 && study ? `tip-${study}-${t.n}` : `tip-${t.n}`);

/**
 * @param {{
 *   $: Query,
 *   readJSON: (key: string, fallback?: unknown) => unknown,
 *   writeJSON: (key: string, value: unknown) => void,
 *   keepHere: (key: string, value: unknown) => void,
 *   has: Record<TipNeed, () => boolean>,
 * }} shell
 */
export function idleTips({ $, readJSON, writeJSON, keepHere, has }) {
  let /** @type {Tip[]} */ studyTips = [], /** @type {string | null} */ study = null, /** @type {Tip | null} */ shown = null, /** @type {Tip | null} */ plugged = null;
  const closed = () => new Set(/** @type {string[]} */ (readJSON(TIPS, [])));
  const off = () => readJSON(TIPS_OFF, false) === true;
  const all = () => [...pageTips().map((t) => ({ t, id: idOf(t, null) })), ...studyTips.map((t) => ({ t, id: idOf(t, study) }))];

  // a tip closed by its button follows the user; one closed by using what it teaches is kept on this device alone, and
  // reaches the user's other devices only with the next save of their settings
  /** @param {string} id @param {boolean} follows */
  function close(id, follows) {
    const was = closed();
    if (was.has(id)) return;
    (follows ? writeJSON : keepHere)(TIPS, [...was, id]);
  }
  // the tips that fit now, in their order, paged round and round: what each needs is asked afresh each time, as a
  // sign-in may end after the card is drawn
  const fits = () => {
    const shut = closed();
    return all().filter(({ t, id }) => !shut.has(id) && (t.needs || []).every((n) => has[n]())).map(({ t }) => t);
  };
  // the tip shown first, at random, one that teaches a feature weighing three times one that does not
  function choose() {
    const list = fits(), weights = list.map((t) => (t.retires ? 3 : 1)), sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    shown = list[Math.max(0, weights.findIndex((w) => (r -= w) < 0))] ?? null;
  }

  // a tip's words: [Key] as a key cap, its link's words as the link
  /** @param {Tip} t */
  function words(t) {
    const out = [];
    for (const part of t.text.split(/(\[[^\]]+\])/)) {
      if (/^\[.+\]$/.test(part)) { out.push(el("kbd", { textContent: part.slice(1, -1) })); continue; }
      const i = t.link ? part.indexOf(t.link.words) : -1;
      if (i < 0) { if (part) out.push(part); continue; }
      out.push(part.slice(0, i), el("a", { href: /** @type {NonNullable<Tip["link"]>} */ (t.link).href, target: "_blank", rel: "noopener", textContent: /** @type {NonNullable<Tip["link"]>} */ (t.link).words }), part.slice(i + /** @type {NonNullable<Tip["link"]>} */ (t.link).words.length));
    }
    return out.filter((x) => x !== "");
  }

  function draw() {
    const card = $("#idle-tip"), plug = $("#plug");
    const list = fits();
    if (shown && !list.includes(shown)) shown = list[0] ?? null;
    const t = off() ? null : shown;
    put(card, { hidden: !t });
    if (!t) {
      // tips off, or none left: one of the project's plugs alone
      const plugs = pageTips().filter((p) => p.plug);
      plugged ??= plugs[Math.floor(Math.random() * plugs.length)];
      put(plug, { hidden: false }); redraw(plug, ...words(plugged));
      return;
    }
    put(plug, { hidden: true });
    put(card, { attrs: { "data-tip": String(t.n) } });
    put($("#idle-tip-n"), { textContent: `Tip #${t.n}` });
    put($("#idle-tip-title"), { textContent: t.title || "", hidden: !t.title });
    redraw($("#idle-tip-text"), ...words(t));
    const demo = $("#idle-tip-demo");
    put(demo, { hidden: !t.demo, attrs: { "data-demo": t.demo ?? null } }); if (t.demo) redrawHTML(demo, DEMO);
    put($("#idle-tip-show"), { hidden: !t.show || !document.querySelector(t.show)?.checkVisibility() });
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
  $("#idle-tip-close").onclick = () => {
    const t = shown; if (!t) return;
    step(1); close(idOf(t, studyTips.includes(t) ? study : null), true); draw();
  };
  $("#idle-tip-off").onclick = () => { writeJSON(TIPS_OFF, true); draw(); };
  // Show me: the control rung for a few seconds, nothing darkened
  let /** @type {ReturnType<typeof setTimeout> | undefined} */ ringing;
  $("#idle-tip-show").onclick = () => {
    const t = shown, target = t?.show && /** @type {HTMLElement | null} */ (document.querySelector(t.show));
    if (!target) return;
    document.querySelector(".tip-ringed")?.classList.remove("tip-ringed");
    target.classList.add("tip-ringed"); target.scrollIntoView({ block: "nearest" });
    clearTimeout(ringing); ringing = setTimeout(() => target.classList.remove("tip-ringed"), RING_MS);
  };
  // a control a tip teaches, used for the first time, closes that tip
  document.addEventListener("click", (e) => {
    const hit = /** @type {Element} */ (e.target).closest?.("button, summary, a, [role=button]");
    if (!hit || hit.closest("#idle-tip")) return;
    for (const { t, id } of all()) if (t.retires?.clicks?.some((s) => hit.matches(s))) close(id, false);
  }, true);

  return {
    // the study on show, or none: its own tips join the page's; the tip on show stays while it still fits, so the card
    // never changes under the reader as the study arrives
    /** @param {{ id: string, tips?: readonly Tip[] } | null} m */
    study(m) { study = m?.id ?? null; studyTips = m?.tips ? [...m.tips] : []; if (!shown || !fits().includes(shown)) choose(); draw(); },
    // a key acted: the tips it retires are closed (the card on show keeps its tip until the next visit)
    /** @param {string} key */
    used(key) { for (const { t, id } of all()) if (t.retires?.keys?.includes(key)) close(id, false); },
    // what the tips read changed (Settings, a sign-in): the tip on show stays while it still fits
    redraw() { if (!shown) choose(); draw(); },
  };
}

// the demos' picture: a field of cells, the markings over them, the model alone, one cell the model missed; the
// stylesheet plays each demo from it, and while animations are off it stands still with the markings on
const CELLS = [[22, 22, 9, 7], [58, 38, 11, 8], [94, 20, 8, 6], [36, 58, 9, 6], [98, 54, 10, 7]];
const DEMO = html`<svg class="tip-pic" viewBox="0 0 120 72" aria-hidden="true">
<rect class="tip-bg" width="120" height="72"/>
<g class="tip-cells">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`)}<ellipse cx="74" cy="62" rx="5" ry="4"/></g>
<g class="tip-marks">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx + 1.5}" ry="${ry + 1.5}"/>`)}</g>
<g class="tip-model">${CELLS.map(([x, y, rx, ry]) => html`<ellipse cx="${x}" cy="${y}" rx="${rx + 1}" ry="${ry + 1}"/>`)}</g>
</svg><kbd class="tip-key"></kbd>`;
