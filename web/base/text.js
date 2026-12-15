// Words and numbers as both pages write them.
"use strict";

// a byte count for a person
/** @type {(n: number) => string} */
export const sizeText = (n) => (!n ? "0 KB" : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : n < 2 ** 30 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 2 ** 30).toFixed(1)} GB`);
// a size as its number and unit apart, the number whole below a gigabyte ("165", "MB"; "1.2", "GB")
/** @type {(n: number) => [string, string]} */
export const sizeParts = (n) => (n < 1048576 ? [String(Math.max(1, Math.round(n / 1024))), "KB"] : n < 2 ** 30 ? [String(Math.round(n / 1048576)), "MB"] : [(n / 2 ** 30).toFixed(1), "GB"]);
// text made safe to put in HTML
/** @type {(t: unknown) => string} */
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
