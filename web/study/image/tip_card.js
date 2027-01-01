// A tip's card (req/shell/image/tips): the role it is for, its title, its number, picture and words, [Key] drawn as a key cap and its link's
// words as the link; drawn alike on the empty viewer's card and in the popup a change of the version history opens
// (req/shell/version-history), which pages through every tip of the page.
"use strict";
import { el, html } from "../../base/dom.js";
import { redraw, redrawHTML, put } from "../../base/redrawn.js";
import { pageTips } from "../../base/tips.js";
import { ring } from "./tip_ring.js";
import { PICTURES } from "./idle_tip_pictures.js";

/** @import { Tip, TipFor } from "../../base/tips.js" */
/** @import { Markup } from "../../base/dom.js" */
/** @import { Query } from "../../shell/page.js" */

// the roles a tip may be for, each with its icon
/** @type {Record<TipFor, { label: string, icon: Markup }>} */
const FOR = {
  taggers: { label: "Taggers", icon: html`<path d="M2.5 13.5 L3.3 10.2 L10.8 2.7 a1.4 1.4 0 0 1 2 0 L13.3 3.2 a1.4 1.4 0 0 1 0 2 L5.8 12.7 Z M9.3 4.2 L11.8 6.7"/>` },
  owners: { label: "Owners", icon: html`<path d="M2 4.5 H8 M12 4.5 H14 M2 11.5 H4 M8 11.5 H14"/><circle cx="10" cy="4.5" r="1.9"/><circle cx="6" cy="11.5" r="1.9"/>` },
};

// a link that opens something presses the page's own control for it, so it does what that control does
/** @param {{ words: string, opens: string, at?: string }} link */
function opener({ words, opens, at }) {
  const b = el("button", { type: "button", className: "link", "data-log": "tip-link", textContent: words });
  b.onclick = () => {
    /** @type {HTMLElement | null} */ (document.querySelector(opens))?.click();
    const part = at && /** @type {HTMLElement | null} */ (document.querySelector(at));
    if (part) ring(part);
  };
  return b;
}
/** @param {string} control */
const offered = (control) => { const c = document.querySelector(control); return !!c && !c.closest("[hidden]") && !(/** @type {HTMLButtonElement} */ (c)).disabled; };

/** @param {Tip} t @param {{ store: string, stores: string }} at */
function words(t, { store, stores }) {
  const out = [], links = [t.link ?? []].flat().filter((l) => !("opens" in l) || offered(l.opens));
  for (const part of t.text.replaceAll("{store}", store).replaceAll("{stores}", stores).split(/(\[[^\]]+\])/)) {
    if (/^\[.+\]$/.test(part)) { out.push(el("kbd", { textContent: part.slice(1, -1) })); continue; }
    let from = 0;
    for (const link of links) {
      const i = part.indexOf(link.words, from);
      if (i < 0) continue;
      out.push(part.slice(from, i), "opens" in link ? opener(link) : el("a", { href: link.href, ...(link.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noopener" }), textContent: link.words }));
      from = i + link.words.length;
    }
    out.push(part.slice(from));
  }
  return out.filter((x) => x !== "");
}

// the card's parts drawn with tip t; study and store: the study on show and its store's name, which a picture may name, and the text the store's as {store}; stores: every system's a study may be in, {stores}
/** @param {{ role: HTMLElement, n: HTMLElement, title: HTMLElement, demo: HTMLElement, text: HTMLElement }} card @param {Tip} t @param {{ study: string, store: string, stores: string }} at */
export function drawTip(card, t, at) {
  const who = t.for && FOR[t.for];
  put(card.role, { hidden: !who, attrs: { "data-for": t.for ?? null } });
  if (who) redrawHTML(card.role, html`<svg viewBox="0 0 16 16" aria-hidden="true">${who.icon}</svg>${who.label}`);
  put(card.n, { textContent: `Tip #${t.n}` });
  put(card.title, { textContent: t.title || "", hidden: !t.title });
  redraw(card.text, ...words(t, at));
  put(card.demo, { hidden: !t.demo, attrs: { "data-demo": t.demo ?? null } });
  if (t.demo) redrawHTML(card.demo, PICTURES[t.demo](at));
}

// the popup of one tip, over whatever is open, paged round every tip of the page; study(), store(): the study on show and its store's name
/** @param {{ $: Query, study: () => string, store: () => string, stores: () => string }} shell */
export function tipPopup({ $, study, store, stores }) {
  const dlg = /** @type {HTMLDialogElement} */ ($("#tip-dlg"));
  const card = { role: $("#tip-dlg-for"), n: $("#tip-dlg-n"), title: $("#tip-dlg-title"), demo: $("#tip-dlg-demo"), text: $("#tip-dlg-text") };
  let at = 0;
  /** @param {number} i */
  const show = (i) => { const all = pageTips(); at = (i + all.length) % all.length; drawTip(card, all[at], { study: study(), store: store(), stores: stores() }); };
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
