// Whose settings (req/shell/account/settings-carried): an account signed in with on this computer for the first time, where settings of
// someone else are kept, asks whether they are this person's too. None is chosen until the person says so, and what they say is changed in
// Settings at any time, each account then having again what it changed itself.
"use strict";
import { html, attrs } from "../base/dom.js";
import { redrawHTML } from "../base/redrawn.js";
import { agoWords } from "../base/text.js";
/** @import { Person } from "./settings_files.js" */

const NAMES = { google: "Google", dropbox: "Dropbox", microsoft: "Microsoft" };
const accountOf = (/** @type {{ kind: string, email: string }} */ w) => `${w.email} (${/** @type {Record<string, string>} */ (NAMES)[w.kind] ?? w.kind})`;
// a person as the page names them: their accounts, or this computer's own settings, and when they last changed one
/** @param {Person} p */
export const personWords = (p) => ({
  name: p.accounts.length ? p.accounts.map(accountOf).join(" and ") : "Settings of this computer, used while not signed in",
  when: p.at ? `changed ${agoWords(p.at)}` : "",
});

/** @param {{ dialog: HTMLDialogElement }} deps */
export function settingsQuestion({ dialog }) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  /** @type {((id: string | null) => void) | null} */
  let answer = null;
  const settle = (/** @type {string | null} */ id) => { const told = answer; answer = null; if (dialog.open) dialog.close(); told?.(id); };
  $("#whose-go").onclick = () => settle(/** @type {HTMLInputElement | null} */ (dialog.querySelector("[name=whose]:checked"))?.value || null);
  dialog.addEventListener("close", () => { if (!dialog.open) settle(null); });
  /** @type {(who: { email: string, company: string }, people: Person[]) => Promise<string | null>} */
  return (who, people) => new Promise((ok) => {
    answer?.(null);
    answer = ok;
    $("#whose-who").textContent = `You signed in as ${who.email} (${who.company}).`;
    const row = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string} */ when) => html`<label class="whose-row"><input type="radio" name="whose" value="${id}" ${attrs({ checked: !id })}><span>${name}</span><span class="dim">${when}</span></label>`;
    redrawHTML($("#whose-list"), html`${people.map((p) => { const w = personWords(p); return row(p.id, w.name, w.when); })}${row("", "None of these: start new", "")}`);
    dialog.showModal();
  });
}
