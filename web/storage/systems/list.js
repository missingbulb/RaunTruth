// Every storage system the page knows, in the order it offers them; the one place a system is added (req/shell/drive/systems)
"use strict";
import { drive } from "./drive.js";
import { dropbox } from "./dropbox.js";
import { oneDrive } from "./onedrive.js";
/** @import { StoreSystem } from "../store_contract.js" */

/** @type {readonly StoreSystem[]} */
export const SYSTEMS = [drive, dropbox, oneDrive];
