// The settings that follow a user, as the one file that holds them in their own Google Drive (req/shell/account/settings-apart):
// rauntruth-settings.json in the hidden folder Google keeps for this site, which no one finds by browsing and no study
// is in. It goes with the Google sign-in and with nothing else: it is told no study, no folder and no storage system, so
// whichever of those a study uses, the settings are read and written here. It uses the Drive API as the store of a
// study's files does, under a permission of its own.
//   send(url, init)   Google's answer to a request in the user's name, or an Error with its status
//   tells(kind, v)    each request answered, for the log
"use strict";
import { everyPage, multipart, toldAnswer, toldItem, FILES, MORE, UPLOAD } from "../storage/drive_api.js";
import { addTips } from "../base/tips.js";
/** @import { StoreKind } from "../base/log_codes.js" */

// the storage system whose files a Google account opens
export const GOOGLES = "drive";
// Google's permission for that folder alone
export const SETTINGS_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const FOLDER = "appDataFolder";
const NAME = "rauntruth-settings.json";
const HIDDEN = "the site's own hidden folder in your Drive";
// the words the page says about where the settings are
export const SETTINGS_WORDS = {
  kept: "Kept in your Google Drive, so they follow you to every device.",
  waiting: "your settings, kept in Drive",
  place: "Google Drive",
  // the server the page shows as called for them
  server: "drive",
};

/** @param {{ send: (url: string, init?: RequestInit & { headers?: Record<string, string> }) => Promise<Response>, tells: (kind: StoreKind, v: string) => void }} deps */
export function googleSettings({ send, tells }) {
  /** @param {StoreKind} kind @param {string} item @param {string} url @param {RequestInit & { headers?: Record<string, string> }} [init] */
  const asked = async (kind, item, url, init) => {
    try { const r = await send(url, init); if (kind !== "create") tells(kind, item); return r; }
    catch (e) { const status = /** @type {{ status?: number } | undefined} */ (e)?.status; if (status) tells(kind, toldAnswer(item, status)); throw e; }
  };
  return {
    // the file's id, or null where the user has none yet
    /** @returns {Promise<string | null>} */
    async find() {
      const q = encodeURIComponent(`name = '${NAME}'`);
      const found = /** @type {{ id: string }[]} */ (await everyPage(async (u) => (await asked("list", HIDDEN, u)).json(), `${FILES}?spaces=${FOLDER}&q=${q}&fields=${MORE},files(id)`));
      return found.length ? found[0].id : null;
    },
    // the file made, holding body: its id
    /** @param {string} body @returns {Promise<string>} */
    async make(body) {
      const upload = await multipart({ name: NAME, parents: [FOLDER] }, body, "application/json");
      const id = (await (await asked("create", NAME, `${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", ...upload })).json()).id;
      tells("create", toldItem(id, NAME));
      return id;
    },
    /** @param {string} id @returns {Promise<Record<string, unknown>>} */
    read: async (id) => (await asked("read", toldItem(id, NAME), `${FILES}/${id}?alt=media`)).json(),
    /** @param {string} id @param {string} body */
    replace: (id, body) => asked("write", toldItem(id, NAME), `${UPLOAD}/${id}?uploadType=media`, { method: "PATCH", headers: { "content-type": "application/json" }, body }),
  };
}

// its tip in the empty viewer (req/shell/image/tips)
addTips([
  { n: 24, title: "Settings that travel", text: "Sign in and your settings follow you to any computer, kept in your own Google Drive, Dropbox or OneDrive.", needs: ["signed-out"], show: "#user-menu > summary", demo: "travel" },
]);
