// How a request to the Drive API is written, whoever sends it: the store of a study's files (drive.js) and the user's own
// settings file (web/shell/google_settings.js), which share the API and nothing else. It sends nothing and knows no file.
"use strict";
import { random } from "../base/random.js";

export const FILES = "https://www.googleapis.com/drive/v3/files";
// the field a listing asks for so that everyPage reads on
export const MORE = "nextPageToken";
export const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

/** @param {string} t */
export const encode = (t) => new TextEncoder().encode(t);
// A multipart upload (uploadType=multipart, documented as multipart/related): the file's details, then the file, in one
// request. details: the file's metadata; file: a string or a Blob; type: the file's content type. {headers, body}.
/**
 * @param {Record<string, unknown>} details
 * @param {string | Blob} file
 * @param {string} type
 * @returns {Promise<{ headers: Record<string, string>, body: ArrayBuffer }>}
 */
export async function multipart(details, file, type) {
  const cut = "rauntruth-" + random().toString(36).slice(2);
  const head = encode(`--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(details)}\r\n--${cut}\r\nContent-Type: ${type}\r\n\r\n`);
  const content = typeof file === "string" ? encode(file) : new Uint8Array(await file.arrayBuffer());
  const tail = encode(`\r\n--${cut}--\r\n`);
  const body = new Uint8Array(head.length + content.length + tail.length);
  body.set(head, 0); body.set(content, head.length); body.set(tail, head.length + content.length);
  return { headers: { "content-type": `multipart/related; boundary=${cut}` }, body: body.buffer };
}

// Every page of a Drive listing, which Drive answers in pages, an empty or partial one possibly before the end: url the
// request of the first page, its fields asking for nextPageToken; read(url) a page's JSON; the entries under key of
// them all, from the page that token gives (the first, with none)
/**
 * @param {(url: string) => Promise<{ [MORE]?: string } & Record<string, unknown>>} read
 * @param {string} url
 * @param {{ key?: string, token?: string }} [from]
 * @returns {Promise<unknown[]>}
 */
export async function everyPage(read, url, { key = "files", token = "" } = {}) {
  const out = [];
  for (let page = token; ; ) {
    const got = await read(url + (page && "&pageToken=" + encodeURIComponent(page)));
    out.push(.../** @type {unknown[]} */ (got[key] || []));
    if (!(page = got[MORE] || "")) return out;
  }
}

// the log keeps 80 characters of a value; the id is never the part cut
const TOLD_VALUE = 80;
// an item as the log names it: its name (its id), or the id alone where nothing has named it
/** @param {string} id @param {string} [name] */
export const toldItem = (id, name) => {
  if (!name) return id;
  const room = TOLD_VALUE - id.length - 3;
  return `${name.length > room ? name.slice(0, Math.max(room - 1, 1)) + "…" : name} (${id})`;
};
// what the log says of a request answered status, v the item it was for
/** @param {string} v @param {number} status */
export const toldAnswer = (v, status) => (status >= 200 && status < 300 ? v : `${v.slice(0, TOLD_VALUE - 20)}, Drive answered ${status}`);
