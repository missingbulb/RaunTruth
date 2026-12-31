// Signing in with Microsoft (req/shell/onedrive/sign-in), with a personal account or an organization's: Microsoft's window gives the page a
// token of about an hour, and leave to have another without the window for a day from then, the most it gives a site with no server. What
// a study's store needs of the token comes from the store, as access.
"use strict";
import { html } from "../../base/dom.js";
import { signInWindow } from "../sign_in_window.js";
import { failure } from "../sign_in_failure.js";
import { microsoftSettings, SETTINGS_WORDS } from "../microsoft_settings.js";
/** @import { StoreAccess } from "../../storage/store_contract.js" */
/** @import { Identity, Tokens, User } from "./identity.js" */
/** @import { TokenGiven, WindowSaid } from "../sign_in_window.js" */

const LOGO = html`<svg viewBox="0 0 21 21" width="20" height="20" aria-hidden="true"><path fill="#f25022" d="M0 0h10v10H0z"/><path fill="#7fba00" d="M11 0h10v10H11z"/><path fill="#00a4ef" d="M0 11h10v10H0z"/><path fill="#ffb900" d="M11 11h10v10H11z"/></svg>`;
const DOOR = "https://login.microsoftonline.com/common/oauth2/v2.0/";
// how Microsoft numbers its refusals of a person whose organization keeps to its administrator the approving of a site
const APPROVAL = /AADSTS(65001|90093|90094|90095|900941|900981)\b/;
/** @type {import("../sign_in_failure.js").Said} */
const FOR_ADMINISTRATORS = { before: "Your organization lets only its administrator approve a site. Send them ", link: { text: "how to approve RaunTruth", href: "../microsoft-approval" }, after: ", then sign in again." };
const DAY_MS = 24 * 3600 * 1000;

// who the person is, as the sign-in's own answer says it: nothing more is asked of Microsoft for it
/** @param {string} sealed @returns {User} */
function userOf(sealed) {
  const part = sealed.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
  const said = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0)))), email = said.email || said.preferred_username || "";
  return { id: `${said.tid}.${said.oid}`, name: said.name || email, email, picture: null };
}

/** @param {{ store: string, access: StoreAccess, config?: { clientId?: string } }} deps @returns {Identity} */
export function microsoft({ store, access, config: { clientId = "" } = {} }) {
  const scopes = `openid profile email offline_access ${access.write}`;
  const refusal = (/** @type {WindowSaid} */ said) => (APPROVAL.test(said.error_description ?? "") ? failure(FOR_ADMINISTRATORS) : null);
  const open = signInWindow({ name: "Microsoft", client: clientId, window: DOOR + "authorize", token: DOOR + "token", refusal });
  // Microsoft names a permission with or without the address it is for
  const has = (/** @type {string | undefined} */ held) => (held ?? "").split(" ").some((s) => s.split("/").at(-1) === access.write);
  // what Microsoft gave, as the page keeps it; until: when what renews it ends, where it does not say
  /** @param {TokenGiven} t @param {number} until @returns {Tokens} */
  const kept = (t, until) => ({ token: t.access_token, until: Date.now() + t.expires_in * 1000, scopes: t.scope || scopes, asked: scopes,
    renews: t.refresh_token ? { by: t.refresh_token, until: t.refresh_token_expires_in ? Date.now() + t.refresh_token_expires_in * 1000 : until } : null });
  return {
    kind: "microsoft", store, name: "Microsoft", key: "rauntruth-microsoft-sign-in", keyLabel: "Who is signed in with Microsoft, Microsoft's token for the hour and what renews it for a day",
    offered: !!clientId, logo: LOGO, settings: SETTINGS_WORDS, guide: null, silent: true, access,
    ready: async () => {}, loaded: () => true,
    async ask({ another = false, email }) {
      const t = await open(scopes, { response_mode: "query", ...(another ? { prompt: "select_account" } : email ? { login_hint: email } : {}) });
      return { ...kept(t, Date.now() + DAY_MS), ...(t.id_token ? { user: userOf(t.id_token) } : {}) };
    },
    renew: async ({ by, until }) => kept(await open.renew(by, scopes), until),
    who: async () => { throw new Error("Microsoft did not say who signed in."); },
    enough: (t) => has(t.scopes) || has(t.asked),
    writes: (t) => has(t.scopes),
    status: async (r) => r.status,
    file: microsoftSettings,
    permit: async () => [],
  };
}
