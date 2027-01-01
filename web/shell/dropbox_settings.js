// The settings that follow a person signed in with Dropbox, as the one file that holds them in their own Dropbox
// (req/shell/account/settings-apart): it is told no study, no folder and no storage system.
"use strict";
import { settingsByPath } from "./settings_by_path.js";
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
  return settingsByPath({ id: PATH, name: NAME, place: SETTINGS_WORDS.place, tells, read: () => asked("download", { path: PATH }), write: (body) => asked("upload", { path: PATH, mode: "overwrite", mute: true }, body) });
}
