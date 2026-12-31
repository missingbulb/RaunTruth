// A person's connection to Dropbox (req/shell/dropbox/connection), beside who they are on the page: Dropbox's own window, opened in their
// click, gives the site a code, which the page changes for a token of about four hours. With no server the site is given nothing
// longer-lived, so a token run out is asked for again in a click, Dropbox's window then closing by itself. Kept on this device alone.
"use strict";
import { fetchOnline } from "../fetch_online.js";
import { randomId } from "../../base/random.js";
import { work } from "../../base/pending.js";
/** @import { StoreConnection } from "../store_contract.js" */

const WINDOW = "https://www.dropbox.com/oauth2/authorize", TOKEN = "https://api.dropboxapi.com/oauth2/token", ME = "https://api.dropboxapi.com/2/users/get_current_account";
// what the site asks to do: know whose Dropbox it is, list, read and write files, and see how a folder is shared
const SCOPES = "account_info.read files.metadata.read files.content.read files.content.write sharing.read sharing.write";
// the site's page Dropbox's window comes back to, at the address registered with Dropbox, and the channel it says the answer on
const BACK = "/connected", CHANNEL = "rauntruth-connected";
export const CONNECTED = "rauntruth-dropbox-connection";
// a token this close to running out is not used
const MARGIN = 60 * 1000;

/** @typedef {{ token: string | null, until: number, user: { name: string, email: string } | null }} Connected */
/** @typedef {{ code?: string, state?: string, error?: string, error_description?: string }} WindowSaid */

/** @param {ArrayBuffer} b */
const base64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** @param {string} appKey @returns {StoreConnection} */
export function dropboxConnection(appKey) {
  /** @returns {Connected | null} */
  const read = () => { try { return JSON.parse(/** @type {string} */ (localStorage.getItem(CONNECTED))) || null; } catch { return null; } };
  let me = read();
  const keep = () => { try { if (me) localStorage.setItem(CONNECTED, JSON.stringify(me)); else localStorage.removeItem(CONNECTED); } catch { /* private mode: this page only */ } };
  const live = () => !!me?.token && Date.now() < me.until - MARGIN;
  /** @type {(() => void)[]} */
  const hears = [];
  /** @type {(wanted: boolean) => void} */
  let asks = () => {};
  // the requests waiting for the person to connect again
  /** @type {((token: string | null) => void)[]} */
  let waiting = [];
  const told = () => {
    if (live() || !me) { const w = waiting; waiting = []; for (const go of w) go(me?.token ?? null); asks(false); }
    for (const fn of hears) fn();
  };
  addEventListener("storage", (e) => { if (e.key === CONNECTED) { me = read(); told(); } });

  // the window under way, given up where it is asked for again
  /** @type {AbortController | null} */
  let asking = null;
  // what Dropbox's window says to the page it comes back to, for this asking alone
  /** @param {string} state @param {AbortSignal} signal @returns {Promise<WindowSaid>} */
  const answer = (state, signal) => new Promise((ok, fail) => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e) => { if (e.data?.state === state) { channel.close(); ok(e.data); } };
    signal.addEventListener("abort", () => { channel.close(); fail(new Error("Asked again.")); });
  });
  /** @param {string} token @returns {Promise<{ name: string, email: string }>} */
  async function whose(token) {
    const r = await fetchOnline(ME, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: "null" });
    if (!r.ok) throw new Error(`Dropbox gave no account details (${r.status}).`);
    const u = await r.json();
    return { name: u.name?.display_name || u.email, email: u.email };
  }
  async function connect() {
    if (!appKey) throw new Error("This site has no Dropbox app key.");
    asking?.abort();
    const mine = asking = new AbortController(), state = randomId(), verifier = (randomId() + randomId()).replaceAll("-", ""), back = location.origin + BACK;
    // opened before anything is waited for, while the click still lets it open
    const win = open("", "rauntruth-dropbox", "popup,width=620,height=760");
    if (!win) throw new Error("Dropbox's window did not open: let this site open pop-ups, then click again.");
    const said = answer(state, mine.signal);
    said.catch(() => {});
    const sum = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    win.location.href = `${WINDOW}?${new URLSearchParams({ client_id: appKey, response_type: "code", code_challenge: sum, code_challenge_method: "S256", redirect_uri: back, state, scope: SCOPES })}`;
    const got = await work.asking(said);
    if (!got.code) throw new Error(got.error === "access_denied" ? "Dropbox was not connected: its window was answered no." : `Dropbox did not connect (${got.error_description || got.error || "no code"}).`);
    const r = await fetchOnline(TOKEN, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code: got.code, client_id: appKey, code_verifier: verifier, redirect_uri: back }) });
    if (!r.ok) throw new Error(`Dropbox gave no token (${r.status}).`);
    const t = await r.json();
    me = { token: t.access_token, until: Date.now() + t.expires_in * 1000, user: await whose(t.access_token) };
    asking = null;
    keep(); told();
  }

  return {
    offered: !!appKey, connect: work.counting("Dropbox connecting", connect),
    disconnect() { me = null; keep(); told(); },
    signedIn: () => !!me, user: () => me?.user ?? null, token: () => (live() ? /** @type {Connected} */ (me).token : null),
    // a token to ask with: waits for the person's click where theirs ran out; null offline, or with no Dropbox connected
    async forRead() {
      if (!me || live()) return me?.token ?? null;
      if (!navigator.onLine) return null;
      asks(true);
      return work.asking(new Promise((ok) => { waiting.push(ok); }));
    },
    // a refusal of an earlier token says nothing of the one connected since
    refused(token) { if (me && (token === undefined || me.token === token)) { me = { ...me, token: null }; keep(); } },
    changed(fn) { hears.push(fn); }, wanted(fn) { asks = fn; if (waiting.length) fn(true); },
  };
}
