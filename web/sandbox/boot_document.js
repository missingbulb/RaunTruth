// The frame a study's code runs in: frame.html, sandboxed to an opaque origin, inside wrapper.html, both written
// whole into the frame's srcdoc, so neither has an address, a header to be served with or a file to be missing
// offline.

import { work } from "../base/pending.js";

/** @typedef {{ wrapper: string, frame: string, boot: string }} Documents the texts of wrapper.html, frame.html and inside/boot.js */

/** @param {string} text */
const quoted = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
// a document with its holes filled, {name} by name
/** @param {string} document @param {Record<string, string>} holes */
function filled(document, holes) {
  return document.replace(/\{(hash|boot|frame)\}/g, (_, name) => holes[name]);
}

// the document of the frame the shell makes
/** @param {Documents} texts @returns {Promise<string>} */
export async function bootDocument({ wrapper, frame, boot }) {
  const digest = new Uint8Array(await work.during(crypto.subtle.digest("SHA-256", new TextEncoder().encode(boot)), "the sandbox's document"));
  const hash = btoa(String.fromCharCode(...digest));
  return filled(wrapper, { hash, frame: quoted(filled(frame, { hash, boot })) });
}

// a frame of that document, not yet on the page; allowed scripts and no more, or its origin is the site's
/** @param {string} written bootDocument's */
export function sandboxFrame(written) {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.srcdoc = written;
  return frame;
}
