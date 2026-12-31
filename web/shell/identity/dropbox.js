// Signing in with Dropbox (req/shell/dropbox/sign-in): Dropbox's window gives the page a token of about four hours. With no server the site
// is given nothing longer-lived, so one run out is asked for again in a click, the window then closing by itself. What a
// study's store needs of the token comes from the store, as access.
"use strict";
import { html } from "../../base/dom.js";
import { signInWindow } from "../sign_in_window.js";
import { dropboxSettings, SETTINGS_WORDS } from "../dropbox_settings.js";
/** @import { StoreAccess } from "../../storage/store_contract.js" */
/** @import { Identity } from "./identity.js" */

const ME = "https://api.dropboxapi.com/2/users/get_current_account";
const LOGO = html`<svg viewBox="0 0 24 21" width="22" height="20" aria-hidden="true"><path fill="#0061ff" d="M6 .5l6 3.8-6 3.8-6-3.8zM18 .5l6 3.8-6 3.8-6-3.8zM0 11.9l6-3.8 6 3.8-6 3.8zM18 8.1l6 3.8-6 3.8-6-3.8zM6 17l6-3.8 6 3.8-6 3.8z"/></svg>`;

/** @param {{ store: string, access: StoreAccess, config?: { appKey?: string } }} deps @returns {Identity} */
export function dropbox({ store, access, config: { appKey = "" } = {} }) {
  // to know whose Dropbox it is, beside what the store asks; the settings file is one more file of theirs
  const scopes = `account_info.read ${access.read} ${access.write}`;
  const open = signInWindow({ name: "Dropbox", client: appKey, window: "https://www.dropbox.com/oauth2/authorize", token: "https://api.dropboxapi.com/oauth2/token" });
  const holds = (/** @type {string | undefined} */ held, /** @type {string} */ asked) => asked.split(" ").every((s) => (held || "").split(" ").includes(s));
  return {
    kind: "dropbox", store, name: "Dropbox", key: "rauntruth-dropbox-sign-in", keyLabel: "Who is signed in with Dropbox, Dropbox's token for four hours",
    offered: !!appKey, logo: LOGO, settings: SETTINGS_WORDS, guide: null, silent: true, access,
    ready: async () => {}, loaded: () => true,
    async ask({ another = false }) {
      // Dropbox's own way to another account: signed out of Dropbox in its window, to sign in anew
      const t = await open(scopes, another ? { force_reauthentication: "true" } : {});
      return { token: t.access_token, until: Date.now() + t.expires_in * 1000, scopes: t.scope || scopes, asked: scopes };
    },
    async who(send) {
      const u = await (await send(ME, { method: "POST", headers: { "content-type": "application/json" }, body: "null" })).json();
      return { id: u.account_id, name: u.name?.display_name || u.email, email: u.email, picture: null };
    },
    enough: (t) => holds(t.scopes, scopes) || holds(t.asked, scopes),
    writes: (t) => holds(t.scopes, access.write),
    // an item that is not there is said in the words of its answer
    status: async (r) => (r.status === 409 && /not_found/.test(await r.clone().text()) ? 404 : r.status),
    file: dropboxSettings,
    permit: async () => [],
  };
}
