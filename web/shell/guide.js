// The guide to an outside window (req/shell/account/consent-guide): before the page opens a window of the identity
// provider's or the remote store's that will ask the user something, the screens that window will show, played as it will
// go: each comes forward in its turn and a pointer clicks there what a person will; or a single step in words. Its go
// button lets the asking go on in that click; the guide then waits until told the window answered. The steps are the
// caller's: a screen's shot is its picture's URL, alt what it says to do, clicks where on it, in percents of its width
// and height; why is what the question at the guide's foot answers, in its hover help.
"use strict";
import { redrawHTML } from "../base/redrawn.js";
import { html } from "../base/dom.js";

/** @typedef {{ text: import("../base/dom.js").Markup | string } | { shot: string, alt: string, clicks: readonly [number, number][] }} GuideStep */
/** @typedef {{ title: string, logo?: ReturnType<typeof html>, go: string, wait: string, why?: string, steps: GuideStep[] }} Guide */
/** @typedef {ReturnType<typeof guide>} GuideDialog */

// the pointer that plays, on each screen in its turn, the clicks a person will make there
const POINTER = html`<span class="guide-pointer" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 2l14 11-6.4.9 3.7 7-2.9 1.5-3.6-7.1L5 19.6z"/></svg></span>`;

/** @param {HTMLDialogElement} dialog */
export function guide(dialog) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  // waiting: {ok, fail} of the guide waiting for its go button
  /** @type {{ ok: () => void, fail: () => void } | null} */
  let waiting = null;
  /** @param {"ok" | "fail"} how */
  const settle = (how) => { const w = waiting; waiting = null; w?.[how](); };

  /** @type {(screen: HTMLElement, turn: number, clicks: readonly [number, number][]) => void} */
  const aim = (screen, turn, clicks) => {
    const [first, last] = [clicks[0], clicks[clicks.length - 1]];
    for (const [name, v] of Object.entries({ turn: `${turn}`, x: `${first[0]}%`, y: `${first[1]}%`, "x-last": `${last[0]}%`, "y-last": `${last[1]}%` })) screen.style.setProperty(`--${name}`, v);
  };

  /** @param {Guide} g */
  const draw = (g) => {
    $("#guide-title").textContent = g.title;
    redrawHTML($("#guide-go"), html`${g.logo ?? ""}<span>${g.go}</span>`);
    $("#guide-wait").textContent = g.wait;
    redrawHTML($("#guide-steps"), html`${g.steps.map((s) => ("text" in s ? html`<li><p>${s.text}</p></li>`
      : html`<li class="guide-screen"><img src="${s.shot}" alt="${s.alt}">${POINTER}</li>`))}`);
    g.steps.forEach((s, k) => { if ("shot" in s) aim(/** @type {HTMLElement} */ ($("#guide-steps").children[k]), k, s.clicks); });
    const why = $("#guide-why");
    why.hidden = !g.why;
    why.textContent = "Why do I need to do this?";
    why.dataset.help = g.why ?? "";
    // a step in words is a plain question, asked in a small dialog
    dialog.classList.toggle("brief", "text" in g.steps[0]);
    dialog.classList.remove("waiting");
  };

  $("#guide-go").addEventListener("click", () => { dialog.classList.add("waiting"); settle("ok"); });
  $("#guide-cancel").addEventListener("click", () => dialog.close());
  // the browser tells of a close a moment after it: by then the guide may be open again, for another asking
  dialog.addEventListener("close", () => { if (!dialog.open) settle("fail"); });

  return {
    // in the user's click: the guide g; resolves in the click on its go button, so the window can be asked for
    // there; rejects, with cancelled set, when closed before
    /**
     * @param {Guide} g
     * @returns {Promise<void>}
     */
    open(g) {
      settle("fail");
      draw(g);
      if (dialog.open) dialog.close();
      dialog.showModal();
      return new Promise((ok, fail) => { waiting = { ok, fail: () => fail(Object.assign(new Error("the guide was closed"), { cancelled: true })) }; });
    },
    // the window answered
    done() { if (dialog.open) dialog.close(); },
  };
}
