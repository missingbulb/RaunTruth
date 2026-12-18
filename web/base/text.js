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
// how long since an image was last opened, "<1h", "3h", "6d", "2mo" or "1y"; "" when that is not known
/** @param {number | null | undefined} at */
export function ago(at) {
  if (at == null) return "";
  const h = (Date.now() - at) / 3600000, d = h / 24;
  return h < 1 ? "<1h" : h < 24 ? `${Math.floor(h)}h` : d < 30 ? `${Math.floor(d)}d` : d < 365 ? `${Math.floor(d / 30)}mo` : `${Math.floor(d / 365)}y`;
}
// how long ago, in words: "within the hour", "3 hours ago", "6 days ago"
/** @param {number} at */
export function agoWords(at) {
  const h = (Date.now() - at) / 3600000, d = h / 24;
  const n = (/** @type {number} */ k, /** @type {string} */ unit) => `${k} ${unit}${k === 1 ? "" : "s"} ago`;
  return h < 1 ? "within the hour" : h < 24 ? n(Math.floor(h), "hour") : d < 30 ? n(Math.floor(d), "day") : d < 365 ? n(Math.floor(d / 30), "month") : n(Math.floor(d / 365), "year");
}
// when an image was opened, short ("6d") or in words with a clock (Open Image's rows)
/** @type {(at: number | null | undefined, long?: boolean) => string} */
export const agoTag = (at, long = false) => (at == null ? "" : `<span class="age${long ? " long" : ""}" data-help="Opened ${esc(new Date(at).toLocaleString())}">${long ? agoWords(at) : ago(at)}</span>`);
