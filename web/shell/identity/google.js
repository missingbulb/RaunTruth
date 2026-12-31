// Signing in with Google (req/shell/account/sign-in): Google signs the user in in its own window and hands this page a token. It is who
// the user is, and nothing of where a study's files are: the permissions a store needs of the token come from the store, as
// access. The services it reaches: Google's sign-in script and window, and its account details (name, email, picture).
"use strict";
import { html } from "../../base/dom.js";
import { shot } from "../../base/guide_shots.js";
import { askedAgain } from "../sign_in_window.js";
import { googleSettings, SETTINGS_SCOPE, SETTINGS_WORDS } from "../google_settings.js";
/** @import { StoreAccess } from "../../storage/store_contract.js" */
/** @import { Identity, Tokens } from "./identity.js" */
/** @import { Guide } from "../guide.js" */

// the little of Google's sign-in script the page uses (accounts.google.com/gsi/client)
/** @typedef {{ access_token: string, expires_in: number, scope?: string, error?: string }} TokenResponse */
/** @typedef {{ requestAccessToken(options?: { prompt?: string, login_hint?: string }): void }} TokenClient */
/** @typedef {{ client_id: string, scope: string, callback: (t: TokenResponse) => void, error_callback: (e: { type: string }) => void }} TokenClientConfig */
/** @typedef {{ accounts: { oauth2: { initTokenClient(config: TokenClientConfig): TokenClient } } }} GoogleIdentity */

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
const USER_INFO = "https://openidconnect.googleapis.com/v1/userinfo";
// Google's "G", on the buttons that sign in with it
const LOGO = html`<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
// Google's window giving no token, as the user is told it (req/shell/account/sign-in-again)
/** @type {Record<string, string>} */
const WINDOW = {
  popup_closed: "Google's window was closed before it answered.",
  popup_failed_to_open: "Google's window did not open: let this site open pop-ups, then click again.",
};
// The guide to Google's windows (req/shell/account/consent-guide): while the site is unverified Google hides the way in.
/** @type {StoreAccess["steps"]} */
const UNVERIFIED = [
  { shot: shot("advanced"), alt: "If Google says it hasn't verified this app, click Advanced.", clicks: [[17, 56.5]] },
  { shot: shot("go"), alt: "Then click Go to rauntruth.com (unsafe).", clicks: [[31, 68]] },
];
/** @param {StoreAccess} access @returns {Guide} */
const signInGuide = (access) => ({
  title: "Google will ask you this next", logo: LOGO, go: "Open Google's window", wait: "Waiting for Google: follow these steps in Google's window.",
  why: `Without this you can't sign in to RaunTruth. After getting Google's review of this site - this screen will be gone. Sorry for the hassle. ${access.asks}`,
  steps: [...UNVERIFIED, ...access.steps],
});

/** @param {{ store: string, access: StoreAccess, config?: { apiKey?: string, clientId?: string } }} deps @returns {Identity} */
export function google({ store, access, config: { apiKey = "", clientId = "" } = {} }) {
  const scopes = `openid email profile ${SETTINGS_SCOPE} ${access.read} ${access.write}`;
  let /** @type {TokenClient | null} */ client = null, /** @type {Promise<void> | null} */ script = null,
    /** @type {{ ok: (t: Tokens) => void, fail: (e: Error) => void } | null} */ asking = null;
  /** @param {(a: NonNullable<typeof asking>) => void} tell */
  const answered = (tell) => { const a = asking; asking = null; if (a) tell(a); };
  // Google's script, loaded only for someone signing in or signed in; its token client asks for the token
  const ready = () => (script ||= new Promise((ok, fail) => document.head.append(Object.assign(document.createElement("script"), { src: GOOGLE_SCRIPT, async: true, onload: ok, onerror: fail })))
    .then(() => {
      client = /** @type {typeof window & { google: GoogleIdentity }} */ (window).google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: scopes,
        callback: (t) => {
          if (t.error) { console.warn("Google gave no token:", t.error); return answered((a) => a.fail(new Error(`Google did not sign you in (${t.error}).`))); }
          answered((a) => a.ok({ token: t.access_token, until: Date.now() + t.expires_in * 1000, scopes: t.scope || scopes, asked: scopes }));
        },
        // Google's window did not open, or was closed before it answered
        error_callback: (e) => { console.warn("Google's sign-in window:", e.type); answered((a) => a.fail(new Error(WINDOW[e.type] || `Google's window: ${e.type}.`))); },
      });
    })
    .catch((e) => { script = null; console.warn("Google sign-in did not load:", e); }));
  const holds = (/** @type {string | undefined} */ held, /** @type {string} */ scope) => (held || "").split(" ").includes(scope);
  return {
    kind: "google", store, name: "Google", key: "rauntruth-google-sign-in", keyLabel: "Who is signed in with Google, Google's token for the hour",
    offered: !!clientId, logo: LOGO, settings: SETTINGS_WORDS, guide: signInGuide(access), silent: false, access,
    ready, loaded: () => !!client,
    ask: ({ first = false, anew = false, email }) => new Promise((ok, fail) => {
      answered((a) => a.fail(askedAgain()));
      const mine = asking = { ok, fail };
      const go = () => client?.requestAccessToken(first ? undefined : { prompt: anew ? "consent" : "", login_hint: email });
      if (client) go(); else ready().then(() => { if (asking !== mine) return; if (client) go(); else answered((a) => a.fail(new Error("Google's sign-in did not load"))); });
    }),
    async who(send) { const u = await (await send(USER_INFO)).json(); return { name: u.name || u.email, email: u.email, picture: u.picture || null }; },
    // one from before the page read the store, or before it asked to add files there; a user who then leaves that box unticked is
    // not asked again
    enough: (t) => holds(t.scopes, access.read) && (holds(t.scopes, access.write) || holds(t.asked, access.write)),
    writes: (t) => holds(t.scopes, access.write),
    status: async (r) => r.status,
    file: googleSettings,
    permit: (ids, token) => access.pick({ ids, token, key: apiKey, client: clientId }),
  };
}
