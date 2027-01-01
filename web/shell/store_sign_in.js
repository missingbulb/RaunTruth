// The sign-in the study on show needs (req/shell/dropbox/sign-in), on both pages: a storage system that answers nobody unknown is read only as
// someone signed in with its company, so the page says which sign-in that is and offers it, in the place of any other. Everywhere
// else what is here is the sign-in's own.
"use strict";
import { answersAnyone } from "../storage/store_facts.js";
import { redrawHTML } from "../base/redrawn.js";
import { sayFailure } from "./sign_in_failure.js";
/** @import { Account } from "./account.js" */
/** @typedef {"image" | "folder" | "open"} Sought what of the store a click is after where no study is, open for nothing picked yet */
/** @import { Query } from "./page.js" */
/** @import { StudyStore } from "../storage/study_store.js" */

// studied(): the title of the study on show where a store keeps it, else null
/** @param {{ $: Query, remote: Pick<StudyStore, "kind" | "ready" | "short" | "facts">, signIn: Account, studied: () => string | null }} deps */
export function storeSignIn({ $, remote, signIn, studied }) {
  const dialog = /** @type {HTMLDialogElement} */ ($("#needs-dlg")), go = $("#needs-sign-in"), failed = $("#needs-failed");
  const user = signIn.of(() => remote.kind), company = () => signIn.opens(remote.kind);
  const lacking = () => !user.signedIn() && !answersAnyone(remote);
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
    sayFailure(failed, "");
    const c = company();
    try { await signIn.signIn(c?.kind); hide(true); } catch (e) { if (mine === clicks && !/** @type {{ cancelled?: boolean }} */ (e).cancelled) sayFailure(failed, /** @type {Error} */ (e)); }
  };
  /** @param {Sought} sought */
  const show = (sought) => {
    const c = company();
    if (!c) return;
    // the one sign-in that helps here, in place of the question on opening the page
    const welcome = /** @type {HTMLDialogElement} */ ($("#welcome-dlg"));
    if (welcome.open) welcome.close();
    sayFailure(failed, "");
    const study = studied();
    $("#needs-title").textContent = !study && sought === "open" ? `Open from ${remote.short}` : `${study ?? `This ${sought}`} is in ${remote.short}`;
    redrawHTML($("#needs-sign-in .provider-logo"), c.logo);
    const now = signIn.user();
    $("#needs-sign-in .word").textContent = now ? `Switch Account to ${c.name}` : `Sign in with ${c.name}`;
    $("#needs-instead").textContent = now ? `In place of ${now.email} (${signIn.with()?.name})` : "";
    $("#needs-instead").hidden = !now;
    if (!dialog.open) dialog.showModal();
  };

  // in a click where it may be: the study's store reachable, its sign-in renewed; settles to whether it is, false where the person puts it aside
  /** @param {Sought} [sought] @returns {Promise<boolean>} */
  const ready = (sought = "open") => {
    if (!lacking()) { user.renew(); return Promise.resolve(true); }
    if (!navigator.onLine || !remote.ready || !company()) return Promise.resolve(false);
    return new Promise((ok) => { answer?.(false); answer = ok; show(sought); });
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
