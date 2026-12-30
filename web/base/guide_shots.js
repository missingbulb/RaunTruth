// The screenshots of outside windows the guides to them show (req/shell/account/consent-guide), by name.
"use strict";
/** @param {string} name */
export const shot = (name) => new URL(`../guide-shots/${name}.webp`, import.meta.url).href;
export const IFUNPLAY = "another app's screen, from ifunplay's help centre";
