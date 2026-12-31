// The sign-in popup on opening the page (req/shell/account/welcome): asked of nobody signed in, Sign in or Continue anonymously, the
// latter kept when the user ticks Remember this choice. A remembered anonymous choice leaves a tip by the avatar instead.
// The popup deletes nothing and stops nothing; offline, its sign-in button is held like every control that needs
// the network (req/shell/offline/default).
// deps: dialog, the popup; account, the sign-in (req/shell/account/sign-in); tip(id, anchor, text), a tip the user can close for good.
"use strict";
import { companyButtons } from "./sign_in_dialog.js";
/** @import { Account } from "./account.js" */
/** @typedef {{ choice: string, remember: boolean }} WelcomeChoice */
// {choice: "anonymous", remember: boolean}, the answer this device gave last; one kept before may name a company
export const WELCOME = "rauntruth-welcome";

/**
 * @param {{ dialog: HTMLDialogElement, account: Account, avatar: Element, tip: (id: string, anchor: Element, text: string) => void }} deps
 * @returns {{ forgot(): void }}
 */
export function welcome({ dialog, account, avatar, tip }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  /** @returns {WelcomeChoice | null} */
  const read = () => { try { return JSON.parse(/** @type {string} */ (localStorage.getItem(WELCOME))) || null; } catch { return null; } };
  /** @param {WelcomeChoice | null} v */
  const write = (v) => { try { if (v) localStorage.setItem(WELCOME, JSON.stringify(v)); else localStorage.removeItem(WELCOME); } catch { /* private mode: this visit only */ } };

  $("#welcome-offline").textContent = "You are offline. You can sign in once you are back online, from your avatar's menu at the top right.";
  companyButtons({ account, into: $("#welcome-sign-ins"), failed: $("#welcome-failed"), prefix: "welcome", instead: ", or continue anonymously", done: () => dialog.close() });
  $("#welcome-anonymous").onclick = () => { write({ choice: "anonymous", remember: /** @type {HTMLInputElement} */ ($("#welcome-remember")).checked }); dialog.close(); if (account.signedIn()) account.signOut(); };

  // someone signed in is asked nothing
  if (account.offered.length && !account.signedIn()) {
    const was = read();
    if (was?.remember && was.choice === "anonymous") tip("sign-in", avatar, `Sign in with ${account.offered.map((c) => c.name).join(" or ")} to keep your settings on every device and reach your data files as yourself.`);
    else {
      /** @type {HTMLInputElement} */ ($("#welcome-remember")).checked = false; $("#welcome-failed").hidden = true;
      dialog.showModal();
    }
  }
  return {
    // the menu's Sign Out forgets the choice
    forgot() { write(null); },
  };
}
