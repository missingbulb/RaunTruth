// Choosing whom to sign in with (req/shell/account/sign-in): a button for each company, on the popup of opening the page and in the dialog the
// avatar's menu opens, Sign In for nobody signed in and Switch Account for someone who is.
"use strict";
import { el, nodeOf } from "../base/dom.js";
import { sayFailure } from "./sign_in_failure.js";
/** @import { Account } from "./account.js" */

/**
 * A button for each company, into its place. What it is in stays until the sign-in answers; a window cancelled or blocked says so in failed
 * @param {{ account: Account, into: Element, failed: HTMLElement, prefix: string, instead?: string, another?: boolean, done: () => void }} deps
 *   prefix: of the buttons' ids; instead: what there is to do beside trying again; another: the company they are with asked for another account
 */
export function companyButtons({ account, into, failed, prefix, instead = "", another = false, done }) {
  let clicks = 0;
  for (const c of account.offered) {
    const b = el("button", { type: "button", className: "primary", id: `${prefix}-${c.kind}`, "data-needs-network": "" }, el("span", { className: "provider-logo" }, nodeOf(c.logo)), `Sign in with ${c.name}`);
    // the sign-in loads as the button is pressed, never on hover or focus, so the click can ask at once
    const reach = () => { if (!document.documentElement.classList.contains("offline")) void c.ready(); };
    b.addEventListener("pointerdown", reach);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") reach(); });
    b.onclick = () => {
      const mine = ++clicks;
      failed.hidden = true;
      account.signIn(c.kind, { another }).then(done, (e) => {
        if (mine !== clicks) return;
        sayFailure(failed, e.cancelled ? "" : e.said ? e : `Sign-in with ${c.name} did not finish. Try again${instead}.`);
      });
    };
    into.append(b);
  }
}

/** @param {{ dialog: HTMLDialogElement, menu: HTMLDetailsElement, account: Account }} deps */
export function signInDialog({ dialog, menu, account }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  const failed = $("#sign-in-failed");
  companyButtons({ account, into: $("#sign-in-ways"), failed, prefix: "sign-in", another: true, done: () => dialog.close() });
  $("#sign-in-cancel").onclick = () => dialog.close();
  /** @type {HTMLElement} */ (menu.querySelector("#sign-in")).onclick = () => {
    const user = account.user();
    menu.open = false;
    for (const c of account.offered) void c.ready();
    $("#sign-in-title").textContent = user ? "Switch Account" : "Sign In";
    $("#sign-in-who").textContent = user ? `Signed in as ${user.email} (${account.with()?.name})` : "";
    $("#sign-in-who").hidden = !user;
    failed.hidden = true;
    dialog.showModal();
  };
}
