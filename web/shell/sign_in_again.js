// The one overlay that asks someone whose sign-in has run out to sign back in (req/shell/account/sign-in-again), on both
// pages: the page blurred behind it, one button whose click renews the sign-in, Log Out, and nothing that puts it aside. What it
// needs of the sign-in: its company's logo (SVG Markup) for the button; again(), run in the button's click, settling to the
// words saying what went wrong, empty when nothing did; repeats(), whether another click may ask again before it settles; logOut().
"use strict";
import { redrawHTML } from "../base/redrawn.js";
import { sayFailure } from "./sign_in_failure.js";
/** @import { Failure } from "./sign_in_failure.js" */

/**
 * @param {HTMLDialogElement} dialog
 * @param {{ logo: () => import("../base/dom.js").Markup, again: () => Promise<string | Failure>, repeats: () => boolean, logOut: () => void }} deps
 */
export function signInAgain(dialog, { logo, again, repeats, logOut }) {
  const go = /** @type {HTMLButtonElement} */ (dialog.querySelector("#sign-in-again")), failed = /** @type {HTMLElement} */ (dialog.querySelector("#sign-in-again-failed"));
  /** @param {string | Failure} why */
  const say = (why) => sayFailure(failed, why);
  let wanted = false, clicks = 0;
  // a browser that closes a modal dialog on a second Escape whatever the page says: it comes back while still wanted
  dialog.addEventListener("close", () => { if (wanted && !dialog.open) dialog.showModal(); });
  go.addEventListener("click", () => {
    say(""); go.disabled = !repeats(); go.classList.add("working");
    const mine = ++clicks, last = () => mine === clicks;
    again().then((why) => { if (last()) say(why); }, (e) => { if (last()) say(e?.message ? e : String(e)); }).finally(() => { if (last()) { go.disabled = false; go.classList.remove("working"); } });
  });
  /** @type {HTMLElement} */ (dialog.querySelector("#sign-in-again-out")).addEventListener("click", logOut);
  return {
    show() {
      if (wanted) return;
      wanted = true; say("");
      redrawHTML(/** @type {HTMLElement} */ (dialog.querySelector(".provider-logo")), logo());
      if (!dialog.open) dialog.showModal();
    },
    hide() { if (!wanted) return; wanted = false; if (dialog.open) dialog.close(); },
  };
}
