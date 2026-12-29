// The study page's address names what is open (req/shell/image/address): #<sha> for the study index's image whose SHA-256
// starts with those hex digits, #<sha>+model once its common model is loaded too. No id of the store is ever in it.
import { addTips } from "../base/tips.js";
const BY_SHA = /^#([0-9a-f]{7,64})(\+model)?$/i;
// an address of before, by the image's number in the index: a SHA-256's seven digits or more are never read as one
const BY_NUMBER = /^#(\d{1,6})(\+model)?$/;
// how many hex digits of the SHA-256 an address the page writes holds
const SHORT = 7;

/** @typedef {{ sha: string, n?: undefined, model: boolean } | { n: number, sha?: undefined, model: boolean }} ImageAt */

export const imageAddress = {
  // {sha, model} for a hash naming an image by its SHA-256's start, {n, model} for one naming it by its number, else null
  /**
   * @param {string} hash
   * @returns {ImageAt | null}
   */
  parse(hash) {
    const old = BY_NUMBER.exec(hash);
    if (old) return { n: Number(old[1]), model: !!old[2] };
    const m = BY_SHA.exec(hash);
    return m ? { sha: m[1].toLowerCase(), model: !!m[2] } : null;
  },
  // the hash naming the image of that SHA-256, with its model; "" for an image with none
  /** @param {{ sha?: string | null, model?: boolean }} at */
  format({ sha, model = false }) {
    return sha ? `#${sha.slice(0, SHORT)}${model ? "+model" : ""}` : "";
  },
  // whether an address names the study index's image entry
  /**
   * @param {ImageAt | null | undefined} at
   * @param {{ sha?: string | null, n?: number } | null | undefined} entry
   */
  names(at, entry) {
    if (!at || !entry) return false;
    return at.sha ? !!entry.sha?.startsWith(at.sha) : entry.n === at.n;
  },
  // what the status line calls the image an address asks for
  /** @type {(at: ImageAt) => string} */
  label: (at) => (at.sha ? at.sha : `numbered ${at.n}`),
};

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 16, for: "view", title: "Send this view", text: "The page's address names the open image, and its model once loaded: copy it to bring a colleague to the same view.", demo: "address" },
]);
