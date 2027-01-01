// One click telling whoever keeps the site that a person would use it but for one thing it lacks (req/shell/support-requests): the
// email asking for it, and the link that opens it where the page meets the lack.
"use strict";
import { el } from "../base/dom.js";
import { foreignLink } from "../storage/foreign_links.js";
import { mailTo } from "./write_to_us.js";
/** @import { registry } from "../storage/systems.js" */

/** @typedef {Pick<ReturnType<typeof registry>, "ofLink">} Known the storage systems the page has */

/** @param {string} what as read after "support": "Box" */
export const emailFor = (what) => mailTo(`Please support ${what}`, `I would have used RaunTruth if it supported ${what}.`);
// the same for what the page cannot name, which the person fills in
/** @param {string} kind "browser" */
export const emailForAnother = (kind) => mailTo(`Please support another ${kind}`, `I would have used RaunTruth if it supported this ${kind}:\n\n`);

export const NEED = "Tell us you need it";

/** @param {string} words @param {string} href */
export const askLink = (words, href) => el("a", { href, "data-log": "support-request", textContent: words });

// what a refused link offers: says, the refusal in place of the usual one where the link's system is known, and the email; null
// for a text that is no web link, and for a link of a system the page has
/** @param {string} text @param {Known} systems @returns {{ says: string | null, words: string, href: string } | null} */
export function storageAsk(text, systems) {
  const of = systems.ofLink(text) ? null : foreignLink(text);
  if (!of) return null;
  return of.name ? { says: `${of.name} is not supported yet.`, words: NEED, href: emailFor(of.name) }
    : { says: null, words: "Ask for new storage system support", href: emailForAnother("storage system") };
}

// the refusal of a pasted link, as an error line shows it: usual, and where the link is of a system the page lacks, its request
/** @param {string} text @param {string} usual @param {Known} systems @returns {(string | Node)[]} */
export function linkRefused(text, usual, systems) {
  const ask = storageAsk(text, systems);
  return ask ? [`${ask.says ?? usual} `, askLink(ask.words, ask.href)] : [usual];
}
