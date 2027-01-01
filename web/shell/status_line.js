// The status line's text (req/shell/status-bar/short), on both pages: a short message, the whole of what it stands for in its
// help, and, where a click puts right what went wrong, the button that does. A failure of the store's is told by its outcome
// (req/shell/drive/outcomes), never in the store's own words, which the help keeps.
"use strict";
import { refusalKnown } from "../storage/outcomes.js";
import { put } from "../base/redrawn.js";
import { askLink, NEED } from "./support_request.js";
/** @import { Query } from "./page.js" */
/** @import { Refusal } from "../storage/outcomes.js" */

/** @typedef {"sign-in" | "allow" | "restart"} Fix what the button beside a message does: signs in, asks for the permission to add files, or starts the study's code again */
/** @typedef {{ full?: string, fix?: Fix, ask?: string, logged?: boolean }} More ask: the email asking for what the page lacks, a link beside the message (req/shell/support-requests) */
/** @typedef {{ signedOut: string, notPicked: string }} StoreWords the store's own words of why a save failed */
/** @typedef {{ text: string, full: string, fix?: Fix }} Told */

// the longest a message of the page's own may be: what fits a narrow window's bar with its icons beside it
export const LONGEST = 60;

const FIXES = /** @type {const} */ ({ "sign-in": "Sign in", allow: "Allow", restart: "Restart study" });
const message = (/** @type {unknown} */ e) => /** @type {Error | undefined} */ (e)?.message || String(e);

/** @param {Refusal} o @param {{ label: string, words: StoreWords, setup: boolean, offline: boolean }} at @returns {{ why: string, fix?: Fix }} */
function whyOf(o, { label, words, setup, offline }) {
  if (o.kind === "missing") return { why: o.binned ? "the file was deleted" : "file deleted or no longer shared with you" };
  if (o.kind === "changed" && o.edited) return { why: "changed elsewhere, now shown here" };
  if (o.kind === "changed") return { why: setup ? "the study's file was renamed or moved" : "the study owner can fix it in Study Setup" };
  if (o.kind === "denied") {
    if (o.why === "signed-out") return { why: words.signedOut, fix: "sign-in" };
    if (o.why === "unpermitted") return { why: `no permission to add files to ${label}`, fix: "allow" };
    if (o.why === "not-picked") return { why: words.notPicked };
    if (o.why === "not-ours") return { why: setup ? "this site did not make the study's file" : "the study owner can fix it in Study Setup" };
    return { why: "view only. Ask the study owner for edit access" };
  }
  if (o.why === "throttled") return { why: `${label} is busy for about 15 minutes` };
  if (o.why === "stopped") return { why: "it was stopped" };
  // a request the network dropped while the browser is online is the store not answering
  return { why: offline && o.why === "offline" ? "you are offline" : `${label} did not answer` };
}

// what failed and why: the store's outcome in the page's words, any other failure in its own; the reason in the help alone where
// both do not fit
/**
 * @param {string} lead
 * @param {unknown} e
 * @param {{ label: string, words: StoreWords, setup?: boolean, offline?: boolean }} at
 * @returns {Told}
 */
export function failure(lead, e, { label, words, setup = false, offline = !navigator.onLine || document.documentElement.classList.contains("offline") }) {
  const o = refusalKnown(e), { why, fix } = o ? whyOf(o, { label, words, setup, offline }) : { why: message(e) };
  const text = `${lead}: ${why}`;
  return { text: text.length > LONGEST ? lead : text, full: `${lead}: ${message(e)}`, ...(fix ? { fix } : {}) };
}

// a file's name with what is said of it after, a long name shortened in its middle so that what is said shows
/** @param {string} name @param {string} says @returns {string} */
export function ofFile(name, says) {
  const room = Math.max(12, LONGEST - says.length - 1);
  if (name.length <= room) return `${name} ${says}`;
  const end = Math.floor((room - 1) / 2);
  return `${name.slice(0, room - 1 - end)}…${name.slice(-end)} ${says}`;
}

// the line drawn: draw(text, err, more). fixes: what each button's click does, settling once it is over, the message then gone where it did it
/**
 * @param {{ $: Query, fixes: Partial<Record<Fix, () => Promise<unknown>>>, fixed: () => void }} deps
 */
export function statusLine({ $, fixes, fixed }) {
  const line = $("#status"), button = /** @type {HTMLButtonElement} */ ($("#status-fix"));
  // on the page from the first message that asks
  const asking = askLink(NEED, "");
  /** @type {Fix | null} */
  let fix = null;
  button.onclick = () => {
    const run = fix && fixes[fix];
    if (!run) return;
    button.disabled = true;
    run().then(fixed, (e) => console.info("the status line's button:", message(e))).finally(() => { button.disabled = false; });
  };
  return (/** @type {string} */ text, /** @type {boolean} */ err, /** @type {More} */ more = {}) => {
    line.textContent = text; line.classList.toggle("err", err);
    // an error's words whole in its help, for a bar too narrow to show them
    const help = more.full ?? (err ? text : "");
    if (help) line.dataset.help = help; else delete line.dataset.help;
    if (more.ask && !asking.isConnected) line.after(asking);
    put(asking, { hidden: !more.ask, ...(more.ask ? { attrs: { href: more.ask } } : {}) });
    fix = more.fix ?? null; button.hidden = !fix; button.classList.toggle("shine", !!fix); button.textContent = fix ? FIXES[fix] : "";
  };
}
