// The document a study's code runs in: a sandboxed frame of an opaque origin inside a wrapper of the shell's own, both
// written whole into the frame's srcdoc, so neither has an address, a header to be served with or a file to be missing
// offline. The policy allows no network. The wrapper is there for its frame-src, which a browser holds the frame inside
// it to: without it the study could send the frame itself to any address.

import { work } from "../base/pending.js";

// what every frame of a study's is allowed; no more, or its origin is the site's
export const SANDBOX = "allow-scripts";

// The policy of both documents: scripts are the boot script, named by its hash, since a nonce could be read and used
// again, and what the frame makes a blob of. The study's own document also passes its markup by the boot script.
/** @param {string} hash */
const policy = (hash) => `default-src 'none'; script-src 'sha256-${hash}' blob: 'wasm-unsafe-eval'; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:`;
const WRAPPER_ONLY = "; frame-src 'none'", STUDY_ONLY = "; require-trusted-types-for 'script'";

/** @param {string} content */
const says = (content) => `<!doctype html><meta http-equiv="Content-Security-Policy" content="${content}">`;
/** @param {string} text */
const quoted = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

// the srcdoc of the frame the shell makes, boot being the text of inside/boot.js
/** @param {string} boot @returns {Promise<string>} */
export async function bootDocument(boot) {
  const digest = new Uint8Array(await work.during(crypto.subtle.digest("SHA-256", new TextEncoder().encode(boot)), "the sandbox's document"));
  const allowed = policy(btoa(String.fromCharCode(...digest)));
  const study = `${says(allowed + STUDY_ONLY)}<meta http-equiv="x-dns-prefetch-control" content="off"><body><script>${boot}</script>`;
  return `${says(allowed + WRAPPER_ONLY)}<style>body { margin: 0 } iframe { display: block; border: 0; width: 100%; height: 100vh }</style><iframe sandbox="${SANDBOX}" srcdoc="${quoted(study)}"></iframe>`;
}
