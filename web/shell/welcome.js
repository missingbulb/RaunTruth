// The sign-in popup on opening the page (req/shell/account/welcome): asked of nobody signed in, Sign in or Continue anonymously, the
// latter holding while the tab is open. The popup deletes nothing and stops nothing; offline, its sign-in button is held like
// every control that needs the network (req/shell/offline/default).
"use strict";
import { companyButtons } from "./sign_in_dialog.js";
/** @import { Account } from "./account.js" */
const KEY = "rauntruth-welcome";

// whoever is in this tab goes on without an account: by the popup's answer, or by signing out
export function goesAnonymous() { try { sessionStorage.setItem(KEY, "anonymous"); } catch { /* no storage: asked again on the next page */ } }
const isAnonymous = () => { try { return !!sessionStorage.getItem(KEY); } catch { return false; } };

/** @param {{ dialog: HTMLDialogElement, account: Account }} deps */
export function welcome({ dialog, account }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  // the answer a page of before kept on the device
  try { localStorage.removeItem(KEY); } catch { /* no storage */ }

  $("#welcome-offline").textContent = "You are offline. You can sign in once you are back online, from your avatar's menu at the top right.";
  companyButtons({ account, into: $("#welcome-sign-ins"), failed: $("#welcome-failed"), prefix: "welcome", instead: ", or continue anonymously", done: () => dialog.close() });
  $("#welcome-anonymous").onclick = () => { goesAnonymous(); dialog.close(); if (account.signedIn()) account.signOut(); };

  // someone signed in is asked nothing
  if (account.offered.length && !account.signedIn() && !isAnonymous()) dialog.showModal();
}
