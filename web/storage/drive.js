// Everything the page knows of Google Drive, behind one storage-neutral interface, `remote`: the rest of the page
// opens, lists and writes "the remote store" and never learns it is Drive. Google answers a page on another site only
// through the Drive API (its plain download link refuses any request a browser marks cross-site), and every read
// carries one credential (req/shell/drive/credentials): signed in, the user's own token alone, reaching whatever their
// account can see; signed out, the site's API key (RAUNTRUTH_CONFIG.google.apiKey, written into config.js at deploy),
// reaching what is shared as "Anyone with the link". Writes (req/shell/data/drive-access) go only to a study's own
// folders, with Google's per-file permission: the page only creates files, each marked as its own, and changes or
// trashes only the files so marked; the one other write is an item's link sharing, on the owner's press of Fix in Study
// Setup's sharing check (req/setup/sharing-check). Reading keeps nothing: a file goes to the study
// like one loaded from the computer.
"use strict";
import { accepts, isTiff, previewedHere } from "../formats/accepts.js";
import { isVsi, pairBytes } from "../formats/vsi.js";
import { work } from "../base/pending.js";
import { random } from "../base/random.js";
import { html } from "../base/dom.js";
import { Answer, Pending, ok } from "./outcomes.js";
import { throttle } from "./drive_throttle.js";
import { fetchOnline, OFFLINE } from "./fetch_online.js";
import { driveAccess } from "./drive_access.js";
import { encode, everyPage, multipart, toldAnswer, toldItem, FILES, UPLOAD } from "./drive_api.js";
/** @import { IndexImage } from "./study_root.js" */
/** @import { Ok, Missing, Denied, Unknown, Refusal } from "./outcomes.js" */
/** @import { StoreKind } from "../base/log_codes.js" */

/**
 * The sign-in the store reads as (account.js)
 * @typedef {{ signedIn(): boolean, forRead(): Promise<string | null>, refused(): void }} StoreSignIn
 */
/**
 * The sign-in a writer writes as (account.js); refused(): told Google refused its token
 * @typedef {{ forRead(): Promise<string | null>, signedIn(): boolean, writes(): boolean, token(): string | null, refused?(): void, permit?(ids: string[]): Promise<string[]> }} StoreAccount
 */
/**
 * What a read of the store can meet (req/shell/drive/outcomes)
 * @template T
 * @typedef {Ok<T> | Missing | Denied | Unknown} ReadOutcome
 */
/**
 * What a question the store answers for anyone can meet: its answer, or none now
 * @template T
 * @typedef {Ok<T> | Unknown} AskOutcome
 */
/**
 * How far a file had come when the store answered of it: version, a number that grows with every change of the file, and head, the id of
 * the revision holding its contents; each null where the store gave none
 * @typedef {{ version?: number | null, head?: string | null }} Seen
 */
/**
 * What a write to the store can meet: a write over what the page read checks for a change itself (study_root.js)
 * @template T
 * @typedef {Ok<T> | Missing | Denied | Unknown} WriteOutcome
 */
/**
 * @typedef {((error?: unknown) => void) & { says?: (what: string) => void }} CallEnd
 * @typedef {(sending: boolean, what?: string) => CallEnd} StoreWatch
 * @typedef {Error & { status?: number, noAccess?: boolean, throttled?: boolean, offline?: boolean, binned?: boolean, unpermitted?: boolean }} StoreError
 * @typedef {{ name: string, bytes: ArrayBuffer, folder?: undefined }} StoreFile
 * @typedef {{ folder: true, id: string, name: string }} StoreFolderLink
 * @typedef {(name: string) => void} OnStart
 * @typedef {(buffer: ArrayBuffer, got: number, total: number | null) => void} OnChunk
 * @typedef {{ id: string, name: string, folder: boolean, size: number | null, created: Date | null, preview: string | null, sha: string | null }} ListedFile
 * @typedef {{ id: string, name: string, folder: boolean, size: number | null, sha: string | null, modified: string | null, properties: Record<string, string>, preview: string | null } & Seen} StoreItem
 * @typedef {{ id: string, name: string, folder: boolean, modified: string | null, sha: string | null, by: string | null } & Seen} NamedEntry
 * @typedef {{ name?: string, capabilities?: { canAddChildren?: boolean }, files?: DriveFile[], nextPageToken?: string }} DriveAnswer
 * @typedef {{ status: number, body: DriveAnswer | null }} BatchAnswer
 * @typedef {{ id: string, sha: string | null, name?: string, parents?: string[] } & Seen} Written
 * @typedef {"write" | "view" | "unpermitted" | null} Access
 * @typedef {{ kind: string, id: string, name?: string, folder?: string | null }} StoreSource
 * @typedef {{ opens: boolean, root: string | null, thumbs: string | null }} StoreStudy
 */
/**
 * The parts of a study's study.json that name the store
 * @typedef {{ root?: string, files?: { from?: string[] }, driveThumbs?: string }} StoreManifest
 */
/**
 * Who an item is shared with: anyone with its link, edits whether the link may change it and grant what takes the link off
 * (null for no link), and those named on it, role what the store calls what they may do
 * @typedef {{ link: { edits: boolean, grant: string } | null, people: { email: string | null, name: string | null, edits: boolean, role: string }[] }} Sharing
 */
/**
 * A folder and the names looked for in it
 * @typedef {{ folder: string, names: readonly string[] }} NamedAsk
 */
/**
 * What a look in several folders answers: each folder's entries of those names, or why it was not listed, and whether each
 * item asked about can be read (null where the store does not say)
 * @typedef {{ named: (NamedEntry[] | Exclude<Refusal, { kind: "changed" }>)[], readable: (boolean | null)[] }} NamedIn
 */
/** @typedef {{ name: string, folder?: string, ets?: string, parent?: string }} Pair */
/**
 * A file as Drive's API answers it, of the fields asked
 * @typedef {{ id: string, name: string, mimeType?: string, size?: string, createdTime?: string, modifiedTime?: string, thumbnailLink?: string, sha256Checksum?: string, properties?: Record<string, string>, lastModifyingUser?: { displayName?: string }, version?: string, headRevisionId?: string }} DriveFile
 */

const GOOGLE = (window.RAUNTRUTH_CONFIG && window.RAUNTRUTH_CONFIG.google) || {};
// what a study's image from Drive is, as its source records it on this device and in the documents it writes
const KIND = "drive";
const FOLDER = "application/vnd.google-apps.folder";
// the private property every file the page creates carries, which only this site's own reads see
const MINE = { rauntruth: "made" };
// Drive's roles that may change an item, and what its Share dialog calls each role
const EDITS = ["owner", "organizer", "fileOrganizer", "writer"];
/** @type {Record<string, string>} */
const ROLES = { owner: "Owner", organizer: "Manager", fileOrganizer: "Content manager", writer: "Editor", commenter: "Commenter", reader: "Viewer" };
/** @param {string} name */
const shareDialog = (name) => new URL(`./drive-sharing/${name}.svg`, import.meta.url).href;
const THROTTLING = "Google is throttling this site's downloads";
// a 403 whose reason is one of Google's limits, the site's or the account's: not now, where any other 403 is a no
// (req/shell/drive/outcomes)
const LIMITED = /"reason"\s*:\s*"\w*(rateLimit|dailyLimit|downloadQuota)Exceeded"/i;
// a read or a write for a signed-in user, offline, where Google cannot renew their sign-in
// a save over a file someone else's page made, its picker closed without picking it
const NOT_PICKED = "Not saved: the file was not picked in Google's window, so Google lets this site save over it only for whoever made it";
const SIGNED_OUT = "Signed out of Google";

// The outcome a failure of the store's client is (req/shell/drive/outcomes), what it threw kept for the layer's own modules
/** @param {unknown} e @returns {Exclude<Refusal, { kind: "changed" }>} */
export function classify(e) {
  const x = /** @type {StoreError | null | undefined} */ (e), message = x?.message ?? String(e);
  if (x?.name === "AbortError") return { kind: "unknown", why: "stopped", message, error: e };
  if (x?.throttled || x?.status === 429) return { kind: "unknown", why: "throttled", message, error: e };
  if (e instanceof TypeError || x?.offline || message === OFFLINE) return { kind: "unknown", why: "offline", message, error: e };
  if (message === NOT_PICKED) return { kind: "denied", why: "not-picked", message, error: e };
  if (message === SIGNED_OUT || x?.status === 401) return { kind: "denied", why: "signed-out", message, error: e };
  if (x?.status === 404) return { kind: "missing", ...(x.binned ? { binned: true } : {}), message, error: e };
  if (x?.unpermitted) return { kind: "denied", why: "unpermitted", message, error: e };
  if (x?.status === 403) return { kind: "denied", why: "view", message, error: e };
  return { kind: "unknown", why: "failed", message, error: e };
}
// run's value as a read's answer, counted as the page's work while it is under way
/** @template T @param {string} what @param {() => Promise<T>} run @returns {Pending<ReadOutcome<T>>} */
const answered = (what, run) => new Pending(work.during(Promise.resolve().then(run).then((v) => new Answer(/** @type {ReadOutcome<T>} */ (ok(v))),
  (e) => new Answer(/** @type {ReadOutcome<T>} */ (classify(e)))), what));
// fn with every call answered so
/** @template {unknown[]} A @template T @param {string} what @param {(...a: A) => Promise<T>} fn @returns {(...a: A) => Pending<ReadOutcome<T>>} */
const answering = (what, fn) => (...a) => answered(what, () => fn(...a));
// a file Drive's bin holds is not there for the page (req/shell/drive/outcomes)
/** @param {string} what */
const binned = (what) => Object.assign(new Error(`The ${what} is in Drive's bin`), { status: 404, noAccess: true, binned: true });
// a save's answer, Drive saying there whether what it wrote is in its bin, which a save into the bin meets as missing (S9);
// what: what would be binned, the file or the folder it went into
/** @template {{ trashed?: boolean }} W @param {W} w @param {string} what @returns {W} */
const unbinned = (w, what) => { if (w.trashed) throw binned(what); return w; };
// how far a file had come, of Drive's answer
/** @param {{ version?: string, headRevisionId?: string }} f @returns {{ version: number | null, head: string | null }} */
const seen = (f) => ({ version: f.version == null ? null : Number(f.version), head: f.headRevisionId ?? null });
/** @typedef {{ id: string, sha256Checksum?: string, trashed?: boolean, name?: string, parents?: string[], version?: string, headRevisionId?: string }} WroteAnswer */
// what a save of a file wrote, from Drive's answer to it
/** @param {WroteAnswer} w @param {string} what @returns {Written} */
const wrote = (w, what) => {
  const { id, name, parents, sha256Checksum: sha = null } = unbinned(w, what);
  return { id, sha, ...(name === undefined ? {} : { name }), ...(parents ? { parents } : {}), ...seen(w) };
};
// Drive's batch endpoint, and the calls it takes in one request
const BATCH = "https://www.googleapis.com/batch/drive/v3", BATCH_CALLS = 100;

// The bodies of Drive's uploads, written out as bytes, not a FormData or a Blob: Playwright's WebKit hands a page test
// a FormData or Blob body with its parts empty, where bytes arrive whole.
// A media upload (uploadType=media): the file's content alone, a Blob. {headers, body}.
/** @param {Blob} blob */
const media = async (blob) => ({ headers: { "content-type": blob.type || "application/octet-stream" }, body: await blob.arrayBuffer() });

// the names kept of the items the page has met, by id, the oldest let go past this many
const TOLD_NAMES = 5000;
// the most entries kept while no log listens yet, the page still starting
const TOLD_EARLY = 200;
// how much of a request's body is read for what it names: a batch request's calls, an upload's details
const TOLD_HEAD = 64 * 1024;
const BATCH_CALL = /^(GET|POST|PATCH|DELETE) (\/drive\/v3\/\S+) HTTP\/1\.1/gm;

/** @typedef {(kind: StoreKind, v: string | string[]) => void} Tell */
/** @typedef {{ kind: StoreKind, id: string, name?: string, made?: boolean }} Touch */
// what one of Drive's answers, or a body the page sent, says of an item
/** @typedef {{ id?: unknown, name?: unknown, files?: unknown, trashed?: unknown }} Said */

// What the page asks of Drive, request by request, for the log (req/shell/report/drive-log): what each request did and to
// which item, by the item's id and the name Drive's own answers gave it. The names come from the answers the page reads
// anyway, and from what the page sends; nothing is asked of Drive for them. Its kinds are the log's STORE_CODES'.
const touches = (() => {
  /** @type {Map<string, string>} */
  const names = new Map();
  /** @type {Tell | null} */
  let tell = null;
  /** @type {[StoreKind, string | string[]][]} */
  let early = [];
  /** @type {Promise<void>} */
  let queue = Promise.resolve();

  /** @param {unknown} id @param {unknown} name */
  const learn = (id, name) => {
    if (typeof id !== "string" || !id || typeof name !== "string" || !name) return;
    names.delete(id); names.set(id, name);
    if (names.size > TOLD_NAMES) names.delete(/** @type {string} */ (names.keys().next().value));
  };
  /** @param {Said | null} body */
  const learnFrom = (body) => {
    if (!body) return;
    learn(body.id, body.name);
    for (const f of Array.isArray(body.files) ? body.files : []) if (f && typeof f === "object") learn(f.id, f.name);
  };
  /** @param {string} id @param {string} [name] */
  const item = (id, name = names.get(id)) => toldItem(id, name);
  /** @param {StoreKind} kind @param {string | string[]} v */
  const say = (kind, v) => {
    if (tell) tell(kind, v);
    else if (early.length < TOLD_EARLY) early.push([kind, v]);
  };

  // the small pictures Drive draws, by the link a listing gave, each its file's id: the browser fetches one itself, so
  // each fetch is read off the browser's own record of what it loaded; one shown from its memory is fetched by none
  /** @type {Map<string, string>} */
  const pictures = new Map();
  let watching = false;
  const watchPictures = () => {
    if (watching || typeof PerformanceObserver === "undefined") return;
    watching = true;
    try {
      new PerformanceObserver((list) => { for (const e of list.getEntries()) { const id = pictures.get(e.name); if (id) say("picture", item(id)); } }).observe({ type: "resource" });
    } catch { /* a browser that records no loads tells none */ }
  };

  // what a request does, read off its address, method and body: {kind, id, name, made}; made: the item is new, its
  // id in the answer; null for an address that is not Drive's files
  /** @param {URL} u @param {string} method @param {string} body @returns {Touch | null} */
  function kindOf(u, method, body) {
    const m = u.pathname.match(/\/drive\/v3\/files(?:\/([^/]+))?(\/permissions(?:\/[^/]+)?)?$/);
    if (!m) return null;
    const id = m[1] ? decodeURIComponent(m[1]) : "", upload = u.pathname.startsWith("/upload/");
    if (m[2]) return { kind: method === "GET" ? "sharing" : method === "DELETE" ? "unshare" : "share", id };
    if (upload) return id ? { kind: "write", id } : { kind: "create", id: "", name: said(detailsIn(body)?.name), made: true };
    if (!id) {
      if (method === "POST") return { kind: "create", id: "", name: said(parsed(body)?.name), made: true };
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
    return bytes ? new TextDecoder().decode(bytes.subarray(0, TOLD_HEAD)) : "";
  };

  /** @param {Touch} k @param {number} status @param {Said | null} answer */
  function entryOf(k, status, answer) {
    const made = said(answer?.id);
    if (k.made && made) { learn(made, k.name); k = { ...k, id: made }; }
    const v = k.id ? item(k.id, k.name ?? names.get(k.id)) : k.name || "an item";
    return toldAnswer(v, status);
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
    // a request to Drive answered r: told once its answer is read, in the order the answers came
    /** @param {string | URL} url @param {RequestInit} init @param {Response} r */
    answered(url, init, r) {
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
          // one request, one entry: each item it asked about, by what was asked
          const asked = calls.flatMap((c, k) => {
            const touch = kindOf(c.url, c.method, "");
            return touch ? [`${touch.kind} ${entryOf(touch, r.ok ? got[k].status : r.status, got[k].body)}`] : [];
          });
          if (asked.length) say("batch", asked);
          return;
        }
        const touch = kindOf(u, method, body);
        if (!touch) return;
        const json = parsed(answer);
        learnFrom(json);
        say(touch.kind, entryOf(touch, r.status, json));
      });
      work.during(queue, "the Drive log", { quiet: true });
    },
    // the link of the small picture Drive draws of the file id, as the page will show it, its fetches told
    /** @param {string} id @param {string} link */
    pictured(id, link) {
      pictures.delete(link); pictures.set(link, id);
      if (pictures.size > TOLD_NAMES) pictures.delete(/** @type {string} */ (pictures.keys().next().value));
      watchPictures();
      return link;
    },
    // settled once every answer met so far is told
    settled: () => queue,
  };
})();

export const remote = (() => {
  const key = GOOGLE.apiKey || "";
  const API = FILES;
  // the bytes Drive's answers have brought, for the status bar's network: Google does not let a page read their size
  let received = 0;
  // the sign-in (account.js), once the page hands it over: {signedIn(), forRead(), refused()}
  /** @type {StoreSignIn | null} */
  let signIn = null;
  // told as each request to Drive begins, with whether it writes and what it reads; what it returns is called as the request ends,
  // with its error, and its says(what), where given, renames what it reads while in flight
  /** @type {StoreWatch} */
  let watch = () => () => {};
  // run(end) told as one call reading `what`, from its first request to Drive until its last byte is in: a request alone is over
  // once its answer begins, long before a large file's bytes are; a stop is no failure
  // missing: a call whose failure is an outcome the page expects, never told as one; one Drive refused was answered, and the
  // page says what the refusal means
  /**
   * @template T
   * @param {string} what
   * @param {(end: CallEnd) => Promise<T>} run
   * @param {{ missing?: boolean }} [options]
   * @returns {Promise<T>}
   */
  const loading = async (what, run, { missing = false } = {}) => {
    const end = watch(false, what);
    try { const v = await run(end); end(); return v; } catch (e) {
      const told = classify(e);
      end(missing || told.kind === "missing" || told.kind === "denied" || (told.kind === "unknown" && told.why === "stopped") ? undefined : e);
      throw e;
    }
  };
  // an answer refused for a limit takes the status of too many requests, which nothing past here takes for a no
  /** @param {Response} r */
  const limitTold = async (r) => {
    if (r.status !== 403) return r;
    const said = await r.text();
    return new Response(said, { status: LIMITED.test(said) ? 429 : 403, headers: r.headers });
  };
  /** @param {string | URL} url @param {RequestInit} [init] @param {boolean} [missing] */
  const sent = async (url, init = {}, missing = false) => {
    const end = watch(!!init.method && init.method !== "GET");
    try {
      const r = await fetchOnline(url, init);
      end();
      touches.answered(url, init, r);
      return await limitTold(r);
    } catch (e) { end(missing ? undefined : e); throw e; }
  };
  const signedIn = () => !!signIn?.signedIn();
  /** @param {string} url @param {RequestInit} [init] @param {boolean} [missing] */
  const get = async (url, init = {}, missing = false) => {
    const u = new URL(url), token = signedIn() ? await /** @type {StoreSignIn} */ (signIn).forRead() : null, mine = !!token;
    // with no token, signed in, the page is offline; one signed out meanwhile is read for as anyone
    if (mine) init = { ...init, headers: { ...init.headers, authorization: "Bearer " + token } };
    else if (signedIn()) throw new Error(OFFLINE);
    else u.searchParams.set("key", key);
    u.searchParams.set("supportsAllDrives", "true");
    if (u.searchParams.has("q")) u.searchParams.set("includeItemsFromAllDrives", "true");
    let r = await sent(u, init, missing);
    // a token Google refused waits for the user to sign back in, and the request goes once more (req/shell/drive/outcomes)
    if (mine && r.status === 401) {
      /** @type {StoreSignIn} */ (signIn).refused();
      const again = signedIn() ? await /** @type {StoreSignIn} */ (signIn).forRead() : null;
      if (again) r = await sent(u, { ...init, headers: { ...init.headers, authorization: "Bearer " + again } }, missing);
    }
    return r.body ? new Response(r.body.pipeThrough(new TransformStream({ transform(c, out) { received += c.byteLength; out.enqueue(c); } })), r) : r;
  };
  // every page of the listing at url, as everyPage reads it, each page read as the user or by the site's key; what: what
  // a refusal names
  /** @param {string} url @param {string} what @param {string} [token] @returns {Promise<DriveFile[]>} */
  const listed = async (url, what, token) => /** @type {DriveFile[]} */ (await everyPage(async (u) => { const r = await get(u); if (!r.ok) throw refused(r, what); return r.json(); }, url, { token }));

  // {kind: "file" | "folder", id} from any Drive link, a Docs editor's included; a bare id is looked up
  /**
   * @param {string} link
   * @returns {{ kind: "file" | "folder", id: string } | null}
   */
  function parse(link) {
    const s = link.trim();
    let m = s.match(/\/folders\/([\w-]{10,})/);
    if (m) return { kind: "folder", id: m[1] };
    m = s.match(/\/(?:file|document|spreadsheets|presentation)\/d\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/^([\w-]{20,})$/);
    return m ? { kind: "file", id: m[1] } : null;
  }

  const need = () => { if (!key && !signedIn()) throw new Error("this site has no Google API key yet (issue #234)"); };
  /** @param {Response} r @param {string} what @returns {StoreError} */
  const refused = (r, what) => Object.assign(new Error(signedIn()
    ? r.status === 404 ? `Your Google account cannot see this ${what}` : `Drive refused the ${what} (${r.status}) to your Google account`
    : r.status === 400 ? `Google refused this site's API key (${r.status})`
      : r.status === 429 ? `Drive refused the ${what} (${r.status})`
      : `Drive refused the ${what} (${r.status}): is it shared as "Anyone with the link"? Signed in, you can open any your account can see`),
    // the store's own answer, and whether it is the one given to an account that may not read it, which is no failure of the page's
    { status: r.status, noAccess: r.status === 403 || r.status === 404 });

  // Google answers a burst of downloads by refusing the site's for a while, without the header that lets a page
  // read the refusal: a download that fails while the file's details still answer is that, an Error with
  // throttled set, the store's wait begun (req/shell/drive/throttle)
  const throttled = () => { throttle(); return Object.assign(new Error(THROTTLING), { throttled: true }); };
  // revision: the one of its revisions to download, for none the file as it is
  /** @param {string} id @param {RequestInit} [init] @param {boolean} [missing] @param {string} [revision] */
  async function download(id, init = {}, missing = false, revision) {
    const at = `${API}/${encodeURIComponent(id)}`;
    let r;
    try { r = await get(`${at}${revision === undefined ? "" : `/revisions/${encodeURIComponent(revision)}`}?alt=media`, init, missing); } catch (e) {
      if (/** @type {Error} */ (e).name !== "AbortError" && (await get(`${at}?fields=id`, { signal: init.signal }).then((d) => d.ok, () => false))) throw throttled();
      throw e;
    }
    if (r.status === 429) throw throttled();
    if (!r.ok) throw refused(r, "file");
    return r;
  }

  // onStart(name) runs once the download begins and onChunk(buffer, got, total) as each piece arrives,
  // the bytes so far at the start of buffer; total is null when Drive does not say. The page is told of the download, by the
  // file's name and how far it has come, until its last byte is in (req/shell/status-bar/calls)
  /**
   * @param {string} id
   * @param {string} [name]
   * @param {OnStart | null} [onStart]
   * @param {OnChunk} [onChunk]
   * @returns {Promise<StoreFile | StoreFolderLink>}
   */
  async function file(id, name, onStart, onChunk) {
    need();
    if (pairs.has(id)) { const n = name || /** @type {Pair} */ (pairs.get(id)).name; return loading(n, () => pair(id, n, onStart)); }
    const at = `${API}/${encodeURIComponent(id)}`;
    /** @type {string[] | null} */
    let parents = null;
    if (!name) {
      const r = await get(`${at}?fields=name,mimeType,parents,trashed`);
      if (!r.ok) throw refused(r, "file");
      /** @type {{ name: string, mimeType: string, parents?: string[], trashed?: boolean }} */
      const f = await r.json();
      if (f.trashed) throw binned("file");
      if (f.mimeType === "application/vnd.google-apps.folder") return { folder: true, id, name: f.name };
      ({ name, parents = null } = f);
    }
    // a .vsi neither listed nor in the study index: its _<name>_ folder is found beside it
    if (isVsi(name)) {
      if (!parents) {
        const r = await get(`${at}?fields=parents`);
        if (!r.ok) throw refused(r, "file");
        parents = (await r.json()).parents || null;
      }
      if (parents?.length) { pairs.set(id, { name, parent: parents[0] }); return loading(name, () => pair(id, name, onStart)); }
    }
    return loading(name, async (end) => {
      const r = await download(id);
      if (onStart) onStart(name);
      const total = +/** @type {string} */ (r.headers.get("content-length")) || null;
      if (!r.body) return { name, bytes: await r.arrayBuffer() };
      let buf = new ArrayBuffer(total || 1 << 20), got = 0;
      for (const reader = r.body.getReader(); ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        if (got + value.length > buf.byteLength) {
          const more = new ArrayBuffer(Math.max(2 * buf.byteLength, got + value.length));
          new Uint8Array(more).set(new Uint8Array(buf, 0, got)); buf = more;
        }
        new Uint8Array(buf, got).set(value); got += value.length;
        if (total) end.says?.(`${name} · ${Math.min(100, Math.floor((100 * got) / total))}%`);
        onChunk?.(buf, got, total);
      }
      return { name, bytes: got === buf.byteLength ? buf : buf.slice(0, got) };
    });
  }

  // a document by an id the page only guesses still names it (req/shell/study/remembered-reads): a miss of any kind is an
  // outcome it expects, never told as a failure
  /** @param {string} id @param {string} name @returns {Promise<StoreFile>} */
  const guessed = (id, name) => loading(name, async () => {
    const r = await download(id, {}, true);
    return { name, bytes: await r.arrayBuffer() };
  }, { missing: true });

  // the first n bytes of a file, as an ArrayBuffer
  /** @param {string} id @param {number} n @param {AbortSignal} [signal] @returns {Promise<ArrayBuffer>} */
  async function head(id, n, signal) {
    need();
    return (await download(id, { headers: { Range: `bytes=0-${n - 1}` }, signal })).arrayBuffer();
  }

  // a file's SHA-256 as Drive gives it, null when it gives none
  /** @param {string} id @returns {Promise<string | null>} */
  async function checksum(id) {
    need();
    const r = await get(`${API}/${encodeURIComponent(id)}?fields=sha256Checksum,trashed`);
    if (!r.ok) throw refused(r, "file");
    const f = await r.json();
    if (f.trashed) throw binned("file");
    return f.sha256Checksum || null;
  }

  // [{id, name, folder, size, created, preview, sha}] in a folder: its subfolders and the files whose extension accept
  // names, a study's files.accept (".tif,.tiff,.png"); size in bytes (null for a folder), created a Date, preview the link of Drive's own small
  // picture of the file or null, served for every image but a TIFF (Drive draws a multi-channel TIFF grey, and a TIFF
  // may be a stack, which the page pictures in 3D), sha its SHA-256 or null when Drive gives none
  /** @param {{ id: string, name: string, thumbnailLink?: string }} f */
  const driveThumb = (f) => (f.thumbnailLink && !previewedHere(f.name) ? touches.pictured(f.id, f.thumbnailLink) : null);
  /** @param {string} id @param {string} accept @returns {Promise<ListedFile[]>} */
  async function list(id, accept) {
    need();
    const opens = accepts(accept);
    const q = encodeURIComponent(`'${id}' in parents and trashed = false`);
    const files = await listed(`${API}?q=${q}&fields=nextPageToken,files(id,name,mimeType,size,createdTime,thumbnailLink,sha256Checksum)&pageSize=1000&orderBy=folder,name`, "folder");
    /** @type {ListedFile[]} */
    const all = files
      .map((/** @type {DriveFile} */ f) => ({ id: f.id, name: f.name, folder: f.mimeType === "application/vnd.google-apps.folder",
        size: f.size == null ? null : +f.size, created: f.createdTime ? new Date(f.createdTime) : null,
        preview: driveThumb(f), sha: f.sha256Checksum || null }))
      .filter((/** @type {ListedFile} */ f) => f.folder || opens(f.name));
    // a cellSens image is one row: its .vsi, its _<name>_ folder not listed (req/shell/image/cellsens); its size is
    // the pixels', unknown until its folder is read
    const held = new Set();
    for (const f of all) {
      const folder = !f.folder && isVsi(f.name) && all.find((g) => g.folder && g.name === `_${f.name.replace(/\.vsi$/i, "")}_`);
      if (!folder) continue;
      pairs.set(f.id, { name: f.name, folder: folder.id });
      held.add(folder.id); f.size = null;
    }
    return all.filter((f) => !held.has(f.id));
  }

  // the cellSens images known so far, by their .vsi's id (req/shell/image/cellsens): {name, folder} as a listing found
  // them, {name, ets} as the study index names them, {name, parent} for one found by its id alone
  /** @type {Map<string, Pair>} */
  const pairs = new Map();
  // the study index's cellSens images, [{id, name, folder, ets}], each opened by its .vsi and the .ets the index names,
  // else through the _<name>_ folder in the folder the index names, which Drive does not tell the site's key alone
  /** @param {readonly Pick<IndexImage, "id" | "name" | "folder" | "ets">[] | null} [images] */
  function indexed(images) {
    for (const im of images || []) {
      if (!isVsi(im?.name || "") || pairs.has(im.id) || !(im.ets || im.folder)) continue;
      pairs.set(im.id, im.ets ? { name: im.name, ets: im.ets } : { name: im.name, parent: im.folder });
    }
  }
  // a folder's one entry named name, whatever its kind
  /** @param {string} folder @param {string} name @returns {Promise<string>} */
  async function child(folder, name) {
    const q = encodeURIComponent(`'${folder}' in parents and trashed = false`);
    const f = (await listed(`${API}?q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000`, "folder")).find((/** @type {DriveFile} */ x) => x.name === name);
    if (!f) throw new Error(`${name} is missing from this cellSens image's folder.`);
    return f.id;
  }
  // a cellSens image as one file: its .vsi, then its .ets, zipped together; the .ets found through its folder's stack1
  // where the study index does not name it, and the folder through the .vsi's own where no listing found it
  /** @param {string} id @param {string} name @param {OnStart | null} [onStart] @returns {Promise<StoreFile>} */
  async function pair(id, name, onStart) {
    const at = /** @type {Pair} */ (pairs.get(id)), vsi = await download(id);
    if (onStart) onStart(name);
    const folder = at.ets ? null : at.folder || (await child(/** @type {string} */ (at.parent), `_${at.name.replace(/\.vsi$/i, "")}_`));
    const ets = await download(at.ets || (await child(await child(/** @type {string} */ (folder), "stack1"), "frame_t_0.ets")));
    return { name, bytes: (await pairBytes(name, new Uint8Array(await vsi.arrayBuffer()), new Uint8Array(await ets.arrayBuffer()))).buffer };
  }

  // the query of the request that lists a folder's entries of those names, alone or in a batch request: the search narrowed to the names
  /** @param {string} folder @param {readonly string[]} names */
  const namedQuery = (folder, names) => {
    const said = names.map((n) => `name = '${n.replace(/[\\']/g, "\\$&")}'`).join(" or ");
    return `q=${encodeURIComponent(`'${folder}' in parents and (${said}) and trashed = false`)}&fields=nextPageToken,files(id,name,mimeType,modifiedTime,sha256Checksum,lastModifyingUser(displayName),version,headRevisionId)&pageSize=100`;
  };
  // the entries a listing's files hold, of those names, as named gives them
  /** @param {DriveFile[]} files @param {readonly string[]} names @returns {NamedEntry[]} */
  const namedEntries = (files, names) => files.filter((f) => names.includes(f.name))
    .map((f) => ({ id: f.id, name: f.name, folder: f.mimeType === FOLDER, modified: f.modifiedTime || null, sha: f.sha256Checksum || null, by: f.lastModifyingUser?.displayName || null, ...seen(f) }));
  // [{id, name, folder, modified, sha, by}] the folder's entries of those names, whatever their kind: one request, the search narrowed to the
  // names; sha the file's SHA-256 where the store gives one, else null; by the name of who last changed it, where the store says
  /** @param {string} folder @param {readonly string[]} names @returns {Promise<NamedEntry[]>} */
  async function named(folder, names) {
    need();
    return namedEntries(await listed(`${API}?${namedQuery(folder, names)}`, "folder"), names);
  }

  // [{id, name, folder, size, sha, modified, properties, preview}] every file and folder in a folder, whatever its kind,
  // every page of them; modified Drive's time of its last change, properties its public ones; preview, with pictures,
  // as list gives it, else null
  /** @param {string} id @param {{ pictures?: boolean }} [options] @returns {Promise<StoreItem[]>} */
  async function all(id, { pictures = false } = {}) {
    need();
    const q = encodeURIComponent(`'${id}' in parents and trashed = false`);
    const files = await listed(`${API}?q=${q}&fields=nextPageToken,files(id,name,mimeType,size,sha256Checksum,modifiedTime,properties,version,headRevisionId${pictures ? ",thumbnailLink" : ""})&pageSize=1000&orderBy=folder,name`, "folder");
    return files.map((/** @type {DriveFile} */ f) => ({ id: f.id, name: f.name, folder: f.mimeType === "application/vnd.google-apps.folder",
      size: f.size == null ? null : +f.size, sha: f.sha256Checksum || null, modified: f.modifiedTime || null, properties: f.properties || {}, preview: driveThumb(f), ...seen(f) }));
  }

  // the ids of the revisions Drive keeps of a file, oldest first, the one it holds now last; a file of many may lack its oldest
  /** @param {string} id @returns {Promise<string[]>} */
  async function revisions(id) {
    if (!signedIn()) throw new Error(SIGNED_OUT);
    const all = /** @type {{ id: string }[]} */ (await everyPage(async (u) => { const r = await get(u); if (!r.ok) throw refused(r, "file"); return r.json(); },
      `${API}/${encodeURIComponent(id)}/revisions?fields=${encodeURIComponent("nextPageToken,revisions(id)")}&pageSize=1000`, { key: "revisions" }));
    return all.map((r) => r.id);
  }
  // what a file held at one of its revisions
  /** @param {string} id @param {string} revision @returns {Promise<ArrayBuffer>} */
  async function revision(id, revision) {
    if (!signedIn()) throw new Error(SIGNED_OUT);
    return (await download(id, {}, false, revision)).arrayBuffer();
  }

  // whether the signed-in user may add files to each folder of ids, as Drive answers their token, all asked in one batch
  // request: true, false, or null when nobody is signed in or Drive does not say, in order (req/shell/data/roles)
  /** @param {readonly string[]} ids @returns {Promise<(boolean | null)[]>} */
  async function canWrite(ids) {
    if (!signedIn()) return ids.map(() => null);
    const answers = await batched(ids.map((id) => `files/${encodeURIComponent(id)}?fields=capabilities(canAddChildren)`));
    return answers.map((a) => (a?.status === 404 || a?.status === 403 ? false : a?.status === 200 && a.body ? !!a.body.capabilities?.canAddChildren : null));
  }

  // whether the site's key alone reads a file or a folder, as one shared "Anyone with the link" is read: true, false,
  // or null when the site has no key to ask with (req/shell/data/folders)
  /** @param {string} id @returns {Promise<boolean | null>} */
  async function publicly(id) {
    if (!key) return null;
    const r = await sent(`${API}/${encodeURIComponent(id)}?fields=id&supportsAllDrives=true&key=${encodeURIComponent(key)}`);
    if (r.status === 404 || r.status === 403) return false;
    return r.ok ? true : null;
  }

  // Several reads in one request, to Drive's batch endpoint: calls are paths under /drive/v3/, such as "files/<id>?fields=id",
  // each answered as it would be alone; {status, body} of each, in order, body what its JSON holds or null (null for a call
  // the answer lacks). A batch holds 100 calls at most, so a longer list goes in more than one request.
  /** @param {readonly string[]} calls @returns {Promise<(BatchAnswer | null)[]>} */
  async function batched(calls) {
    need();
    /** @type {(BatchAnswer | null)[]} */
    const out = [];
    for (let at = 0; at < calls.length; at += BATCH_CALLS) {
      const cut = "rauntruth-" + random().toString(36).slice(2), part = calls.slice(at, at + BATCH_CALLS);
      const body = part.map((c, k) => `--${cut}\r\nContent-Type: application/http\r\nContent-ID: <item${k}>\r\n\r\nGET /drive/v3/${c}${c.includes("?") ? "&" : "?"}supportsAllDrives=true HTTP/1.1\r\n\r\n`).join("") + `--${cut}--`;
      const r = await get(BATCH, { method: "POST", headers: { "content-type": `multipart/mixed; boundary=${cut}` }, body: encode(body) });
      if (!r.ok) throw refused(r, "batch request");
      const answered = (await r.text()).split(/^--[^\r\n]*/m).filter((p) => /HTTP\/1\.1 \d+/.test(p));
      /** @param {string} p @returns {DriveAnswer | null} */
      const held = (p) => { try { return JSON.parse(p.slice(p.search(/HTTP\/1\.1 \d+/)).split(/\r?\n\r?\n/).slice(1).join("\n\n")); } catch { return null; } };
      /** @param {string} p */
      const statusOf = (p) => { const s = +(/** @type {RegExpMatchArray} */ (p.match(/HTTP\/1\.1 (\d+)/)))[1]; return s === 403 && LIMITED.test(p) ? 429 : s; };
      const answer = new Map(answered.map((p, k) => [p.match(/Content-ID:\s*<?response-item(\d+)>?/i)?.[1] ?? String(k), { status: statusOf(p), body: held(p) }]));
      for (let k = 0; k < part.length; k++) out.push(answer.get(String(k)) ?? null);
    }
    // a listing a batch answered a page of, its next pages asked alone, each as a request of its own: a batch's answer
    // is final, and a part cannot ask on
    await Promise.all(out.map(async (a, k) => {
      if (a?.status !== 200 || !a.body?.nextPageToken) return;
      const { nextPageToken, ...body } = a.body;
      a.body = { ...body, files: [...(body.files || []), ...(await listed(`${API.replace(/files$/, "")}${calls[k]}`, "folder", nextPageToken))] };
    }));
    return out;
  }
  const readCall = (/** @type {string} */ id) => `files/${encodeURIComponent(id)}?fields=id`;
  /** @param {BatchAnswer | null} a */
  const mayRead = (a) => (a?.status === 200 ? true : a?.status === 403 || a?.status === 404 ? false : null);
  // whether each of ids can be read, all asked in one batch request, in order
  /** @param {readonly string[]} ids @returns {Promise<(boolean | null)[]>} */
  const readable = async (ids) => (await batched(ids.map(readCall))).map(mayRead);
  // a look by name in several folders, and whether each of ids can be read, all asked in one batch request
  /** @param {readonly NamedAsk[]} asks @param {readonly string[]} [ids] @returns {Promise<NamedIn>} */
  async function namedIn(asks, ids = []) {
    const answers = await batched([...ids.map(readCall), ...asks.map((a) => `files?${namedQuery(a.folder, a.names)}`)]);
    return { readable: answers.slice(0, ids.length).map(mayRead),
      named: answers.slice(ids.length).map((a, k) => (a?.status === 200 ? namedEntries(a.body?.files ?? [], asks[k].names)
        : classify(Object.assign(new Error(`the folder could not be listed (${a?.status ?? "no answer"})`), { status: a?.status })))) };
  }

  // who an item is shared with, as Drive lists it (req/setup/people): Sharing, an Error with
  // status set where Drive does not let the signed-in account read it
  /** @param {string} id @returns {Promise<Sharing>} */
  async function permissions(id) {
    need();
    const all = /** @type {{ id: string, type: string, role: string, emailAddress?: string, displayName?: string }[]} */ (await everyPage(async (u) => {
      const r = await get(u);
      if (!r.ok) throw Object.assign(refused(r, "sharing"), { status: r.status });
      return r.json();
    }, `${API}/${encodeURIComponent(id)}/permissions?fields=${encodeURIComponent("nextPageToken,permissions(id,type,role,emailAddress,displayName)")}&pageSize=100`, { key: "permissions" }));
    const edits = (/** @type {{ role: string }} */ p) => EDITS.includes(p.role), links = all.filter((p) => p.type === "anyone"), link = links.find(edits) ?? links[0];
    return { link: link ? { edits: edits(link), grant: link.id } : null,
      people: all.filter((p) => p.type !== "anyone").map((p) => ({ email: p.emailAddress || null, name: p.displayName || null, edits: edits(p), role: ROLES[p.role] ?? p.role })) };
  }

  // the names of files or folders, in order, all asked in one batch request; null where the store gives none
  /** @param {readonly string[]} ids @returns {Promise<(string | null)[]>} */
  async function names(ids) {
    if (!ids.length) return [];
    return (await batched(ids.map((id) => `files/${encodeURIComponent(id)}?fields=name`))).map((a) => (a?.status === 200 ? a.body?.name ?? null : null));
  }

  // the folder holding a file or a folder, its id, or null where Drive names none to whoever asks (it names none to the site's key)
  /** @param {string} id @returns {Promise<string | null>} */
  async function parent(id) {
    need();
    const r = await get(`${API}/${encodeURIComponent(id)}?fields=parents,trashed`);
    if (!r.ok) throw refused(r, "folder");
    const f = await r.json();
    if (f.trashed) throw binned("folder");
    return f.parents?.[0] ?? null;
  }

  // a file's or a folder's name
  /** @param {string} id @returns {Promise<string>} */
  async function name(id) {
    need();
    const r = await get(`${API}/${encodeURIComponent(id)}?fields=name,trashed`);
    if (!r.ok) throw refused(r, "folder");
    const f = await r.json();
    if (f.trashed) throw binned("folder");
    return f.name;
  }


  // The writer for a study's own folders, for a signed-in user: account the sign-in (account.js)
  /** @param {StoreAccount} account */
  function writer(account) {
    // a live token, renewed in the user's click where it has run out, or once they sign back in
    const token = async () => {
      const t = await account.forRead();
      if (t) return t;
      throw new Error(account.signedIn() ? OFFLINE : SIGNED_OUT);
    };
    // Google's answer, or an Error with Google's own words for a refusal
    /** @param {string} url @param {RequestInit} [init] */
    async function google(url, init = {}) {
      let r = await sent(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + await token() } });
      // a token Google refused waits for the user to sign back in, and the write goes once more (req/shell/drive/outcomes)
      if (r.status === 401 && account.refused) {
        account.refused();
        r = await sent(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + await token() } });
      }
      if (r.ok) return r;
      let why = "";
      try { why = (await r.json()).error?.message || ""; } catch { /* no words */ }
      throw Object.assign(new Error(`Google refused (${r.status})${why ? ": " + why : ""}`), { status: r.status,
        // the sign-in's box for adding files unticked
        unpermitted: r.status === 403 && !account.writes() });
    }
    // the files a save writes together, so one pick gives them all (req/shell/data/drive-access)
    /** @type {string[][]} */
    let groups = [];
    // a change Google refused because this person's page did not make the file: the picker opened on its group, through
    // the sign-in, and the change made again once it was picked
    /** @param {unknown} e */
    const ungranted = (e) => /** @type {StoreError} */ (e)?.status === 403 && !/** @type {StoreError} */ (e).unpermitted && /not granted the app/i.test(/** @type {StoreError} */ (e).message);
    /**
     * @template T
     * @param {string} id
     * @param {() => Promise<T>} change
     * @param {boolean} [asks]  false: a write nobody asked for opens no picker, and is refused as one not picked
     * @returns {Promise<T>}
     */
    async function picked(id, change, asks = true) {
      try { return await change(); } catch (e) {
        if (!ungranted(e) || !account.permit) throw e;
        const got = asks ? await account.permit(groups.find((g) => g.includes(id)) ?? [id]) : [];
        if (!got.includes(id)) throw Object.assign(new Error(NOT_PICKED), { status: 403 });
        return change();
      }
    }
    const out = {
      // ids: files a save writes together, of the study's own
      /** @param {(string | null)[]} ids */
      together(ids) { const all = /** @type {string[]} */ (ids.filter(Boolean)); groups = [...groups.filter((g) => !g.some((x) => all.includes(x))), all]; },
      // "write", "view" (Drive gives the user no more than a view), "unpermitted" (the sign-in holds no per-file
      // permission, its box unticked), or null when it cannot tell now (offline, or signed out)
      /** @param {string} id @returns {Promise<Access>} */
      async access(id) {
        if (!account.writes()) return "unpermitted";
        if (!(await account.forRead())) return null;
        try {
          const f = await (await google(`${API}/${encodeURIComponent(id)}?fields=id,capabilities(canAddChildren)&supportsAllDrives=true`)).json();
          return f.capabilities?.canAddChildren ? "write" : "view";
        } catch (e) {
          if (/** @type {StoreError} */ (e).status === 404 || /** @type {StoreError} */ (e).status === 403) return "view";
          throw e;
        }
      },
      // the access of each of ids, as access gives it, those whose write the visit already knows (known, by id) not asked again,
      // the rest asked in one batch request
      /** @param {readonly string[]} ids @param {ReadonlyMap<string, boolean>} [known] @returns {Promise<Access[]>} */
      async accessOf(ids, known = new Map()) {
        if (!account.writes()) return ids.map(() => "unpermitted");
        if (!account.token()) return ids.map(() => null);
        const asked = ids.filter((id) => !known.has(id)), got = new Map(known);
        if (asked.length) (await canWrite(asked)).forEach((may, k) => { if (may !== null) got.set(asked[k], may); });
        return ids.map((id) => (got.get(id) === true ? "write" : got.get(id) === false ? "view" : null));
      },
      // a new file in folder parent: its id
      /** @param {string} parent @param {string} name @param {Blob} blob @returns {Promise<Written>} */
      async create(parent, name, blob) {
        const upload = await multipart({ name, parents: [parent], appProperties: MINE }, blob, blob.type || "application/octet-stream");
        return wrote(await (await google(`${UPLOAD}?uploadType=multipart&fields=id,sha256Checksum,trashed,version,headRevisionId&supportsAllDrives=true`, { method: "POST", ...upload })).json(), "folder");
      },
      // a new folder in folder parent, the page's own: its id
      /** @param {string} parent @param {string} name @returns {Promise<string>} */
      async folder(parent, name) {
        return unbinned(await (await google(`${API}?fields=id,trashed&supportsAllDrives=true`, { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent], appProperties: MINE }) })).json(), "folder").id;
      },
      // whether the page made the file, and so may change it
      /** @param {string} id @returns {Promise<boolean>} */
      async ours(id) {
        try {
          const f = await (await google(`${API}/${encodeURIComponent(id)}?fields=appProperties&supportsAllDrives=true`)).json();
          return f.appProperties?.rauntruth === MINE.rauntruth;
        } catch (e) { if (/** @type {StoreError} */ (e).status === 404 || /** @type {StoreError} */ (e).status === 403) return false; throw e; }
      },
      // new bytes for a file the page made; keepForever: Drive keeps the version replaced for good, not for its 30 days; asks: false,
      // Google's picker never opened for it
      /** @param {string} id @param {Blob} blob @param {{ keepForever?: boolean, asks?: boolean }} [options] @returns {Promise<Written>} */
      async replace(id, blob, { keepForever = false, asks = true } = {}) {
        return picked(id, async () => wrote(await (await google(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=id,name,parents,sha256Checksum,trashed,version,headRevisionId&supportsAllDrives=true${keepForever ? "&keepRevisionForever=true" : ""}`, { method: "PATCH", ...(await media(blob)) })).json(), "file"), asks);
      },
      // public properties set on a file the page made, which a reader with no sign-in sees too
      /** @param {string} id @param {Record<string, string>} properties @returns {Promise<void>} */
      async mark(id, properties) {
        await picked(id, async () => unbinned(await (await google(`${API}/${encodeURIComponent(id)}?fields=id,trashed&supportsAllDrives=true`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ properties }) })).json(), "file"));
      },
      // a folder the page made, shared with anyone with its link to view (req/shell/ground-truth/setup)
      /** @param {string} id @returns {Promise<void>} */
      async share(id) {
        await google(`${API}/${encodeURIComponent(id)}/permissions?supportsAllDrives=true`, { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ type: "anyone", role: "reader" }) });
      },
      // an item's link permission taken off, only when the owner pressed Fix and confirmed (req/setup/sharing-check)
      /** @param {string} id @param {string} permissionId @returns {Promise<void>} */
      async unshare(id, permissionId) {
        await google(`${API}/${encodeURIComponent(id)}/permissions/${encodeURIComponent(permissionId)}?supportsAllDrives=true`, { method: "DELETE" });
      },
      // a file the page made, to Drive's bin
      /** @param {string} id @returns {Promise<void>} */
      async trash(id) {
        await picked(id, () => google(`${API}/${encodeURIComponent(id)}?supportsAllDrives=true`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ trashed: true }) }));
      },
    };
    return { together: out.together,
      access: answering("store write access", out.access), accessOf: answering("store write accessOf", out.accessOf),
      create: answering("store write create", out.create), folder: answering("store write folder", out.folder),
      ours: answering("store write ours", out.ours), replace: answering("store write replace", out.replace),
      mark: answering("store write mark", out.mark), share: answering("store write share", out.share),
      unshare: answering("store write unshare", out.unshare), trash: answering("store write trash", out.trash) };
  }

  // the parts of a study's study.json that name Drive: whether its images open from the store, its root folder's id
  // (null for none), and the path of its ready-made thumbnails (driveThumbs) or null
  /** @param {StoreManifest | null | undefined} m @returns {StoreStudy} */
  const study = (m) => {
    const r = m?.root ? parse(m.root) : null;
    return { opens: !!m?.files?.from?.includes(KIND), root: r?.kind === "folder" ? r.id : null, thumbs: m?.driveThumbs || null };
  };

  return {
    // what the page calls the store, in full and short
    label: "Google Drive", short: "Drive",
    // the store's logo, an SVG <symbol> the page's sprite takes in, of this id
    logo: { id: "remote-logo", symbol: html`<symbol id="remote-logo" viewBox="0 0 24 21"><path fill="#0f9d58" d="M8 0l4 7-8 14-4-7z"/><path fill="#ffba00" d="M8 0h8l8 14h-8z"/><path fill="#4285f4" d="M8 14h16l-4 7H4z"/></symbol>` },
    // the words the page shows about the store
    words: {
      /** @type {(signed: boolean) => string} */
      hint: (signed) => (signed ? "Paste the link of an image or a folder your Google account can see."
        : 'Paste the link of an image or a folder shared as "Anyone with the link".'),
      placeholder: "https://drive.google.com/…",
      folderLink: "Google Drive folder link",
      notLink: "That does not look like a Google Drive link.",
      unready: "Needs this site's Google API key (issue #234)",
      noKey: "needs this site's Google API key",
      throttling: THROTTLING,
      // why a save failed, as the status line says it (req/shell/status-bar/short)
      signedOut: "you are signed out of Google",
      notPicked: "file not selected in Google's window",
      throttled: THROTTLING + ". Try again in 15 minutes.",
    },
    // where a person changes an item's sharing in the store themselves, and the words and pictures of doing it there
    sharing: {
      link: (/** @type {"file" | "folder"} */ kind, /** @type {string} */ id) => (kind === "file" ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/view?usp=sharing`
        : `https://drive.google.com/drive/folders/${encodeURIComponent(id)}?usp=sharing`),
      // what Drive calls who may open an item beyond the people named on it
      general: {
        link: { name: "Anyone with the link", view: "Anyone on the internet with the link can view", edit: "Anyone on the internet with the link can edit", viewer: ROLES.reader, editor: ROLES.writer },
        named: { name: "Restricted", says: "Only people with access can open with the link" },
      },
      check: "Check its sharing in Drive",
      open: "Open its sharing in Drive",
      refused: "Drive did not let this sign-in change it: change it there, with the link above and the picture.",
      pictures: { link: [shareDialog("link"), "Drive's Share dialog: General access set to Anyone with the link, as Viewer"],
        named: [shareDialog("named"), "Drive's Share dialog: General access set to Restricted, the named people kept"],
        editor: [shareDialog("editor"), "Drive's Share dialog: a person's email added as an Editor"] },
    },
    // what it needs of the sign-in (account.js)
    access: driveAccess,
    // fn told each request to Drive, (kind, v), for the log; told(): settled once every answer met so far is told
    tells: touches.listen, told: touches.settled,
    use: (/** @type {StoreSignIn | null} */ s) => { signIn = s; }, watched: (/** @type {StoreWatch} */ w) => { watch = w; }, signedIn, parse, indexed, writer, study,
    file: answering("store read file", file), guessed: answering("store read guessed", guessed), head: answering("store read head", head),
    checksum: answering("store read checksum", checksum), list: answering("store read list", list), all: answering("store read all", all),
    named: answering("store read named", named), namedIn: answering("store read namedIn", namedIn), readable: answering("store read readable", readable),
    name: answering("store read name", name), parent: answering("store read parent", parent), names: answering("store read names", names),
    revisions: answering("store read revisions", revisions), revision: answering("store read revision", revision),
    permissions: answering("store read permissions", permissions), publicly: answering("store read publicly", publicly),
    canWrite: answering("store read canWrite", canWrite),
    ready: !!key, received: () => received,
    // an image from the store, as a source records it; whether a source is one
    /** @type {(id: string, more?: { name?: string, folder?: string | null }) => StoreSource} */
    source: (id, more = {}) => ({ kind: KIND, id, ...more }),
    /** @type {(src: { kind?: string } | null | undefined) => boolean} */
    owns: (src) => src?.kind === KIND,
    // what a document records of where an image from the store is: the id field it carries, and its full location
    /** @type {(src: { id: string }) => { drive_id: string }} */
    cite: (src) => ({ drive_id: src.id }),
    /** @type {(src: { id: string }) => { source: string, drive_id: string, url: string }} */
    locate: (src) => ({ source: KIND, drive_id: src.id, url: `https://drive.google.com/file/d/${src.id}/view` }),
  };
})();
