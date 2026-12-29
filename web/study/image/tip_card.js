// A tip's card (req/shell/image/tips): who it is for, its number, title, picture and words, [Key] drawn as a key cap and its link's
// words as the link; drawn alike on the empty viewer's card and in the popup a change of the version history opens
// (req/shell/version-history), which pages through every tip of the page.
"use strict";
import { el, html } from "../../base/dom.js";
import { redraw, redrawHTML, put } from "../../base/redrawn.js";
import { pageTips } from "../../base/tips.js";
import { PICTURES } from "./idle_tip_pictures.js";

/** @import { Tip, TipFor } from "../../base/tips.js" */
/** @import { Markup } from "../../base/dom.js" */
/** @import { Query } from "../../shell/page.js" */

// who a tip is for, each with its icon
/** @type {Record<TipFor, { label: string, icon: Markup }>} */
const FOR = {
  everyone: { label: "Everyone", icon: html`<circle cx="6" cy="5.5" r="2.4"/><path d="M1.5 13.5 a4.5 4.5 0 0 1 9 0 M10.5 3.3 a2.4 2.4 0 0 1 0 4.4 M12 9.6 a4.5 4.5 0 0 1 2.5 3.9"/>` },
  view: { label: "Viewing images", icon: html`<path d="M1 8 C4 2.8 12 2.8 15 8 C12 13.2 4 13.2 1 8 Z"/><circle cx="8" cy="8" r="2.2"/>` },
  tag: { label: "Tagging images", icon: html`<path d="M2.5 13.5 L3.3 10.2 L10.8 2.7 a1.4 1.4 0 0 1 2 0 L13.3 3.2 a1.4 1.4 0 0 1 0 2 L5.8 12.7 Z M9.3 4.2 L11.8 6.7"/>` },
  manage: { label: "Managing a study", icon: html`<path d="M2 4.5 H8 M12 4.5 H14 M2 11.5 H4 M8 11.5 H14"/><circle cx="10" cy="4.5" r="1.9"/><circle cx="6" cy="11.5" r="1.9"/>` },
};

/** @param {Tip} t */
function words(t) {
  const out = [], link = t.link;
  for (const part of t.text.split(/(\[[^\]]+\])/)) {
    if (/^\[.+\]$/.test(part)) { out.push(el("kbd", { textContent: part.slice(1, -1) })); continue; }
    const i = link ? part.indexOf(link.words) : -1;
    if (!link || i < 0) { if (part) out.push(part); continue; }
    out.push(part.slice(0, i), el("a", { href: link.href, target: "_blank", rel: "noopener", textContent: link.words }), part.slice(i + link.words.length));
  }
  return out.filter((x) => x !== "");
}

// the card's parts drawn with tip t; study: the study on show, which a picture may name
/** @param {{ role: HTMLElement, n: HTMLElement, title: HTMLElement, demo: HTMLElement, text: HTMLElement }} card @param {Tip} t @param {string} study */
export function drawTip(card, t, study) {
  const who = FOR[t.for];
  // a study's file kept on the device from before its tips said who they are for
  put(card.role, { hidden: !who, attrs: { "data-for": t.for ?? null } });
  if (who) redrawHTML(card.role, html`<svg viewBox="0 0 16 16" aria-hidden="true">${who.icon}</svg>${who.label}`);
  put(card.n, { textContent: `Tip #${t.n}` });
  put(card.title, { textContent: t.title || "", hidden: !t.title });
  redraw(card.text, ...words(t));
  put(card.demo, { hidden: !t.demo, attrs: { "data-demo": t.demo ?? null } });
  if (t.demo) redrawHTML(card.demo, PICTURES[t.demo]({ study }));
}

// the popup of one tip, over whatever is open, paged round every tip of the page; study(): the study on show
/** @param {{ $: Query, study: () => string }} shell */
export function tipPopup({ $, study }) {
  const dlg = /** @type {HTMLDialogElement} */ ($("#tip-dlg"));
  const card = { role: $("#tip-dlg-for"), n: $("#tip-dlg-n"), title: $("#tip-dlg-title"), demo: $("#tip-dlg-demo"), text: $("#tip-dlg-text") };
  let at = 0;
  /** @param {number} i */
  const show = (i) => { const all = pageTips(); at = (i + all.length) % all.length; drawTip(card, all[at], study()); };
  $("#tip-dlg-prev").onclick = () => show(at - 1);
  $("#tip-dlg-next").onclick = () => show(at + 1);
  $("#tip-dlg-close").onclick = () => dlg.close();
  return {
    /** @param {number} n */
    has: (n) => pageTips().some((t) => t.n === n),
    /** @param {number} n */
    open(n) { show(pageTips().findIndex((t) => t.n === n)); if (!dlg.open) dlg.showModal(); },
  };
}
