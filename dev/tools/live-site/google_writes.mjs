// Whether a request to Google would write: anything but a GET, save a call to Drive's batch endpoint whose every part is
// a GET, which the page sends to read several files in one request (req/checks/live-site)
const BATCH = /^https:\/\/www\.googleapis\.com\/batch\/drive\/v3(\?|$)/;

/** @param {string} method @param {string} url @param {string | null} [body] */
export function writesToGoogle(method, url, body = "") {
  if (method === "GET") return false;
  if (method !== "POST" || !BATCH.test(url)) return true;
  const calls = [...(body || "").matchAll(/^([A-Z]+) \/\S+ HTTP\/1\.1\r?$/gm)].map((m) => m[1]);
  return !calls.length || calls.some((m) => m !== "GET");
}
