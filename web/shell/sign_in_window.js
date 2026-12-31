// A company's own sign-in window, for the page to be given a token by it with no server of the site's: opened in the person's click, it
// comes back to the site's page /connected with a code, which that page hands over and the one asking changes for a token, proving by a
// secret of its own that it is who asked (OAuth's code flow with PKCE).
"use strict";
import { fetchOnline } from "../storage/fetch_online.js";
import { randomId } from "../base/random.js";
import { work } from "../base/pending.js";

// the page the window comes back to, at the address registered with the company, and the channel it says the answer on
const BACK = "/connected", CHANNEL = "rauntruth-connected";

/** @typedef {{ code?: string, state?: string, error?: string, error_description?: string }} WindowSaid */
/** @typedef {{ access_token: string, expires_in: number, scope?: string, refresh_token?: string, refresh_token_expires_in?: number, id_token?: string }} TokenGiven */

/** @param {ArrayBuffer} b */
const base64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** One asked for again before it answered: the person's new click, and no failure */
export const askedAgain = () => Object.assign(new Error("Asked again."), { cancelled: true });

/**
 * name: the company's, as the person is told it; client: the site's id there. What it gives opens the window, and settles once it has answered;
 * asked again meanwhile, it starts afresh, as a window closed says nothing. Its renew has another token by what one gave to renew it, with no
 * window; refusal: what the person is told of a refusal of the company's own, null for the usual words
 * @param {{ name: string, client: string, window: string, token: string, refusal?: (said: WindowSaid) => string | null }} company
 */
export function signInWindow({ name, client, window: address, token, refusal = () => null }) {
  /** @type {AbortController | null} */
  let asking = null;
  // what the window says to the page it comes back to, for this asking alone
  /** @param {string} state @param {AbortSignal} signal @returns {Promise<WindowSaid>} */
  const answer = (state, signal) => new Promise((ok, fail) => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e) => { if (e.data?.state === state) { channel.close(); ok(e.data); } };
    signal.addEventListener("abort", () => { channel.close(); fail(askedAgain()); });
  });
  /** @param {string} scope @param {Record<string, string>} [more] @returns {Promise<TokenGiven>} */
  const ask = async (scope, more = {}) => {
    asking?.abort();
    const mine = asking = new AbortController(), state = randomId(), verifier = (randomId() + randomId()).replaceAll("-", ""), back = location.origin + BACK;
    // opened before anything is waited for, while the click still lets it open
    const win = open("", `rauntruth-${name.toLowerCase()}`, "popup,width=620,height=760");
    if (!win) throw new Error(`${name}'s window did not open: let this site open pop-ups, then click again.`);
    const said = answer(state, mine.signal);
    said.catch(() => {});
    const sum = base64url(await work.during(crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)), "the sign-in window asked"));
    win.location.href = `${address}?${new URLSearchParams({ client_id: client, response_type: "code", code_challenge: sum, code_challenge_method: "S256", redirect_uri: back, state, scope, ...more })}`;
    const got = await said;
    if (!got.code) throw new Error(refusal(got) ?? (got.error === "access_denied" ? `${name} did not sign you in: its window was answered no.` : `${name} did not sign you in (${got.error_description || got.error || "no code"}).`));
    return work.during(given(got.code, verifier, back, mine.signal), "the sign-in's token");
  };
  // the code the window gave, changed for a token
  /** @param {string} code @param {string} verifier @param {string} back @param {AbortSignal} signal @returns {Promise<TokenGiven>} */
  async function given(code, verifier, back, signal) {
    const got = await traded({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: back });
    if (signal.aborted) throw askedAgain();
    return got;
  }
  /** @param {Record<string, string>} what @returns {Promise<TokenGiven>} */
  async function traded(what) {
    const r = await fetchOnline(token, { method: "POST", body: new URLSearchParams({ client_id: client, ...what }) });
    if (!r.ok) throw Object.assign(new Error(`${name} gave no token (${r.status}).`), { status: r.status });
    return r.json();
  }
  /** @param {string} by @param {string} scope */
  const renew = (by, scope) => traded({ grant_type: "refresh_token", refresh_token: by, scope });
  return Object.assign(ask, { renew });
}
