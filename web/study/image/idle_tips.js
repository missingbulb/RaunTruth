// The tips in the empty viewer (req/shell/image/tips, req/shell/image/idle): one tip at a time on the card in the viewer's
// middle, from the page's tips and the study's own, those that fit the study and the device and are not closed; paged
// with Next tip, closed for good, turned off whole, a key or a control's first use closing its tip; with tips off,
// nothing. It needs of the shell the settings' storage, what the study and the device have, and
// what Show me rings.
"use strict";
import { put } from "../../base/redrawn.js";
import { TIPS, TIPS_OFF } from "../../base/follows.js";
import { pageTips } from "../../base/tips.js";
import { after } from "../../base/pacing.js";
import { work } from "../../base/pending.js";
import { random } from "../../base/random.js";
import { drawTip } from "./tip_card.js";

/** @import { Tip, TipNeed } from "../../base/tips.js" */
/** @import { Query } from "../../shell/page.js" */

const RING_MS = 4000;
// how long Copy link says Copied, or that it could not
const COPIED_MS = 2000;

// a tip's id among the closed tips: the page's by number, a study's by the study and its number
/** @param {Tip} t @param {string | null} study */
const idOf = (t, study) => (t.n >= 101 && study ? `tip-${study}-${t.n}` : `tip-${t.n}`);

/**
 * @param {{
 *   $: Query,
 *   readJSON: (key: string, fallback?: unknown) => unknown,
 *   writeJSON: (key: string, value: unknown) => void,
 *   noteJSON: (key: string, value: unknown) => void,
 *   has: Record<TipNeed, () => boolean>,
 * }} shell
 */
export function idleTips({ $, readJSON, writeJSON, noteJSON, has }) {
  let /** @type {Tip[]} */ studyTips = [], /** @type {string | null} */ study = null, /** @type {Tip | null} */ shown = null;
  const closed = () => new Set(/** @type {string[]} */ (readJSON(TIPS, [])));
  const off = () => readJSON(TIPS_OFF, false) === true;
  const all = () => [...pageTips().map((t) => ({ t, id: idOf(t, null) })), ...studyTips.map((t) => ({ t, id: idOf(t, study) }))];

  // a tip closed by its button is saved for the user at once; one closed by using what it teaches waits for their next save
  /** @param {string} id @param {boolean} follows */
  function close(id, follows) {
    const was = closed();
    if (was.has(id)) return;
    (follows ? writeJSON : noteJSON)(TIPS, [...was, id]);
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
    let r = random() * sum;
    shown = list[Math.max(0, weights.findIndex((w) => (r -= w) < 0))] ?? null;
  }

  function draw() {
    const card = $("#idle-tip");
    const list = fits();
    if (shown && !list.includes(shown)) shown = list[0] ?? null;
    const t = off() ? null : shown;
    put(card, { hidden: !t });
    if (!t) return;
    put(card, { attrs: { "data-tip": String(t.n) } });
    drawTip({ role: $("#idle-tip-for"), n: $("#idle-tip-n"), title: $("#idle-tip-title"), demo: $("#idle-tip-demo"), text: $("#idle-tip-text") }, t, study ?? "");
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
  $("#idle-tip-close").onclick = () => {
    const t = shown; if (!t) return;
    step(1); close(idOf(t, studyTips.includes(t) ? study : null), true); draw();
  };
  $("#idle-tip-off").onclick = () => { writeJSON(TIPS_OFF, true); draw(); };
  // Show me: the control rung for a few seconds, nothing darkened
  let unring = () => {};
  $("#idle-tip-show").onclick = () => {
    const t = shown, target = t?.show && /** @type {HTMLElement | null} */ (document.querySelector(t.show));
    if (!target) return;
    document.querySelector(".tip-ringed")?.classList.remove("tip-ringed");
    target.classList.add("tip-ringed"); target.scrollIntoView({ block: "nearest" });
    unring(); unring = after(RING_MS, () => target.classList.remove("tip-ringed"));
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
