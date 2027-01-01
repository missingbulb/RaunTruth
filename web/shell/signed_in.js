// The bubble under the avatar saying who has just signed in (req/shell/account/signed-in), on both pages: for a few seconds, or until a
// press anywhere. What it says is kept in the tab while it shows, so a sign-in that brings the study in by reloading the page is
// still told once it is back.
"use strict";
import { after } from "../base/pacing.js";
import { popup } from "../base/placement.js";

const SHOWS_MS = 4000;
const KEPT = "rauntruth-signed-in";
const covered = () => !!document.querySelector("dialog:modal");

/** @param {{ avatar: Element }} deps */
export function signedIn({ avatar }) {
  /** @param {string | null} email */
  const keep = (email) => { try { if (email) sessionStorage.setItem(KEPT, email); else sessionStorage.removeItem(KEPT); } catch { /* no storage: not told after a reload */ } };
  const kept = () => { try { return sessionStorage.getItem(KEPT); } catch { return null; } };
  /** @type {(() => void) | null} */
  let end = null;
  /** @param {string} email */
  function said(email) {
    end?.();
    keep(email);
    const bubble = Object.assign(document.createElement("div"), { className: "tip-bubble", textContent: `Signed in as ${email}` });
    bubble.dataset.tip = "signed-in"; bubble.dataset.screen = "menu"; bubble.setAttribute("role", "status");
    document.body.append(bubble);
    popup(bubble, { anchor: avatar, gap: 10 });
    const heard = new AbortController(), { signal } = heard;
    let stop = () => {};
    const gone = () => { stop(); heard.abort(); bubble.remove(); keep(null); end = null; };
    // a dialog lying over it hides it: its time starts again once the dialog is gone, and a press in one is not for it
    const wait = () => { stop(); stop = after(SHOWS_MS, () => { if (!covered()) gone(); }); };
    document.addEventListener("close", wait, { capture: true, signal });
    document.addEventListener("pointerdown", () => { if (!covered()) gone(); }, { capture: true, signal });
    end = gone;
    wait();
  }
  return {
    said,
    // who is signed in now, as the page starts and whenever it may have changed
    /** @param {string | null} email */
    is(email) {
      const was = kept();
      if (!was) return;
      if (was !== email) { if (end) end(); else keep(null); } else if (!end) said(was);
    },
  };
}
