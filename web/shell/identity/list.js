// Every company a person may sign in with, in the order the page offers them; the one place one is added (req/shell/account/sign-in)
"use strict";
import { google } from "./google.js";
import { dropbox } from "./dropbox.js";
import { microsoft } from "./microsoft.js";
import { GOOGLES } from "../google_settings.js";
/** @import { Identity } from "./identity.js" */
/** @import { StoreAccess } from "../../storage/store_contract.js" */

// accessOf: what a storage system needs of the sign-in that opens its files
/** @param {(store: string) => StoreAccess} accessOf @returns {readonly Identity[]} */
export function identities(accessOf) {
  const config = window.RAUNTRUTH_CONFIG ?? {};
  return [
    google({ access: accessOf(GOOGLES), store: GOOGLES, config: config.google }),
    dropbox({ store: "dropbox", access: accessOf("dropbox"), config: config.dropbox }),
    microsoft({ store: "onedrive", access: accessOf("onedrive"), config: config.microsoft }),
  ];
}
