// What the page asks of Google Drive, request by request, for the log (req/shell/report/drive-log): what each request did
// and to which item, by the item's id and the name Drive's own answers gave it. The names come from the answers the page
// reads anyway, and from what the page sends; nothing is asked of Drive for them.
import { work } from "../base/pending.js";

// the names kept of the items the page has met, by id, the oldest let go past this many
const NAMES = 5000;
// the most entries kept while no log listens yet, the page still starting
const EARLY = 200;
// the log keeps 80 characters of a value; the id is never the part cut
const VALUE = 80;
// how much of a request's body is read for what it names: a batch request's calls, an upload's details
const HEAD = 64 * 1024;
const BATCH_CALL = /^(GET|POST|PATCH|DELETE) (\/drive\/v3\/\S+) HTTP\/1\.1/gm;

// the log's code for each kind of request
export const DRIVE_CODES = { list: "drive.list", details: "drive.details", read: "drive.read", sharing: "drive.sharing", create: "drive.create",
  write: "drive.write", mark: "drive.mark", trash: "drive.trash", delete: "drive.delete", share: "drive.share", unshare: "drive.unshare" };
/** @typedef {keyof typeof DRIVE_CODES} DriveKind */
/** @typedef {(kind: DriveKind, v: string) => void} Tell */
/** @typedef {{ kind: DriveKind, id: string, name?: string, made?: boolean, plain?: string }} Touch */
// what one of Drive's answers, or a body the page sent, says of an item
/** @typedef {{ id?: unknown, name?: unknown, files?: unknown, trashed?: unknown }} Said */

export const driveTouches = (() => {
  /** @type {Map<string, string>} */
  const names = new Map();
  /** @type {Tell | null} */
  let tell = null;
  /** @type {[DriveKind, string][]} */
  let early = [];
  /** @type {Promise<void>} */
  let queue = Promise.resolve();

  /** @param {unknown} id @param {unknown} name */
  const learn = (id, name) => {
    if (typeof id !== "string" || !id || typeof name !== "string" || !name) return;
    names.delete(id); names.set(id, name);
    if (names.size > NAMES) names.delete(/** @type {string} */ (names.keys().next().value));
  };
  /** @param {Said | null} body */
  const learnFrom = (body) => {
    if (!body) return;
    learn(body.id, body.name);
    for (const f of Array.isArray(body.files) ? body.files : []) if (f && typeof f === "object") learn(f.id, f.name);
  };
  // an item as the log names it: “its name” (its id), or the id alone where no answer has named it
  /** @param {string} id @param {string} [name] */
  const item = (id, name = names.get(id)) => {
    if (!name) return id;
    const room = VALUE - id.length - 5;
    return `“${name.length > room ? name.slice(0, Math.max(room - 1, 1)) + "…" : name}” (${id})`;
  };
  /** @param {DriveKind} kind @param {string} v */
  const say = (kind, v) => {
    if (tell) tell(kind, v);
    else if (early.length < EARLY) early.push([kind, v]);
  };

  // what a request does, read off its address, method and body: {kind, id, name, made, plain}; made: the item is new, its
  // id in the answer; plain: the words for a place that has no id of its own; null for an address that is not Drive's files
  /** @param {URL} u @param {string} method @param {string} body @returns {Touch | null} */
  function kindOf(u, method, body) {
    const m = u.pathname.match(/\/drive\/v3\/files(?:\/([^/]+))?(\/permissions(?:\/[^/]+)?)?$/);
    if (!m) return null;
    const id = m[1] ? decodeURIComponent(m[1]) : "", upload = u.pathname.startsWith("/upload/");
    if (m[2]) return { kind: method === "GET" ? "sharing" : method === "DELETE" ? "unshare" : "share", id };
    if (upload) return id ? { kind: "write", id } : { kind: "create", id: "", name: said(detailsIn(body)?.name), made: true };
    if (!id) {
      if (method === "POST") return { kind: "create", id: "", name: said(parsed(body)?.name), made: true };
      if (u.searchParams.get("spaces") === "appDataFolder") return { kind: "list", id: "", plain: "the site's own hidden folder in your Drive" };
      return { kind: "list", id: (u.searchParams.get("q") || "").match(/'([^']+)' in parents/)?.[1] || "" };
    }
    if (method === "PATCH") return { kind: parsed(body)?.trashed ? "trash" : "mark", id };
    if (method === "DELETE") return { kind: "delete", id };
    return { kind: u.searchParams.get("alt") === "media" ? "read" : "details", id };
  }
  /** @param {string} s @returns {Said | null} */
  const parsed = (s) => { try { const o = JSON.parse(s); return o && typeof o === "object" ? o : null; } catch { return null; } };
  const said = (/** @type {unknown} */ x) => (typeof x === "string" ? x : undefined);
  // a multipart upload's details, the first part's JSON
  /** @param {string} s */
  const detailsIn = (s) => parsed(s.split(/\r?\n\r?\n/)[1]?.split(/\r?\n--/)[0] ?? "");
  /** @param {BodyInit | null | undefined} b */
  const text = (b) => {
    if (typeof b === "string") return b;
    const bytes = b instanceof ArrayBuffer ? new Uint8Array(b) : ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : null;
    return bytes ? new TextDecoder().decode(bytes.subarray(0, HEAD)) : "";
  };

  /** @param {Touch} k @param {number} status @param {Said | null} answer @param {string} [hint] */
  function told(k, status, answer, hint) {
    const made = said(answer?.id);
    if (k.made && made) { learn(made, k.name); k = { ...k, id: made }; }
    const v = k.plain ? k.plain : k.id ? item(k.id, k.name ?? names.get(k.id) ?? hint) : k.name ? `“${k.name}”` : "an item";
    say(k.kind, status >= 200 && status < 300 ? v : `${v.slice(0, VALUE - 20)}, Drive answered ${status}`);
  }
  // a batch request's parts: [{status, body}] by Content-ID, in the order of its calls
  /** @param {string} answer @param {number} count */
  function parts(answer, count) {
    const by = new Map(answer.split(/^--[^\r\n]*/m).filter((p) => /HTTP\/1\.1 \d+/.test(p)).map((p, k) => [
      p.match(/Content-ID:\s*<?response-item(\d+)>?/i)?.[1] ?? String(k),
      { status: +(/** @type {RegExpMatchArray} */ (p.match(/HTTP\/1\.1 (\d+)/)))[1], body: parsed(p.slice(p.search(/HTTP\/1\.1 \d+/)).split(/\r?\n\r?\n/).slice(1).join("\n\n")) }]));
    return Array.from({ length: count }, (_, k) => by.get(String(k)) ?? { status: 0, body: null });
  }

  return {
    // fn told each entry, (kind, v), those met before it first
    /** @param {Tell} fn */
    listen(fn) { tell = fn; for (const [c, v] of early) fn(c, v); early = []; },
    // a request to Drive answered r: told once its answer is read, in the order the answers came; hint: the item's name,
    // where the caller knows it and no answer may say it
    /** @param {string | URL} url @param {RequestInit} init @param {Response} r @param {string} [hint] */
    answered(url, init, r, hint) {
      // a token Google refused touched nothing, and the request goes again
      if (r.status === 401) return;
      let u;
      try { u = new URL(String(url)); } catch { return; }
      const method = (init.method || "GET").toUpperCase(), body = text(/** @type {BodyInit} */ (init.body));
      const type = r.headers.get("content-type") || "";
      const reading = /json|multipart\/mixed/.test(type) ? r.clone().text().catch(() => "") : Promise.resolve("");
      queue = queue.then(async () => {
        const answer = await reading;
        if (u.pathname.startsWith("/batch/")) {
          const calls = [...body.matchAll(BATCH_CALL)].map(([, m, p]) => ({ method: m, url: new URL(p, u.origin) }));
          const got = parts(answer, calls.length);
          got.forEach((g) => learnFrom(g.body));
          calls.forEach((c, k) => { const touch = kindOf(c.url, c.method, ""); if (touch) told(touch, r.ok ? got[k].status : r.status, got[k].body); });
          return;
        }
        const touch = kindOf(u, method, body);
        if (!touch) return;
        const json = parsed(answer);
        learnFrom(json);
        told(touch, r.status, json, hint);
      });
      work.during(queue, "the Drive log", { quiet: true });
    },
    // settled once every answer met so far is told
    settled: () => queue,
  };
})();
