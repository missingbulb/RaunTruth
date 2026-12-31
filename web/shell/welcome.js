// The sign-in popup on opening the page (req/shell/account/welcome): Sign in or Continue anonymously, the answer
// kept when the user ticks Remember this choice. A remembered anonymous choice leaves a tip by the avatar instead.
// The popup deletes nothing and stops nothing; offline, its sign-in button is held like every control that needs
// the network (req/shell/offline/default).
// deps: dialog, the popup; account, the sign-in (req/shell/account/sign-in); tip(id, anchor, text), a tip the user can close for good.
"use strict";
import { el, nodeOf } from "../base/dom.js";
/** @import { Account } from "./account.js" */
/** @typedef {{ choice: string, remember: boolean }} WelcomeChoice */
// {choice: the company's kind | "anonymous", remember: boolean}, the answer this device gave last
export const WELCOME = "rauntruth-welcome";

/**
 * @param {{ dialog: HTMLDialogElement, account: Account, avatar: Element, tip: (id: string, anchor: Element, text: string) => void }} deps
 * @returns {{ chose(kind: string): void, forgot(): void }}
 */
export function welcome({ dialog, account, avatar, tip }) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  /** @returns {WelcomeChoice | null} */
  const read = () => { try { return JSON.parse(/** @type {string} */ (localStorage.getItem(WELCOME))) || null; } catch { return null; } };
  /** @param {WelcomeChoice | null} v */
  const write = (v) => { try { if (v) localStorage.setItem(WELCOME, JSON.stringify(v)); else localStorage.removeItem(WELCOME); } catch { /* private mode: this visit only */ } };
  /** @param {string} choice */
  const choose = (choice) => write({ choice, remember: /** @type {HTMLInputElement} */ ($("#welcome-remember")).checked });

  $("#welcome-offline").textContent = "You are offline. You can sign in once you are back online, from your avatar's menu at the top right.";
  const offline = () => document.documentElement.classList.contains("offline");
  // the popup stays until the sign-in answers; a window cancelled or blocked says so, to try again or go on anonymously
  let clicks = 0;
  for (const c of account.offered) {
    const b = el("button", { type: "button", className: "primary", id: `welcome-${c.kind}`, "data-needs-network": "" }, el("span", { className: "provider-logo" }, nodeOf(c.logo)), `Sign in with ${c.name}`);
    // the sign-in loads as the button is pressed, never on hover or focus, so the click can ask at once
    const reach = () => { if (!offline()) void c.ready(); };
    b.addEventListener("pointerdown", reach);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") reach(); });
    b.onclick = () => {
      const remember = /** @type {HTMLInputElement} */ ($("#welcome-remember")).checked, mine = ++clicks;
      $("#welcome-failed").hidden = true;
      account.signIn(c.kind).then(() => { write({ choice: c.kind, remember }); dialog.close(); },
        (e) => {
          if (mine !== clicks) return;
          $("#welcome-failed").textContent = `Sign-in with ${c.name} did not finish. Try again, or continue anonymously.`;
          $("#welcome-failed").hidden = !!e.cancelled;
        });
    };
    $("#welcome-sign-ins").append(b);
  }
  $("#welcome-anonymous").onclick = () => { choose("anonymous"); dialog.close(); if (account.signedIn()) account.signOut(); };

  if (!account.offered.length) return { chose() {}, forgot() {} };
  const was = read(), user = account.user();
  const stands = was?.remember && (was.choice === "anonymous" ? !user : !!user);
  // signed in and offline, nothing is asked this visit: going on anonymously would leave changes the account has not had
  if (stands || (user && offline())) {
    if (stands && !user) tip("sign-in", avatar, `Sign in with ${account.offered.map((c) => c.name).join(" or ")} to keep your settings on every device and reach your data files as yourself.`);
  } else {
    $("#welcome-who").textContent = user ? `Signed in as ${user.name}.` : "";
    $("#welcome-who").hidden = !user;
    /** @type {HTMLInputElement} */ ($("#welcome-remember")).checked = false; $("#welcome-failed").hidden = true;
    dialog.showModal();
  }
  return {
    // the menu's Sign in counts as a remembered choice, its Sign out forgets the choice
    chose(kind) { write({ choice: kind, remember: true }); },
    forgot() { write(null); },
  };
}
