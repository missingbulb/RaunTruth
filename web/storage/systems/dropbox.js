// Everything the page knows of Dropbox, behind the interface every storage system answers (store_contract.d.ts). Each request goes
// from the browser to Dropbox's API as the person signed in with Dropbox: it answers nobody else.
// An item is reached in one of two ways. Where the person's own Dropbox holds it, by its id. Where they only have a link to a folder
// around it, by that link and the path under it, for Dropbox then refuses its id; the page is handed the same ids either way, and which way
// an item is reached is found out here. A folder or a file named by a link has the link itself as its id, since a shared folder's own id
// is another for each member.
"use strict";
import { accepts } from "../../formats/accepts.js";
import { isVsi, pairBytes } from "../../formats/vsi.js";
import { work } from "../../base/pending.js";
import { html } from "../../base/dom.js";
import { Answer, Pending, ok } from "../outcomes.js";
import { storeWait } from "../store_wait.js";
import { readWhole } from "../read_whole.js";
import { blocksCheck } from "../contents_check.js";
import { AT_ONCE, limiter } from "../in_flight.js";
import { fetchOnline, OFFLINE } from "../fetch_online.js";
/** @import { Refusal, Changed } from "../outcomes.js" */
/** @import { IndexImage } from "../study_root.js" */
/** @import { StoreKind } from "../../base/log_codes.js" */
/** @import { StoreSystem, StoreFacts, StoreAccount, StoreWriter, ReadOutcome, CallEnd, StoreWatch, StoreError, StoreFile, StoreFolderLink, StoreLink, OnStart, OnChunk, ListedFile, StoreItem, NamedEntry, Written, Access, StoreSource, StoreStudy, StoreManifest, Sharing, NamedAsk, NamedIn } from "../store_contract.js" */

/**
 * An item as Dropbox tells of it; its path only where the person's own Dropbox holds it
 * @typedef {{ ".tag"?: string, id: string, name: string, path_lower?: string, path_display?: string, size?: number, rev?: string, server_modified?: string, content_hash?: string,
 *   sharing_info?: { read_only?: boolean, shared_folder_id?: string, parent_shared_folder_id?: string } }} Entry
 */
/**
 * What a link opens: name, folder, open (to anyone with the link), edits (whether the link lets them change it), and own, its id and path in the
 * person's own Dropbox, null where that does not hold it; listed: a listing made finding that out, for the first who asks
 * @typedef {{ name: string, folder: boolean, open: boolean, edits: boolean, own: { id: string, path: string } | null, listed: Entry[] | null }} Root
 */
/** @typedef {{ link: string, path: string }} Through */
/** @typedef {{ signal?: AbortSignal, range?: string, body?: Blob, missing?: boolean }} Ask */

const KIND = "dropbox";
const API = "https://api.dropboxapi.com/2/", CONTENT = "https://content.dropboxapi.com/2/";
const SIGNED_OUT = "Signed out of Dropbox";
// why renewing a sign-in flashes Dropbox's window, as "Why the flicker?" says it (req/shell/account/flicker)
const WHY = [
  "This site has no server: your Dropbox is reached only from your own browser, so your files and your Dropbox access never pass through anyone else.",
  "Without a server, Dropbox gives the site only a short-lived key to your files, good for four hours.",
  "A new key can only come from Dropbox's own window, opened by one of your clicks, so it flashes open and closes by itself.",
];
const THROTTLING = "Dropbox is asking this site to wait";
// a wait Dropbox tells of is waited out where it is this short, this many times; a longer one stops the page's requests for its length
const WAITED_OUT = 10 * 1000, WAITS = 3;
// the least a wait is where Dropbox does not say
const UNTOLD_WAIT = 1000;
// the most entries Dropbox gives in one answer
const PAGE = 2000;
// how long a listing answers the questions asked after it, in ms: those of one act of the person's, and those that must be asked of
// Dropbox itself where they are asked together, no older than an answer still on its way
const MOMENT = 5000, TOGETHER = 100;
const DOCS = "https://www.dropbox.com/developers/documentation/http/documentation";
/** @type {StoreFacts} */
const FACTS = {
  anonymous: { is: { list: false, read: false, pictures: false, write: false }, from: DOCS, on: "2026-12-30" },
  listing: { is: { counts: ["account"], told: "status", wait: "told", holds: ["list", "read", "write"] }, from: DOCS, on: "2026-12-30" },
  downloads: { is: { counts: ["account", "link-owner"], told: "status", wait: "told", holds: ["list", "read", "write"] }, from: DOCS, on: "2026-12-30" },
  writes: { is: { counts: ["account", "folder"], told: "status", wait: "told", holds: ["list", "read", "write"] }, from: DOCS, on: "2026-12-30" },
  signingInLifts: { is: false, from: DOCS, on: "2026-12-30" },
  writesAtOnce: { is: 1, from: "https://developers.dropbox.com/dbx-performance-guide", on: "2026-12-30" },
  uniqueNames: { is: true, from: DOCS, on: "2026-12-30" },
  caseMatters: { is: false, from: DOCS, on: "2026-12-30" },
  idsKeepThroughMoves: { is: true, from: DOCS, on: "2026-12-30" },
  idsSameForAll: { is: false, from: DOCS, on: "2026-12-30" },
  writeSeenAtOnce: { unknown: "how old a listing may be", assume: false },
  refusesStaleWrites: { is: true, from: DOCS, on: "2026-12-30" },
};
const wait = storeWait(KIND, 60 * 1000);

/** @param {string} message @param {Partial<StoreError> & { movedOn?: boolean }} more */
const failure = (message, more) => Object.assign(new Error(message), more);
// Dropbox's refusals say why in tags, the outermost first
// a link its owner closed to this account opens nothing, as an item deleted
const GONE = /not_found|not_folder|not_file|shared_link_is_directory|shared_link_access_denied/, BARRED = /no_write_permission|no_permission|access_error|restricted_content|locked|not_authorized/;
/** @param {number} status @param {string} said @param {string} what */
function refused(status, said, what) {
  if (status === 409 && GONE.test(said)) return failure(`Your Dropbox account cannot see this ${what}`, { status: 404, noAccess: true });
  if (status === 409 && BARRED.test(said)) return failure(`Dropbox does not let your account do this with the ${what}`, { status: 403, noAccess: true });
  if (status === 409 && /conflict/.test(said)) return failure(`The ${what} was changed in Dropbox meanwhile`, { status, movedOn: true });
  if (status === 401 && /missing_scope/.test(said)) return failure("This sign-in with Dropbox lacks something this site needs", { status: 403, unpermitted: true });
  return failure(`Dropbox refused the ${what} (${status}${said ? `: ${said.replace(/[/.]+$/, "")}` : ""})`, { status });
}
/** @param {unknown} e @returns {Exclude<Refusal, { kind: "changed" }>} */
function classify(e) {
  const x = /** @type {StoreError | null | undefined} */ (e), message = x?.message ?? String(e);
  if (x?.name === "AbortError") return { kind: "unknown", why: "stopped", message, error: e };
  if (x?.throttled) return { kind: "unknown", why: "throttled", message, error: e };
  if (e instanceof TypeError || x?.offline || message === OFFLINE) return { kind: "unknown", why: "offline", message, error: e };
  if (message === SIGNED_OUT || x?.status === 401) return { kind: "denied", why: "signed-out", message, error: e };
  if (x?.status === 404) return { kind: "missing", message, error: e };
  if (x?.unpermitted) return { kind: "denied", why: "unpermitted", message, error: e };
  if (x?.status === 403) return { kind: "denied", why: "view", message, error: e };
  return { kind: "unknown", why: "failed", message, error: e };
}
/** @param {unknown} e @returns {Refusal} */
const met = (e) => (/** @type {{ movedOn?: boolean } | null} */ (e)?.movedOn ? { kind: "changed", edited: true, message: /** @type {Error} */ (e).message, error: e } : classify(e));
// fn with every call's value or failure as an outcome, counted as the page's work while under way
/** @template {unknown[]} A @template T @param {string} what @param {(...a: A) => Promise<T>} fn @returns {(...a: A) => Pending<ReadOutcome<T>>} */
const answering = (what, fn) => (...a) => new Pending(work.during(Promise.resolve().then(() => fn(...a)).then((v) => new Answer(/** @type {ReadOutcome<T>} */ (ok(v))),
  (e) => new Answer(/** @type {ReadOutcome<T>} */ (classify(e)))), "dropbox " + what));
/** @template {unknown[]} A @template T @param {string} what @param {(...a: A) => Promise<T>} fn @returns {(...a: A) => Pending<ReadOutcome<T> | Changed>} */
const saving = (what, fn) => (...a) => new Pending(work.during(Promise.resolve().then(() => fn(...a)).then((v) => new Answer(/** @type {ReadOutcome<T> | Changed} */ (ok(v))),
  (e) => new Answer(/** @type {ReadOutcome<T> | Changed} */ (met(e)))), "dropbox " + what));

// what Dropbox draws a small picture of, up to this many bytes; a TIFF is pictured from its folder's previews file, as on every store
const PICTURED = /\.(jpe?g|png|gif|webp|ppm|bmp)$/i, PICTURED_MOST = 20 * 1024 * 1024;
const SUMS = "rauntruth-dropbox-sums", PLACES = "rauntruth-dropbox-places";
/** @param {string} id */
const isLink = (id) => id.startsWith("https://");
/** @typedef {{ name: string, id?: string, ".tag": string, link_permissions?: { effective_audience?: { ".tag": string }, link_access_level?: { ".tag": string } } }} LinkSaid */
/** @param {LinkSaid} said */
const letsIn = ({ link_permissions: may }) => ({ open: may?.effective_audience?.[".tag"] === "public", edits: may?.link_access_level?.[".tag"] === "editor" });
/** @param {string} path */
const above = (path) => path.slice(0, path.lastIndexOf("/"));
/** @param {string} link */
const kindOfLink = (link) => (/\/(scl\/fo|sh)\//.test(link) ? "folder" : "file");
// a shared link as the page keeps it: without what differs between two copies of one link
/** @param {string} text @returns {StoreLink | null} */
function parse(text) {
  let u;
  try { u = new URL(text.trim()); } catch { return null; }
  if (!/^(www\.)?dropbox\.com$/.test(u.hostname) || !/^\/(scl\/f[oi]|sh|s)\//.test(u.pathname)) return null;
  const key = u.searchParams.get("rlkey"), id = `https://www.dropbox.com${u.pathname}${key ? `?rlkey=${encodeURIComponent(key)}` : ""}`;
  return { kind: kindOfLink(id), id };
}
// a value kept on this device under one key: entries by name, the oldest let go past `most`
/** @template T @param {string} key @param {number} most */
function keptMap(key, most) {
  /** @type {Map<string, T>} */
  let all = new Map();
  try { all = new Map(Object.entries(JSON.parse(localStorage.getItem(key) ?? "{}"))); } catch { /* nothing kept, or no storage */ }
  return {
    /** @param {string} name */
    get: (name) => all.get(name),
    /** @param {string} name @param {T} value */
    set(name, value) {
      if (JSON.stringify(all.get(name)) === JSON.stringify(value)) return;
      all.delete(name); all.set(name, value);
      if (all.size > most) all.delete(/** @type {string} */ (all.keys().next().value));
      try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(all))); } catch { /* no room, or no storage: this page only */ }
    },
  };
}
/** @param {Entry} e */
const isFolder = (e) => e[".tag"] === "folder";

/** @param {string} appKey @returns {StoreSystem} */
function dropboxOn(appKey) {
  /** @type {import("../store_contract.js").StoreSignIn | null} */
  let signIn = null;
  let received = 0;
  /** @type {StoreWatch} */
  let watch = () => () => {};
  /** @type {((kind: StoreKind, v: string | string[]) => void) | null} */
  let tell = null;
  /** @type {[StoreKind, string][]} */
  let early = [];
  /** @type {Map<string, string>} */
  const names = new Map();
  // the log's line of a request answered: what it did, to which item, and how Dropbox answered where it refused
  /** @param {StoreKind} kind @param {string} id @param {number} status */
  const say = (kind, id, status) => {
    const name = names.get(id), v = `${name ? `${name} (${id})` : id}${status < 300 ? "" : `, Dropbox answered ${status}`}`;
    if (tell) tell(kind, v); else early.push([kind, v]);
  };
  // each image's SHA-256, by the sum Dropbox says of its contents: Dropbox gives none itself, so the page works it out of what it reads
  const sums = /** @type {ReturnType<typeof keptMap<string>>} */ (keptMap(SUMS, 3000));
  // the place under a link of each image opened through it, so one opened again on a later visit is found
  const opened = /** @type {ReturnType<typeof keptMap<Through>>} */ (keptMap(PLACES, 300));

  // ---- one request ----
  const token = async () => {
    const t = await signIn?.forRead();
    if (t) return t;
    throw new Error(signIn?.signedIn() ? OFFLINE : SIGNED_OUT);
  };
  const oneWrite = limiter(1), fewReads = limiter(AT_ONCE);
  // Dropbox's answer to a call of route with arg, its refusals thrown; what: what a refusal names; kind and id: for the log
  /** @param {string} route @param {unknown} arg @param {{ kind: StoreKind, id: string, what?: string }} of @param {Ask} [ask] @returns {Promise<Response>} */
  async function call(route, arg, { kind, id, what = "file" }, { signal, range, body, missing } = {}) {
    const content = !!body || /download$|_file$|thumbnail/.test(route), writes = kind === "write" || kind === "create" || kind === "trash";
    // a header holds letters of the plain kind alone
    const said = JSON.stringify(arg).replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    let renewed = false;
    for (let waited = 0; ; ) {
      const used = await token();
      const headers = { authorization: "Bearer " + used, ...(content ? { "dropbox-api-arg": said, ...(body ? { "content-type": "application/octet-stream" } : {}) } : { "content-type": "application/json" }), ...(range ? { range } : {}) };
      if (writes) just.clear();
      const end = watch(writes);
      let r;
      try { r = await fetchOnline((content ? CONTENT : API) + route, { method: "POST", headers, signal, ...(body ? { body: await body.arrayBuffer() } : content ? {} : { body: JSON.stringify(arg) }) }); end(); } catch (e) { end(missing ? undefined : e); throw e; }
      if (writes) just.clear();
      if (r.ok) { say(kind, id, r.status); return r; }
      const text = await r.text();
      /** @type {{ error_summary?: string, error?: { retry_after?: number, ".tag"?: string } }} */
      let told = {};
      try { told = JSON.parse(text); } catch { /* words, not JSON */ }
      const why = told.error_summary ?? "";
      if (r.status === 401) {
        // a token Dropbox refused, or one given before the site asked for what this needs, waits for the person to sign in again, and the request goes once more
        signIn?.refused(used);
        if (!renewed) { renewed = true; continue; }
      }
      if (r.status === 429) {
        const ms = 1000 * (told.error?.retry_after ?? 0) || UNTOLD_WAIT * 2 ** waited;
        if (waited++ < WAITS && ms <= WAITED_OUT) { await new Promise((go) => { setTimeout(go, ms); }); signal?.throwIfAborted(); continue; } // timed here: the wait Dropbox asked for, inside one request
        wait.begin(ms);
        throw failure(THROTTLING, { throttled: true });
      }
      say(kind, id, r.status);
      throw refused(r.status, why, what);
    }
  }
  /** @param {string} route @param {unknown} arg @param {{ kind: StoreKind, id: string, what?: string }} of @param {Ask} [ask] */
  const asked = async (route, arg, of, ask) => (await call(route, arg, of, ask)).json();
  /** @template T @param {Promise<T>} asking @returns {Promise<T | null>} null where it is not there */
  const orGone = (asking) => asking.catch((e) => { if (classify(e).kind === "missing") return null; throw e; });

  // what was just asked of Dropbox, answering what asks the same within so many ms of it. Any write asked for ends them all
  /** @type {Map<string, { asked: number, answer: Promise<unknown> }>} */
  const just = new Map();
  /** @template T @param {string} key @param {number} within @param {() => Promise<T>} ask @returns {Promise<T>} */
  function justAsked(key, within, ask) {
    const had = just.get(key);
    if (had && Date.now() - had.asked < within) return /** @type {Promise<T>} */ (had.answer);
    const now = { asked: Date.now(), answer: ask() };
    just.set(key, now);
    now.answer.catch(() => { if (just.get(key) === now) just.delete(key); });
    return now.answer;
  }

  // ---- where an item is ----
  // the links of studies, whose folders an id not found otherwise may be in
  /** @type {Set<string>} */
  const studies = new Set();
  /** @type {Map<string, Promise<Root>>} */
  const roots = new Map();
  // the place under a link of each item reached by one, and the links' folders by the path not yet looked in
  /** @type {Map<string, Through>} */
  const through = new Map();
  /** @type {Map<string, string[]>} */
  const unseen = new Map();
  // the ids of the folders of the person's own Dropbox met so far, and the links that name them, by path
  /** @type {Map<string, string>} */
  const folderAt = new Map();
  /** @type {Map<string, string>} */
  const linkAt = new Map();
  /** @type {Map<string, { name: string, folder?: string }>} */
  const index = new Map();

  /** @param {Entry} e @param {Through} [at] */
  const learn = (e, at) => {
    names.set(e.id, e.name);
    if (at) through.set(e.id, at);
    else if (isFolder(e) && e.path_lower) folderAt.set(e.path_lower, e.id);
    return e;
  };
  /** @param {{ path: string, shared_link?: { url: string } }} arg @param {string} id @returns {Promise<Entry[]>} */
  async function listing(arg, id) {
    const of = { kind: /** @type {const} */ ("list"), id, what: "folder" };
    let page = await fewReads(() => asked("files/list_folder", { ...arg, limit: PAGE }, of));
    /** @type {Entry[]} */
    const all = [...page.entries];
    while (page.has_more) { const { cursor } = page; page = await fewReads(() => asked("files/list_folder/continue", { cursor }, of)); all.push(...page.entries); }
    return all.map((e) => learn(e, arg.shared_link ? { link: arg.shared_link.url, path: `${arg.path}/${e.name}` } : undefined));
  }
  /** @param {string} path @param {string} [id] @param {boolean} [fresh] @returns {Promise<Entry>} */
  const details = (path, id = path, fresh = false) => justAsked("details " + path, fresh ? TOGETHER : MOMENT, async () => learn(await fewReads(() => asked("files/get_metadata", { path }, { kind: "details", id }))));
  /** @param {string} link @returns {Promise<Root>} */
  function rootOf(link) {
    const had = roots.get(link);
    if (had) return had;
    const found = (async () => {
      const m = await linkSaid(link);
      names.set(link, m.name);
      /** @type {Root} */
      const root = { name: m.name, folder: m[".tag"] === "folder", ...letsIn(m), own: null, listed: null };
      const mine = m.id ? await orGone(details(m.id)) : null;
      if (mine?.path_lower) root.own = { id: mine.id, path: mine.path_lower };
      else if (root.folder) {
        // one of the folder's items says where the person's own Dropbox holds it
        root.listed = await listing({ path: "", shared_link: { url: link } }, link);
        const child = root.listed[0] && await orGone(details(root.listed[0].id));
        if (child?.path_lower) { const own = await details(above(child.path_lower)); root.own = { id: own.id, path: above(child.path_lower) }; root.listed = null; }
      }
      if (root.own) { linkAt.set(root.own.path, link); for (const [id, at] of through) if (at.link === link) through.delete(id); }
      return root;
    })();
    roots.set(link, found);
    found.catch(() => roots.delete(link));
    return found;
  }
  /** @param {string} link @returns {Promise<LinkSaid>} */
  const linkSaid = (link) => asked("sharing/get_shared_link_metadata", { url: link }, { kind: "sharing", id: link, what: kindOfLink(link) });
  // whom a link lets in, asked again where the page wants it as it is now; the rest of what it says stays
  /** @param {string} link @param {boolean} [fresh] @returns {Promise<Root>} */
  async function opening(link, fresh = false) {
    const root = await rootOf(link);
    return fresh ? Object.assign(root, letsIn(await justAsked("opening " + link, TOGETHER, () => linkSaid(link)))) : root;
  }
  // the links of the studies met that the person's own Dropbox does not hold
  const outside = async () => {
    /** @type {string[]} */
    const all = [];
    for (const link of studies) { const root = await orGone(rootOf(link)); if (root && !root.own && root.folder) all.push(link); }
    return all;
  };
  // an item's place under a study's link, looked for folder by folder, each looked in once a visit
  /** @param {string} id @returns {Promise<Through | null>} */
  async function lookedFor(id) {
    const known = () => {
      const im = index.get(id), folder = im?.folder ? isLink(im.folder) ? { link: im.folder, path: "" } : through.get(im.folder) : null;
      return through.get(id) ?? (im && folder ? { link: folder.link, path: `${folder.path}/${im.name}` } : null);
    };
    for (const link of await outside()) {
      if (!unseen.has(link)) unseen.set(link, [""]);
      for (const rest = /** @type {string[]} */ (unseen.get(link)); !known() && rest.length; ) {
        const path = /** @type {string} */ (rest.shift());
        const all = await entriesThrough({ link, path });
        for (const e of all) if (isFolder(e)) rest.push(`${path}/${e.name}`);
      }
      const at = known();
      if (at) return at;
    }
    return null;
  }
  /** @param {Through} at @param {string} [id] @returns {Promise<Entry[]>} */
  async function entriesThrough({ link, path }, id = link) {
    const root = await rootOf(link), had = path === "" ? root.listed : null;
    if (had) { root.listed = null; return had; }
    return listing({ path, shared_link: { url: link } }, id);
  }
  // run on an item where it is: by its id, or by a link and the path under it; one no longer there is looked for once more
  /** @template T @param {string} id @param {(own: string) => Promise<T>} own @param {(at: Through) => Promise<T>} linked @returns {Promise<T>} */
  async function reached(id, own, linked) {
    if (isLink(id)) { const root = await rootOf(id); return root.own ? own(root.own.id) : linked({ link: id, path: "" }); }
    const at = through.get(id) ?? opened.get(id);
    try { return await (at ? linked(at) : own(id)); } catch (e) {
      if (classify(e).kind !== "missing") throw e;
      if (at) { through.delete(id); unseen.delete(at.link); }
      const found = await lookedFor(id);
      if (!found) throw e;
      return linked(found);
    }
  }
  /** @param {Through} at @returns {Promise<Entry>} an item under a link, as its folder's listing tells of it: the one way Dropbox says all it knows of it */
  async function toldThrough(at) {
    const e = (await entriesThrough({ link: at.link, path: above(at.path) })).find((x) => `${above(at.path)}/${x.name}` === at.path);
    if (!e) throw refused(409, "path/not_found/", "file");
    return e;
  }
  /** @param {string} id @param {boolean} [fresh] @returns {Promise<Entry & { linked?: boolean }>} */
  const told = (id, fresh = false) => reached(id, (own) => details(own, id, fresh), async (at) => ({ ...(at.path ? await toldThrough(at) : { id, name: (await rootOf(at.link)).name, ".tag": kindOfLink(at.link) }), linked: true }));
  // a folder's listing answers each question about it that one act of the person's asks: Dropbox finds no file by its name, so each
  // would list the folder whole again
  /** @param {string} id @param {boolean} [fresh] @returns {Promise<Entry[]>} */
  const entries = (id, fresh = false) => justAsked("entries " + id, fresh ? TOGETHER : MOMENT, () => reached(id, (own) => listing({ path: own }, id), (at) => entriesThrough(at, id)));
  // the ids the page may hold a folder by, of its path in the person's own Dropbox
  /** @param {string} path @returns {Promise<string[]>} */
  const idsAt = async (path) => {
    const link = linkAt.get(path), id = folderAt.get(path) ?? (link ? undefined : (await details(path)).id);
    return /** @type {string[]} */ ([id, link].filter(Boolean));
  };

  // ---- reading ----
  /** @template T @param {string} what @param {(end: CallEnd) => Promise<T>} run @param {boolean} [missing] @returns {Promise<T>} */
  const loading = async (what, run, missing = false) => {
    const end = watch(false, what);
    try { const v = await run(end); end(); return v; } catch (e) {
      const o = classify(e);
      end(missing || o.kind !== "unknown" || o.why === "stopped" ? undefined : e);
      throw e;
    }
  };
  /** @param {string} id @param {Ask} [ask] @returns {Promise<{ r: Response, entry: Entry }>} */
  const download = (id, ask) => reached(id,
    async (own) => heard(await call("files/download", { path: own }, { kind: "read", id }, ask)),
    async (at) => {
      const got = await heard(await call("sharing/get_shared_link_file", { url: at.link, ...(at.path ? { path: at.path } : {}) }, { kind: "read", id }, ask));
      // another file has taken its name since
      if (at.path && got.entry.id && got.entry.id !== id) { await got.r.body?.cancel(); throw refused(409, "path/not_found/", "file"); }
      if (at.path) opened.set(id, at);
      return got;
    });
  /** @param {Response} r @returns {{ r: Response, entry: Entry }} */
  const heard = (r) => ({ entry: JSON.parse(r.headers.get("dropbox-api-result") ?? "{}"),
    r: r.body ? new Response(r.body.pipeThrough(new TransformStream({ transform(c, out) { received += c.byteLength; out.enqueue(c); } })), r) : r });
  /** @param {BufferSource} bytes */
  const shaOf = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  /** @param {Entry} entry @param {ArrayBuffer} bytes */
  const summed = async (entry, bytes) => { if (entry.content_hash && !sums.get(entry.content_hash)) sums.set(entry.content_hash, await shaOf(bytes)); };

  /** @param {string} id @param {string} [name] @param {OnStart | null} [onStart] @param {OnChunk} [onChunk] @returns {Promise<StoreFile | StoreFolderLink>} */
  async function file(id, name, onStart, onChunk) {
    if (!name) {
      const e = await told(id);
      if (isFolder(e)) return { folder: true, id, name: e.name };
      ({ name } = e);
    }
    if (isVsi(name)) return loading(name, () => pair(id, name, onStart));
    return loading(name, async (end) => {
      const { r, entry } = await download(id);
      onStart?.(name);
      const bytes = await readWhole(r, name, entry.size ?? null, { end, onChunk });
      await summed(entry, bytes);
      return { name, bytes };
    });
  }
  /** @param {string} id @param {string} name @returns {Promise<StoreFile>} */
  const guessed = (id, name) => loading(name, async () => ({ name, bytes: await (await download(id, { missing: true })).r.arrayBuffer() }), true);
  /** @param {string} id @param {number} n @param {AbortSignal} [signal] @returns {Promise<ArrayBuffer>} */
  const head = async (id, n, signal) => (await download(id, { range: `bytes=0-${n - 1}`, signal })).r.arrayBuffer();
  /** @param {string} id @returns {Promise<string | null>} */
  const checksum = async (id) => blocksCheck((await told(id)).content_hash);
  // a cellSens image as one file, its .vsi and the .ets of the _<name>_ folder beside it (req/shell/image/cellsens)
  /** @param {string} id @param {string} name @param {OnStart | null} [onStart] @returns {Promise<StoreFile>} */
  async function pair(id, name, onStart) {
    const vsi = await download(id);
    onStart?.(name);
    /** @param {string} path */
    const beside = (path) => `${above(path)}/_${path.slice(path.lastIndexOf("/") + 1).replace(/\.vsi$/i, "")}_/stack1/frame_t_0.ets`;
    const of = { kind: /** @type {const} */ ("read"), id };
    const ets = heard(await reached(id, async (own) => call("files/download", { path: beside(vsi.entry.path_lower ?? /** @type {string} */ ((await details(own)).path_lower)) }, of),
      (at) => call("sharing/get_shared_link_file", { url: at.link, path: beside(at.path) }, of)));
    return { name, bytes: (await pairBytes(name, new Uint8Array(await vsi.r.arrayBuffer()), new Uint8Array(await ets.r.arrayBuffer()))).buffer };
  }

  // how far a file had come, and what Dropbox says of its contents
  /** @param {Entry} e */
  const seen = (e) => ({ sha: e.content_hash ? sums.get(e.content_hash) ?? null : null, check: blocksCheck(e.content_hash), version: null, head: e.rev ?? null });
  /** @param {Entry} e the file as it is now, by its id and revision */
  const previewOf = (e) => (!isFolder(e) && PICTURED.test(e.name) && (e.size ?? 0) <= PICTURED_MOST ? `${e.id} ${e.rev}` : null);
  /** @type {Map<string, Promise<string>>} */
  const drawn = new Map();
  /** @param {string} preview @returns {Promise<string>} */
  function picture(preview) {
    const had = drawn.get(preview);
    if (had) return had;
    const id = preview.slice(0, preview.lastIndexOf(" ")), of = { kind: /** @type {const} */ ("picture"), id }, as = { format: "jpeg", size: "w256h256" };
    const asking = fewReads(() => reached(id, (own) => call("files/get_thumbnail_v2", { resource: { ".tag": "path", path: own }, ...as }, of),
      (at) => call("files/get_thumbnail_v2", { resource: { ".tag": "link", url: at.link, path: at.path }, ...as }, of))).then(async (r) => URL.createObjectURL(await r.blob()));
    drawn.set(preview, asking);
    asking.catch(() => drawn.delete(preview));
    return asking;
  }
  /** @param {string} id @param {string} accept @param {{ fresh?: boolean }} [o] @returns {Promise<ListedFile[]>} */
  async function list(id, accept, { fresh } = {}) {
    const opens = accepts(accept), all = await entries(id, fresh), images = all.filter((e) => !isFolder(e) && opens(e.name));
    const pairs = new Set(images.filter((e) => isVsi(e.name)).map((e) => `_${e.name.replace(/\.vsi$/i, "")}_`));
    return [...all.filter((e) => isFolder(e) && !pairs.has(e.name)), ...images].map((e) => ({ id: e.id, name: e.name, folder: isFolder(e),
      size: isVsi(e.name) ? null : e.size ?? null, created: e.server_modified ? new Date(e.server_modified) : null, preview: previewOf(e), sha: seen(e).sha }))
      .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name));
  }
  /** @param {string} id @param {{ fresh?: boolean }} [o] @returns {Promise<StoreItem[]>} */
  const all = async (id, { fresh } = {}) => (await entries(id, fresh)).map((e) => ({ id: e.id, name: e.name, folder: isFolder(e), size: e.size ?? null, modified: e.server_modified ?? null, properties: {}, preview: previewOf(e), ...seen(e) }));
  /** @param {string} folder @param {readonly string[]} wanted @param {{ fresh?: boolean }} [o] @returns {Promise<NamedEntry[]>} */
  const named = async (folder, wanted, { fresh } = {}) => (await entries(folder, fresh)).filter((e) => wanted.includes(e.name))
    .map((e) => ({ id: e.id, name: e.name, folder: isFolder(e), modified: e.server_modified ?? null, by: null, ...seen(e) }));
  /** @param {readonly string[]} ids @returns {Promise<(boolean | null)[]>} */
  const readable = (ids) => Promise.all(ids.map((id) => told(id).then(() => true, (e) => { const o = classify(e); if (o.kind === "missing" || (o.kind === "denied" && o.why === "view")) return false; throw e; })));
  /** @param {readonly NamedAsk[]} asks @param {readonly string[]} [ids] @returns {Promise<NamedIn>} */
  async function namedIn(asks, ids = []) {
    const [may, found] = await Promise.all([readable(ids), Promise.all(asks.map((a) => named(a.folder, a.names).catch((e) => {
      const o = classify(e);
      // an answer for them all, not of this folder
      if (o.kind === "unknown" || (o.kind === "denied" && o.why === "signed-out")) throw e;
      return o;
    })))]);
    return { readable: may, named: found };
  }
  /** @param {string} id @param {{ fresh?: boolean }} [o] */
  const name = async (id, { fresh } = {}) => (await told(id, fresh)).name;
  /** @param {readonly string[]} ids @returns {Promise<(string | null)[]>} */
  const namesOf = (ids) => Promise.all(ids.map((id) => orGone(name(id))));
  /** @param {string} id @returns {Promise<string | null>} */
  const parent = (id) => reached(id, async (own) => {
    const path = above(/** @type {string} */ ((await details(own)).path_lower));
    return path ? (await idsAt(path)).at(-1) ?? null : null;
  }, async (at) => {
    if (!at.path) return null;
    if (!above(at.path)) return at.link;
    return [...through].find(([, t]) => t.link === at.link && t.path === above(at.path))?.[0] ?? null;
  });
  /** @param {string} id @returns {Promise<string[]>} */
  const revisions = async (id) => { const { rev } = await told(id); return rev ? [rev] : []; };
  /** @param {string} id @param {string} rev @returns {Promise<ArrayBuffer>} */
  const revision = async (id, rev) => (await call("files/download", { path: `rev:${rev}` }, { kind: "read", id })).arrayBuffer();
  // the link of the study an item is in, whose sharing is the item's too
  /** @param {string} id */
  const linkOver = (id) => (isLink(id) ? id : through.get(id)?.link ?? [...studies][0] ?? null);
  /** @param {string} id @param {{ fresh?: boolean }} [o] @returns {Promise<Sharing>} */
  async function permissions(id, { fresh } = {}) {
    const e = await told(id), link = linkOver(id), root = link ? await opening(link, fresh) : null, shared = e.sharing_info?.shared_folder_id ?? e.sharing_info?.parent_shared_folder_id;
    const { users = [] } = shared ? await justAsked("members " + shared, MOMENT, () => asked("sharing/list_folder_members", { shared_folder_id: shared, limit: 1000 }, { kind: "sharing", id, what: "sharing" })) : {};
    /** @type {Record<string, string>} */
    const roles = { owner: "Owner", editor: "Can edit", viewer: "Can view", viewer_no_comment: "Can view" };
    return { link: root?.open ? { edits: root.edits, grant: "" } : null,
      people: users.map((/** @type {{ access_type: { ".tag": string }, user: { email?: string, display_name?: string } }} */ u) => ({ email: u.user.email ?? null, name: u.user.display_name ?? null,
        edits: ["owner", "editor"].includes(u.access_type[".tag"]), role: roles[u.access_type[".tag"]] ?? u.access_type[".tag"] })) };
  }
  /** @param {string} id @param {{ fresh?: boolean }} [o] @returns {Promise<boolean | null>} */
  const publicly = async (id, { fresh } = {}) => { const link = linkOver(id); return link ? (await opening(link, fresh)).open : null; };
  /** @param {readonly string[]} ids @returns {Promise<(boolean | null)[]>} */
  const canWrite = async (ids) => (signIn?.signedIn() ? Promise.all(ids.map((id) => told(id).then((e) => !e.linked && !e.sharing_info?.read_only,
    (e) => { const o = classify(e); if (o.kind === "missing" || (o.kind === "denied" && o.why === "view")) return false; throw e; }))) : ids.map(() => null));

  // ---- writing ----
  // whom a link lets in, changed only when the study's owner pressed Fix and confirmed (req/shell/dropbox/sharing)
  /** @param {string} link @param {"public" | "no_one"} audience @param {StoreKind} kind */
  async function letIn(link, audience, kind) {
    const said = await oneWrite(() => asked("sharing/modify_shared_link_settings", { url: link, settings: { audience: { ".tag": audience } } }, { kind, id: link, what: "sharing" }));
    Object.assign(await rootOf(link), letsIn(said));
  }
  const linkOnly = () => refused(409, "path/no_write_permission/", "folder");
  /** @param {Entry} e @param {Blob} blob @returns {Promise<Written>} */
  async function wrote(e, blob) {
    await summed(e, await blob.arrayBuffer());
    names.set(e.id, e.name);
    return { id: e.id, name: e.name, ...(e.path_lower ? { parents: await idsAt(above(e.path_lower)) } : {}), ...seen(e) };
  }
  /** @param {StoreAccount} _account @returns {StoreWriter} */
  const writer = (_account) => ({
    // Dropbox asks for no pick
    together() {},
    access: answering("access", async (/** @type {string} */ id) => { const [may] = await canWrite([id]); return /** @type {Access} */ (may === null ? null : may ? "write" : "view"); }),
    accessOf: answering("accessOf", async (/** @type {readonly string[]} */ ids, /** @type {ReadonlyMap<string, boolean>} */ known = new Map()) => {
      const asks = ids.filter((id) => !known.has(id)), may = new Map(known);
      (await canWrite(asks)).forEach((w, k) => { if (w !== null) may.set(asks[k], w); });
      return ids.map((id) => /** @type {Access} */ (may.get(id) === true ? "write" : may.get(id) === false ? "view" : null));
    }),
    create: saving("create", async (/** @type {string} */ into, /** @type {string} */ called, /** @type {Blob} */ blob) => {
      const e = await oneWrite(() => reached(into, (own) => asked("files/upload", { path: `${own}/${called}`, mode: "add", mute: true }, { kind: "create", id: called, what: "folder" }, { body: blob }), async () => { throw linkOnly(); }));
      return wrote(e, blob);
    }),
    folder: answering("folder", async (/** @type {string} */ into, /** @type {string} */ called) => {
      const at = await reached(into, async (own) => (await details(own)).path_display, async () => { throw linkOnly(); });
      const made = await oneWrite(() => asked("files/create_folder_v2", { path: `${at}/${called}` }, { kind: "create", id: called, what: "folder" })).catch((e) => { if (met(e).kind === "changed") return null; throw e; });
      // one made there meanwhile is the folder asked for
      return made ? learn({ ...made.metadata, ".tag": "folder" }).id : (await details(`${at}/${called}`)).id;
    }),
    // whatever the person's Dropbox lets them change, the page may: it writes only the files it means to
    ours: answering("ours", async (/** @type {string} */ id) => !!(await orGone(told(id)))),
    replace: saving("replace", async (/** @type {string} */ id, /** @type {Blob} */ blob, /** @type {{ over?: string }} */ { over } = {}) => {
      const mode = over ? { ".tag": "update", update: over } : "overwrite";
      const e = await oneWrite(() => reached(id, (own) => asked("files/upload", { path: own, mode, mute: true }, { kind: "write", id }, { body: blob }), async () => { throw linkOnly(); }));
      return { ...await wrote(e, blob), over: !!over };
    }),
    // the link of a study's folder opens what is in it, so a file there needs no link of its own
    share: answering("share", async (/** @type {string} */ id) => { if (isLink(id)) await letIn(id, "public", "share"); else if (!linkOver(id)) throw refused(409, "no_permission/", "sharing"); }),
    unshare: answering("unshare", async (/** @type {string} */ id) => { if (!isLink(id)) throw refused(409, "no_permission/", "sharing"); await letIn(id, "no_one", "unshare"); }),
    trash: answering("trash", async (/** @type {string} */ id) => {
      await oneWrite(() => reached(id, (own) => asked("files/delete_v2", { path: own }, { kind: "trash", id }), async () => { throw linkOnly(); }));
    }),
  });

  /** @param {StoreManifest | null | undefined} m @returns {StoreStudy} */
  const study = (m) => {
    const r = m?.root ? parse(m.root) : null, root = r?.kind === "folder" ? r.id : null;
    if (root) studies.add(root);
    return { opens: !!m?.files?.from?.includes("store"), root, thumbs: m?.thumbs || null };
  };
  return {
    kind: KIND, classify, wait, facts: FACTS,
    keeps: { [SUMS]: "Checksums of images opened from Dropbox", [PLACES]: "Where images opened by a Dropbox link are" },
    label: "Dropbox", short: "Dropbox",
    logo: { id: "dropbox-logo", symbol: html`<symbol id="dropbox-logo" viewBox="0 0 24 21"><path fill="#0061ff" d="M6 .5l6 3.8-6 3.8-6-3.8zM18 .5l6 3.8-6 3.8-6-3.8zM0 11.9l6-3.8 6 3.8-6 3.8zM18 8.1l6 3.8-6 3.8-6-3.8zM6 17l6-3.8 6 3.8-6 3.8z"/></symbol>` },
    words: {
      hint: (signed) => (signed ? "Paste the link of an image or a folder your Dropbox can open." : "Sign in with Dropbox to open an image or a folder by its link."),
      placeholder: "https://www.dropbox.com/scl/…", folderLink: "Dropbox folder link", notLink: "That does not look like a Dropbox link.",
      unready: "Needs this site's Dropbox app key", noKey: "needs this site's Dropbox app key",
      throttling: THROTTLING, throttled: THROTTLING + ". Try again in a minute.", signedOut: "you are not signed in with Dropbox", notPicked: "",
    },
    sharing: {
      // Dropbox lets no one change what an existing link allows
      apart: isLink, narrows: false,
      link: (_kind, id) => (isLink(id) ? id : linkOver(id) ?? "https://www.dropbox.com/home"), check: "Check its sharing in Dropbox", open: "Open its sharing in Dropbox",
      refused: "Dropbox did not let this site change it: change it there, with the link above.",
      general: { link: { name: "Anyone with this link", view: "Anyone with this link can view", edit: "Anyone with this link can edit", viewer: "Can view", editor: "Can edit" },
        named: { name: "Only people invited", says: "Only people invited can open the link" } },
      pictures: { link: [], named: [], editor: [] },
    },
    // list and read files, and see how a folder is shared; then write files and change that
    access: { read: "files.metadata.read files.content.read sharing.read", write: "files.content.write sharing.write", why: WHY, kept: "", steps: [], asks: "", pickGuide: { title: "", go: "", wait: "", steps: [] }, pick: async () => [] },
    use(s) { signIn = s; }, signedIn: () => !!signIn?.signedIn(), ready: !!appKey,
    watched(w) { watch = w; },
    tells(fn) { tell = fn; for (const [k, v] of early) fn(k, v); early = []; },
    told: () => Promise.resolve(), received: () => received,
    parse, study,
    indexed(images) { for (const im of images ?? []) index.set(im.id, { name: im.name, folder: im.folder ?? undefined }); },
    /** @type {(id: string, more?: { name?: string, folder?: string | null }) => StoreSource} */
    source: (id, more = {}) => ({ kind: KIND, id, ...more }),
    owns: (src) => src?.kind === KIND,
    cite: (src) => ({ dropbox_id: src.id }),
    locate(src) { const link = linkOver(src.id); return { source: KIND, dropbox_id: src.id, ...(link ? { url: link } : {}) }; },
    file: answering("file", file), guessed: answering("guessed", guessed), head: answering("head", head), checksum: answering("checksum", checksum),
    revisions: answering("revisions", revisions), revision: answering("revision", revision), list: answering("list", list), all: answering("all", all),
    named: answering("named", named), namedIn: answering("namedIn", namedIn), readable: answering("readable", readable), picturesCall: true, picture: (preview) => work.during(picture(preview).catch((e) => {
      const o = classify(e);
      if (o.kind !== "unknown" || o.why === "failed") console.warn("a small picture was not read:", o.message);
      return null;
    }), "dropbox picture"),
    name: answering("name", name), names: answering("names", namesOf), parent: answering("parent", parent),
    listedAs: (id) => work.during(rootOf(id).then((r) => r.own?.id ?? null, (e) => { console.warn("a pasted link was not opened:", e); return null; }), "dropbox link"),
    permissions: answering("permissions", permissions), publicly: answering("publicly", publicly), canWrite: answering("canWrite", canWrite), writer,
  };
}

export const dropbox = dropboxOn(window.RAUNTRUTH_CONFIG?.dropbox?.appKey ?? "");
