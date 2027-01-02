// The storage systems people keep images in that the page cannot read, each known by its links' host, so a person pasting one
// is told which it is (req/shell/support-requests).
"use strict";

/** @type {readonly { name: string, host: RegExp }[]} */
const UNSUPPORTED = [{ name: "Box", host: /(^|\.)box\.com$/ }];

// the host a pasted web link names, its scheme written or not, or null where the text is no web link
/** @param {string} text @returns {string | null} */
function hostOf(text) {
  const at = text.trim().match(/^(https?:\/\/)?([\w-]+(?:\.[\w-]+)+)(?=[:/?#]|$)\S*$/i);
  return at && (at[1] || at[0].includes("/")) ? at[2].toLowerCase() : null;
}

// what a web link the page's own systems did not know is of: an unsupported system by its name, name null for any other service; null
// where the text is no web link
/** @param {string} text @returns {{ name: string | null } | null} */
export function foreignLink(text) {
  const host = hostOf(text);
  return host === null ? null : { name: UNSUPPORTED.find((s) => s.host.test(host))?.name ?? null };
}
