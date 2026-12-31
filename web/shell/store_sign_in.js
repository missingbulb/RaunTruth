// The sign-in the study on show needs (req/shell/dropbox/sign-in), on both pages: a storage system that answers nobody unknown is read only as
// someone signed in with its company, so the page says which sign-in that is and offers it, in the place of any other. Everywhere
// else what is here is the sign-in's own.
"use strict";
import { answersAnyone } from "../storage/store_facts.js";
import { redrawHTML } from "../base/redrawn.js";
/** @import { Account } from "./account.js" */
/** @import { Query } from "./page.js" */
/** @import { StudyStore } from "../storage/study_store.js" */

/** @param {{ $: Query, remote: Pick<StudyStore, "kind" | "ready" | "short" | "facts">, signIn: Account, chose: (kind: string) => void }} deps chose: told the company picked, as the welcome popup keeps it */
export function storeSignIn({ $, remote, signIn, chose }) {
  const dialog = /** @type {HTMLDialogElement} */ ($("#needs-dlg")), go = $("#needs-sign-in"), failed = $("#needs-failed");
  const user = signIn.of(() => remote.kind), company = () => signIn.opens(remote.kind);
  const lacking = () => !user.signedIn() && !answersAnyone(remote);
  const say = (/** @type {string} */ text) => { failed.textContent = text; failed.hidden = !text; };
  /** @type {((signedIn: boolean) => void) | null} */
  let answer = null;
  /** @param {boolean} signedIn */
  function hide(signedIn) {
    const told = answer;
    answer = null;
    if (dialog.open) dialog.close();
    told?.(signedIn);
  }
  dialog.addEventListener("close", () => { if (!dialog.open) hide(false); });
  $("#needs-aside").onclick = () => hide(false);
  // a window left open or closed says nothing, so the button stays for another click, which starts afresh
  let clicks = 0;
  go.onclick = async () => {
    const mine = ++clicks;
    say("");
    const c = company();
    if (c) chose(c.kind);
    try { await signIn.signIn(c?.kind); hide(true); } catch (e) { if (mine === clicks && !/** @type {{ cancelled?: boolean }} */ (e).cancelled) say(/** @type {Error} */ (e).message); }
  };
  const show = () => {
    const c = company();
    if (!c) return;
    // the one sign-in that helps here, in place of the question on opening the page
    const welcome = /** @type {HTMLDialogElement} */ ($("#welcome-dlg"));
    if (welcome.open) welcome.close();
    say("");
    $("#needs-title").textContent = `This is in ${remote.short}`;
    $("#needs-sign-in .word").textContent = `Sign in with ${c.name}`;
    redrawHTML($("#needs-sign-in .provider-logo"), c.logo);
    const now = signIn.user();
    $("#needs-instead").textContent = now ? `In place of ${now.email} (${signIn.with()?.name})` : "";
    $("#needs-instead").hidden = !now;
    if (!dialog.open) dialog.showModal();
  };

  // in a click where it may be: the study's store reachable, its sign-in renewed; settles to whether it is, false where the person puts it aside
  /** @returns {Promise<boolean>} */
  const ready = () => {
    if (!lacking()) { user.renew(); return Promise.resolve(true); }
    if (!navigator.onLine || !remote.ready || !company()) return Promise.resolve(false);
    return new Promise((ok) => { answer?.(false); answer = ok; show(); });
  };
  let was = signIn.with()?.store;
  return {
    user, ready, lacking,
    // the page's start is to read the study's store: asked at once where that takes a click
    neededAtStart() { if (lacking()) void ready(); else user.neededAtStart(); },
    // to put right a save refused for want of it
    async restore() { if (lacking()) { if (!await ready()) throw new Error("not signed in"); } else await signIn.signIn(company()?.kind); },
    // told who is signed in changed: whether the study's store now answers where it did not, or no longer does
    turned() {
      const is = signIn.with()?.store, turned = is !== was && !answersAnyone(remote) && [is, was].includes(remote.kind);
      was = is;
      return turned;
    },
  };
}
