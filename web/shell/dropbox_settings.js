// The settings that follow a person signed in with Dropbox, as the one file that holds them in their own Dropbox
// (req/shell/account/settings-apart): it is told no study, no folder and no storage system. They see it there, so one they
// emptied or broke is met as one that says nothing.
"use strict";
/** @import { Send, SettingsFile } from "./identity/identity.js" */
/** @import { StoreKind } from "../base/log_codes.js" */

const PATH = "/Apps/RaunTruth/rauntruth-settings.json", NAME = "rauntruth-settings.json";
const CONTENT = "https://content.dropboxapi.com/2/files/";
export const SETTINGS_WORDS = {
  kept: `Kept in your Dropbox, in ${PATH.slice(1)}, so they follow you to every device.`,
  waiting: "your settings, kept in Dropbox",
  place: "Dropbox",
  server: "dropbox",
};

/** @param {{ send: Send, tells: (kind: StoreKind, v: string) => void }} deps @returns {SettingsFile} */
export function dropboxSettings({ send, tells }) {
  /** @param {string} route @param {Record<string, unknown>} arg @param {string} [body] */
  const asked = (route, arg, body) => send(CONTENT + route, { method: "POST", headers: { "dropbox-api-arg": JSON.stringify(arg), ...(body === undefined ? {} : { "content-type": "application/octet-stream" }) }, body },
    { writes: body !== undefined });
  // read as it is looked for, one request for both, and given to the read that follows
  /** @type {Record<string, unknown> | null | undefined} */
  let found;
  /** @returns {Promise<Record<string, unknown> | null>} */
  async function read() {
    const text = await (await asked("download", { path: PATH })).text();
    tells("read", NAME);
    try { const doc = JSON.parse(text); if (doc && typeof doc === "object" && !Array.isArray(doc)) return doc; } catch { /* said below */ }
    console.warn("the settings file in Dropbox holds no settings: it is started again");
    return null;
  }
  /** @param {StoreKind} kind @param {string} body */
  const write = async (kind, body) => { found = undefined; await asked("upload", { path: PATH, mode: "overwrite", mute: true }, body); tells(kind, NAME); return PATH; };
  return {
    async find() {
      try { found = await read(); return PATH; } catch (e) { if (/** @type {{ status?: number }} */ (e)?.status === 404) return null; throw e; }
    },
    async read() { if (found === undefined) return read(); const doc = found; found = undefined; return doc; },
    make: (body) => write("create", body),
    replace: (_, body) => write("write", body),
  };
}
