// The settings that follow a person signed in with Microsoft, as the one file that holds them in their own OneDrive
// (req/shell/account/settings-apart), in the folder OneDrive keeps for the site: it is told no study, no folder and no storage system. They
// see it there, so one they emptied or broke is met as one that says nothing.
"use strict";
import { settingsByPath } from "./settings_by_path.js";
/** @import { Send, SettingsFile } from "./identity/identity.js" */
/** @import { StoreKind } from "../base/log_codes.js" */

const NAME = "rauntruth-settings.json", FILE = `/me/drive/special/approot:/${NAME}:`;
export const SETTINGS_WORDS = {
  kept: `Kept in your OneDrive, in Apps/RaunTruth/${NAME}, so they follow you to every device.`,
  waiting: "your settings, kept in OneDrive",
  place: "OneDrive",
  server: "onedrive",
};

/** @param {{ send: Send, tells: (kind: StoreKind, v: string) => void }} deps @returns {SettingsFile} */
export const microsoftSettings = ({ send, tells }) => settingsByPath({
  id: FILE, name: NAME, place: SETTINGS_WORDS.place, tells,
  // the file's own bytes: Graph's stable address for them sends the page elsewhere until 2027-04-01
  read: () => send(`https://graph.microsoft.com/beta${FILE}/contentStream`),
  write: (body) => send(`https://graph.microsoft.com/v1.0${FILE}/content`, { method: "PUT", headers: { "content-type": "application/json" }, body }),
});
