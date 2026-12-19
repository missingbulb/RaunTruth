// The one overlay that asks someone whose sign-in has run out to sign back in (req/shell/account/sign-in-again), on both
// pages: the page blurred behind it, one button whose click renews the sign-in, Log Out, and nothing that puts it aside. What it
// needs of the sign-in: its provider's logo (SVG Markup) for the button; again(), run in the button's click, settling to the
// words saying what went wrong, empty when nothing did; logOut().
"use strict";
import { setHTML } from "../base/dom.js";

/**
 * @param {HTMLDialogElement} dialog
 * @param {{ logo: import("../base/dom.js").Markup, again: () => Promise<string>, logOut: () => void }} deps
 */
export function signInAgain(dialog, { logo, again, logOut }) {
  setHTML(/** @type {HTMLElement} */ (dialog.querySelector(".provider-logo")), logo);
  const go = /** @type {HTMLButtonElement} */ (dialog.querySelector("#sign-in-again")), failed = /** @type {HTMLElement} */ (dialog.querySelector("#sign-in-again-failed"));
  /** @param {string} text */
  const say = (text) => { failed.textContent = text; failed.hidden = !text; };
  let wanted = false;
  dialog.addEventListener("cancel", (e) => e.preventDefault());
  // a browser that closes a modal dialog on a second Escape whatever the page says: it comes back while still wanted
  dialog.addEventListener("close", () => { if (wanted && !dialog.open) dialog.showModal(); });
  go.addEventListener("click", () => {
    say(""); go.disabled = true; go.classList.add("working");
    again().then((why) => say(why), (e) => say(e?.message || String(e))).finally(() => { go.disabled = false; go.classList.remove("working"); });
  });
  /** @type {HTMLElement} */ (dialog.querySelector("#sign-in-again-out")).addEventListener("click", logOut);
  return {
    show() { if (wanted) return; wanted = true; say(""); if (!dialog.open) dialog.showModal(); },
    hide() { if (!wanted) return; wanted = false; if (dialog.open) dialog.close(); },
  };
}
