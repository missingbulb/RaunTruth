// What went wrong with a sign-in, said in the dialog it was asked from: words, and in a refusal the person can take further, a link among
// them (req/shell/onedrive/approval).
"use strict";
import { el } from "../base/dom.js";

/** @typedef {{ before: string, link: { text: string, href: string }, after: string }} Said */
/** @typedef {{ message: string, said?: Said }} Failure */

// an error whose words hold a link; read as words alone, it says the same
/** @param {Said} said */
export const failure = (said) => Object.assign(new Error(said.before + said.link.text + said.after), { said });

/** @param {Failure} e @returns {(string | Node)[]} */
export const wordsOf = ({ message, said }) => (said ? [said.before, el("a", { href: said.link.href, target: "_blank", rel: "noopener", textContent: said.link.text }), said.after] : [message]);

/** @param {HTMLElement} at @param {Failure | string | null} why nothing, for no failure */
export function sayFailure(at, why) {
  // redrawn whole: one short refusal in place of another
  at.replaceChildren(...(!why ? [] : typeof why === "string" ? [why] : wordsOf(why)));
  at.hidden = !why;
}
