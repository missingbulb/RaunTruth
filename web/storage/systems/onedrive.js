// Everything the page knows of OneDrive, behind the interface every storage system answers (store_contract.d.ts). Each request goes
// from the browser to Microsoft Graph as the person signed in with Microsoft: it answers nobody else.
// An item's id is its drive's and its own, the same for whoever reads it. A folder or a file named by a sharing link has the link itself as
// its id, as only the link says it may be opened; the link is looked at without a trace, and accepted for good, as opening it in OneDrive
// does, only where an item of its drive is not reached otherwise.
// Questions (a listing, an item's details, who may do what) are asked in Graph's batch, all those of one moment in one request: a browser
// asks leave for each new address first, and the batch has but one. A file is read and written alone.
"use strict";
import { accepts } from "../../formats/accepts.js";
import { isVsi, pairBytes } from "../../formats/vsi.js";
import { work } from "../../base/pending.js";
import { html } from "../../base/dom.js";
import { answeringFor, failure } from "../answering.js";
import { MOMENT, TOGETHER, justAsked, keptMap } from "../kept_answers.js";
import { storeWait } from "../store_wait.js";
import { readWhole } from "../read_whole.js";
import { quickCheck } from "../contents_check.js";
import { quickXor } from "../quick_xor.js";
import { AT_ONCE, limiter } from "../in_flight.js";
import { fetchOnline, OFFLINE } from "../fetch_online.js";
/** @import { StoreKind } from "../../base/log_codes.js" */
/** @import { StoreSystem, StoreFacts, StoreAccount, StoreWriter, CallEnd, StoreWatch, StoreError, StoreFile, StoreFolderLink, StoreLink, OnStart, OnChunk, ListedFile, StoreItem, NamedEntry, Written, Access, StoreSource, StoreStudy, StoreManifest, Sharing, NamedAsk, NamedIn } from "../store_contract.js" */

/**
 * An item as Graph tells of it; remoteItem: the item itself, where this is a shortcut to one in another drive
 * @typedef {{ id: string, name: string, size?: number, eTag?: string, createdDateTime?: string, lastModifiedDateTime?: string, lastModifiedBy?: { user?: { displayName?: string } }, parentReference?: { driveId?: string, id?: string },
 *   webUrl?: string, folder?: object, file?: { hashes?: { quickXorHash?: string } }, remoteItem?: Partial<Told>, viewpoint?: { accessOperations?: { canUpdate?: boolean, canCreateFile?: boolean } } }} Told
 */
/** @typedef {Told & { at: string }} Entry an item, at being the page's id of it */
/** @typedef {{ value: Told[], "@odata.nextLink"?: string }} Page */
// what a link opens; listed: what its folder holds, as told with it, for the first who asks
/** @typedef {Entry & { listed: Promise<Entry[]> | null }} Root */
/** @typedef {{ id: string, roles?: string[], link?: { type?: string, scope?: string, webUrl?: string }, grantedToV2?: Grantee, grantedToIdentitiesV2?: Grantee[], invitation?: { email?: string } }} Permission */
/** @typedef {{ user?: { displayName?: string, email?: string }, siteUser?: { displayName?: string, email?: string, loginName?: string }, group?: { displayName?: string, email?: string } }} Grantee */
/** @typedef {{ kind: StoreKind, id: string, what?: string }} Of for the log, and what a refusal names */

const KIND = "onedrive";
const GRAPH = "https://graph.microsoft.com/", STABLE = GRAPH + "v1.0", BETA = GRAPH + "beta";
// a file's own bytes: Graph's stable address for them sends the page elsewhere to an address that needs no token until 2027-04-01, and
// answers with the bytes themselves from then on, when this may name it instead
/** @param {string} path */
const bytesAt = (path) => `${BETA}${path}/contentStream`;
const SIGNED_OUT = "Signed out of OneDrive";
// why renewing a sign-in flashes Microsoft's window, as "Why the flicker?" says it (req/shell/account/flicker)
const WHY = [
  "This site has no server: your OneDrive is reached only from your own browser, so your files and your OneDrive access never pass through anyone else.",
  "Without a server, Microsoft gives the site a key to your files for a day at most.",
  "A new key can only come from Microsoft's own window, opened by one of your clicks, so it flashes open and closes by itself.",
];
const THROTTLING = "OneDrive is asking this site to wait";
// a wait OneDrive tells of is waited out where it is this short, this many times; a longer one stops the page's requests for its length
const WAITED_OUT = 10 * 1000, WAITS = 3;
// the least a wait is where OneDrive does not say
const UNTOLD_WAIT = 1000;
const BATCH_MOST = 20;
// past this many names asked for in one folder, listing it is less to ask
const BY_NAME = 5;
const FIELDS = "id,name,size,eTag,createdDateTime,lastModifiedDateTime,lastModifiedBy,parentReference,webUrl,folder,file,remoteItem";
const DOCS = "https://learn.microsoft.com/en-us/graph/", LIMITS = "https://learn.microsoft.com/en-us/sharepoint/dev/general-development/how-to-avoid-getting-throttled-or-blocked-in-sharepoint-online";
/** @type {StoreFacts} */
const FACTS = {
  anonymous: { is: { list: false, read: false, pictures: false, write: false }, from: DOCS + "api/shares-get", on: "2026-12-31" },
  listing: { is: { counts: ["site", "account"], told: "status", wait: "told", holds: ["list", "read", "write"] }, from: LIMITS, on: "2026-12-31" },
  downloads: { is: { counts: ["site", "account"], told: "status", wait: "told", holds: ["list", "read", "write"] }, from: LIMITS, on: "2026-12-31" },
  writes: { is: { counts: ["site", "account"], told: "status", wait: "told", holds: ["list", "read", "write"] }, from: LIMITS, on: "2026-12-31" },
  signingInLifts: { is: false, from: LIMITS, on: "2026-12-31" },
  writesAtOnce: { unknown: "how many writes at once one folder takes", assume: 1 },
  uniqueNames: { is: true, from: DOCS + "api/driveitem-post-children", on: "2026-12-31" },
  caseMatters: { unknown: "whether names that differ only in case differ", assume: false },
  idsKeepThroughMoves: { is: true, from: DOCS + "api/resources/driveitem", on: "2026-12-31" },
  idsSameForAll: { unknown: "whether a member reaches the owner's item by the owner's ids", assume: true },
  writeSeenAtOnce: { unknown: "how old a listing may be", assume: false },
  refusesStaleWrites: { is: true, from: "https://learn.microsoft.com/en-us/answers/questions/6073091/", on: "2026-12-31" },
};
const wait = storeWait(KIND, 60 * 1000);
const { classify, answering, saving, orGone, closed } = answeringFor(KIND, SIGNED_OUT);

/** @param {number} status @param {string} code @param {string} what @param {boolean} changing whether the request would change anything */
function refused(status, code, what, changing) {
  if (status === 404 || status === 410 || (status === 403 && !changing)) return failure(`Your Microsoft account cannot see this ${what}`, { status: 404, noAccess: true });
  if (status === 403) return failure(`OneDrive does not let your account do this with the ${what}`, { status, noAccess: true });
  if (status === 409 || status === 412) return failure(`The ${what} was changed in OneDrive meanwhile`, { status, movedOn: true });
  if (status === 423) return failure(`The ${what} is locked in OneDrive, as while it is open elsewhere`, { status });
  if (status === 507) return failure("There is no room left in this OneDrive", { status });
  return failure(`OneDrive refused the ${what} (${status}${code ? `: ${code}` : ""})`, { status });
}

// what the page asks a small picture of; a TIFF is pictured from its folder's previews file, as on every store
const PICTURED = /\.(jpe?g|png|gif|webp|bmp)$/i;
const SUMS = "rauntruth-onedrive-sums";
/** @param {string} id */
const isLink = (id) => id.startsWith("https://");
/** @param {Told} e */
const isFolder = (e) => !!e.folder;
/** @param {string} link */
const kindOfLink = (link) => (/\/:f:\/|^https:\/\/1drv\.ms\/f\//.test(link) ? "folder" : "file");
// a sharing link as the page keeps it: without what differs between two copies of one link
/** @param {string} text @returns {StoreLink | null} */
function parse(text) {
  let u;
  try { u = new URL(text.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const short = u.hostname === "1drv.ms" && u.pathname.length > 3, whole = /^\/:\w:\//.test(u.pathname) && (u.hostname === "onedrive.live.com" || /\.sharepoint\.com$/.test(u.hostname));
  if (!short && !whole) return null;
  const id = u.origin + u.pathname;
  return { kind: kindOfLink(id), id };
}
// a link in the letters Graph takes one in
/** @param {string} link */
const sealed = (link) => "/shares/u!" + btoa(String.fromCharCode(...new TextEncoder().encode(link))).replace(/=+$/, "").replaceAll("/", "_").replaceAll("+", "-");
/** @param {string} id the page's id of an item */
const pathOf = (id) => { const [drive, item] = id.split(" "); return `/drives/${encodeURIComponent(drive)}/items/${encodeURIComponent(item)}`; };
/** @param {string} id */
const driveOf = (id) => id.split(" ")[0].toLowerCase();
/** @param {string[]} names */
const under = (...names) => ":/" + names.map(encodeURIComponent).join("/");

/** @param {string} client @returns {StoreSystem} */
function oneDriveOn(client) {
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
  // the log's line of a request answered: what it did, to which item, and how OneDrive answered where it refused
  /** @param {StoreKind} kind @param {string} id @param {number} status */
  const say = (kind, id, status) => {
    const name = names.get(id), v = `${name ? `${name} (${id})` : id}${status < 300 ? "" : `, OneDrive answered ${status}`}`;
    if (tell) tell(kind, v); else early.push([kind, v]);
  };
  // each image's SHA-256, by the sum OneDrive says of its contents: it gives none itself, so the page works it out of what it reads
  const sums = /** @type {ReturnType<typeof keptMap<string>>} */ (keptMap(SUMS, 3000));

  // ---- one request ----
  const token = async () => {
    const t = await signIn?.forRead();
    if (t) return t;
    throw new Error(signIn?.signedIn() ? OFFLINE : SIGNED_OUT);
  };
  const oneWrite = limiter(1), fewReads = limiter(AT_ONCE);
  // what was just asked of OneDrive. Any write asked for ends them all
  const just = justAsked();
  // what is asked with a token, through a token refused and a short wait; a refusal is thrown
  /** @param {(token: string) => Promise<Response>} ask @param {Of} of @param {AbortSignal} [signal] @returns {Promise<Response>} */
  async function settled(ask, { kind, id, what = "file" }, signal) {
    let renewed = false;
    for (let waited = 0; ; ) {
      const used = await token(), r = await ask(used);
      if (r.ok) { say(kind, id, r.status); return r; }
      const code = await r.json().then((b) => String(b?.error?.code ?? ""), () => "");
      if (r.status === 401) {
        // a token Microsoft refused is had again, the person asked where it cannot be, and the request goes once more
        signIn?.refused(used);
        if (!renewed) { renewed = true; continue; }
      }
      const told = Number(r.headers.get("retry-after")) * 1000;
      if (r.status === 429 || (r.status === 503 && told)) {
        const ms = told || UNTOLD_WAIT * 2 ** waited;
        if (waited++ < WAITS && ms <= WAITED_OUT) { await new Promise((go) => { setTimeout(go, ms); }); signal?.throwIfAborted(); continue; } // timed here: the wait OneDrive asked for, inside one request
        wait.begin(ms);
        throw failure(THROTTLING, { throttled: true });
      }
      say(kind, id, r.status);
      throw refused(r.status, code, what, !["list", "details", "sharing", "read", "picture"].includes(kind));
    }
  }
  /** @param {string} url @param {RequestInit & { headers?: Record<string, string>, missing?: boolean }} init @returns {(token: string) => Promise<Response>} */
  const alone = (url, { missing, ...init }) => async (t) => {
    // a file's own bytes say nothing of who may open it
    const writes = !!init.method, end = watch(writes), lasting = init.method === "PUT" ? /^(shares|share|writes) / : undefined;
    if (writes) just.clear(lasting);
    try { const r = await fetchOnline(url, { ...init, headers: { ...init.headers, authorization: "Bearer " + t } }); end(); return r; } catch (e) { end(missing ? undefined : e); throw e; } finally { if (writes) just.clear(lasting); }
  };

  // questions gathered into Graph's batch: those asked before the page next draws breath go together
  /** @typedef {{ url: string, headers?: Record<string, string>, token: string, ok: (r: Response) => void, fail: (e: unknown) => void }} Question */
  /** @type {Question[]} */
  let gathered = [];
  function send() {
    const all = gathered;
    gathered = [];
    for (let at = 0; at < all.length; at += BATCH_MOST) void together(all.slice(at, at + BATCH_MOST));
  }
  /** @param {Question[]} asks */
  async function together(asks) {
    const end = watch(false);
    try {
      const body = JSON.stringify({ requests: asks.map(({ url, headers }, k) => ({ id: String(k), method: "GET", url, ...(headers ? { headers } : {}) })) });
      const r = await fewReads(() => fetchOnline(BETA + "/$batch", { method: "POST", headers: { authorization: "Bearer " + asks[asks.length - 1].token, "content-type": "application/json" }, body }));
      const text = await r.text();
      end();
      // refused whole, it is each question's refusal
      if (!r.ok) { for (const a of asks) a.ok(new Response(text, { status: r.status, headers: r.headers })); return; }
      /** @type {Map<string, { status: number, headers?: Record<string, string>, body?: unknown }>} */
      const said = new Map(JSON.parse(text).responses.map((/** @type {{ id: string }} */ a) => [a.id, a]));
      asks.forEach((a, k) => {
        const one = said.get(String(k));
        if (one) a.ok(new Response(JSON.stringify(one.body ?? {}), { status: one.status, headers: one.headers })); else a.fail(failure("OneDrive left a question unanswered", {}));
      });
    } catch (e) { end(e); for (const a of asks) a.fail(e); }
  }
  /** @param {string} url under Graph's version @param {Of} of @param {Record<string, string>} [headers] @returns {Promise<any>} types: each question names the shape of its answer where it is asked */
  const question = async (url, of, headers) => (await settled((t) => new Promise((ok, fail) => {
    gathered.push({ url, headers, token: t, ok, fail });
    if (gathered.length === 1) setTimeout(send); // timed here: the end of what the page is doing now, whose questions go together
  }), of)).json();

  // ---- where an item is ----
  // the links of studies, whose folders an item not reached otherwise may be in
  /** @type {Set<string>} */
  const studies = new Set();
  /** @type {Map<string, Promise<Root>>} */
  const roots = new Map();
  // the links by the item each names
  /** @type {Map<string, string>} */
  const linkAt = new Map();
  // each item met, as last told
  /** @type {Map<string, Entry>} */
  const known = new Map();

  /** @param {Told} told @returns {Entry} */
  const learn = (told) => {
    const e = { ...told, ...told.remoteItem, name: told.name }, at = `${e.parentReference?.driveId ?? ""} ${e.id}`;
    names.set(at, e.name);
    const entry = { ...e, at };
    known.set(at, entry);
    return entry;
  };
  // a listing's entries, and those of its further pages
  /** @param {Page} page @param {string} id @returns {Promise<Entry[]>} */
  async function whole(page, id) {
    const all = [...page.value];
    for (let next = page["@odata.nextLink"]; next; ) { const more = /** @type {Page} */ (await question(next.replace(/^https:\/\/[^/]+\/[^/]+/, ""), { kind: "list", id, what: "folder" })); all.push(...more.value); next = more["@odata.nextLink"]; }
    // each entry says of itself what its details would
    return all.map((t) => { const e = learn(t); just.told("details " + e.at, e); return e; });
  }
  // what a link opens, and what its folder holds, in one answer; looked at, without accepting it
  /** @param {string} link @returns {Promise<Root>} */
  function rootOf(link) {
    const had = roots.get(link);
    if (had) return had;
    const found = (async () => {
      const m = await question(`${sealed(link)}/driveItem?$select=${FIELDS}&$expand=children`, { kind: "details", id: link, what: kindOfLink(link) }, { Prefer: "redeemSharingLinkIfNecessary" });
      const { children, "children@odata.nextLink": next, ...item } = m, root = learn(item);
      names.set(link, root.name); linkAt.set(root.at, link);
      return { ...root, listed: children ? whole({ value: children, "@odata.nextLink": next }, link) : null };
    })();
    roots.set(link, found);
    found.catch(() => roots.delete(link));
    return found;
  }
  // links accepted for good, each once a visit, and how many are by now
  /** @type {Map<string, Promise<void>>} */
  const accepting = new Map();
  let accepted = 0;
  // the links into an item's drive accepted, its own or the studies'; whether any was since the page last met `since` of them
  /** @param {string} id @param {number} since */
  async function acceptedFor(id, since) {
    const own = linkAt.get(id);
    for (const link of own ? [own] : studies) {
      const root = await orGone(rootOf(link));
      if (!root || driveOf(root.at) !== driveOf(id)) continue;
      if (!accepting.has(link)) accepting.set(link, question(`${sealed(link)}/driveItem?$select=id`, { kind: "sharing", id: link, what: "folder" }, { Prefer: "redeemSharingLink" }).then(() => { accepted++; }));
      await orGone(/** @type {Promise<void>} */ (accepting.get(link)));
    }
    return accepted > since;
  }
  // items this account was seen to reach by their ids: what is not found there is not there
  /** @type {Set<string>} */
  const open = new Set();
  // run on an item by where it is; one this account does not reach is asked for once more, the study's link accepted
  /** @template T @param {string} id @param {(path: string, id: string) => Promise<T>} run @returns {Promise<T>} */
  async function reached(id, run) {
    const at = isLink(id) ? (await rootOf(id)).at : id, since = accepted;
    const go = async () => { const v = await run(pathOf(at), at); open.add(at); return v; };
    try { return await go(); } catch (e) {
      if (!closed(e) || open.has(at) || !await acceptedFor(at, since)) throw e;
      return go();
    }
  }
  /** @param {string} id @param {boolean} [fresh] @returns {Promise<Entry>} */
  const details = (id, fresh = false) => (isLink(id) && !fresh ? rootOf(id)
    : just.ask("details " + id, fresh ? TOGETHER : MOMENT, () => reached(id, async (path) => learn(await question(`${path}?$select=${FIELDS}`, { kind: "details", id })))));
  /** @param {string} id @returns {Promise<Entry[]>} */
  const listing = (id) => reached(id, async (path) => whole(await question(`${path}/children?$select=${FIELDS}`, { kind: "list", id, what: "folder" }), id));
  /** @param {string} link */
  const reachedById = async (link) => roots.has(link) && open.has((await rootOf(link)).at);
  // a folder's entries. A link's come with what the link opens, and are asked so again until its folder was reached by its id, which would
  // accept the link
  /** @param {string} id @param {boolean} [fresh] @returns {Promise<Entry[]>} */
  const entries = (id, fresh = false) => just.ask("entries " + id, fresh ? TOGETHER : MOMENT, async () => {
    if (!isLink(id)) return listing(id);
    const met = roots.has(id);
    let root = await rootOf(id);
    if (!root.listed || (fresh && met)) {
      if (open.has(root.at)) return listing(id);
      roots.delete(id);
      root = await rootOf(id);
    }
    const told = root.listed;
    root.listed = null;
    return told ?? listing(id);
  });
  // a file of a folder by its name, null where there is none: which Graph answers alike where the folder itself is not reached
  /** @param {string} folder @param {string} name @param {boolean} [fresh] @returns {Promise<Entry | null>} */
  const byName = (folder, name, fresh = false) => just.ask(`name ${folder} ${name}`, fresh ? TOGETHER : MOMENT, async () => {
    const at = isLink(folder) ? (await rootOf(folder)).at : folder;
    const look = () => orGone(question(`${pathOf(at)}${under(name)}?$select=${FIELDS}`, { kind: "details", id: `${folder}/${name}` }).then(learn));
    const found = await look();
    if (found || open.has(at)) return found;
    await reached(folder, (path) => question(`${path}?$select=id`, { kind: "details", id: folder, what: "folder" }));
    return look();
  });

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
  /** @param {string} id @param {{ signal?: AbortSignal, range?: string, missing?: boolean }} [ask] @param {string[]} [beside] a file's place under the item, for one beside another */
  const download = (id, { signal, range, missing } = {}, beside) => reached(id, async (path) => {
    const r = await settled(alone(bytesAt(path + (beside ? under(...beside) + ":" : "")), { signal, missing, ...(range ? { headers: { range } } : {}) }), { kind: "read", id }, signal);
    return r.body ? new Response(r.body.pipeThrough(new TransformStream({ transform(c, out) { received += c.byteLength; out.enqueue(c); } })), r) : r;
  });
  /** @param {ArrayBuffer} bytes */
  const summed = async (bytes) => {
    const quick = quickXor(new Uint8Array(bytes));
    if (!sums.get(quick)) sums.set(quick, [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join(""));
  };
  /** @param {string} id @param {string} [name] @param {OnStart | null} [onStart] @param {OnChunk} [onChunk] @returns {Promise<StoreFile | StoreFolderLink>} */
  async function file(id, name, onStart, onChunk) {
    if (!name) {
      const e = await details(id);
      if (isFolder(e)) return { folder: true, id, name: e.name };
      ({ name } = e);
    }
    if (isVsi(name)) return loading(name, () => pair(id, name, onStart));
    return loading(name, async (end) => {
      const r = await download(id);
      onStart?.(name);
      const bytes = await readWhole(r, name, Number(r.headers.get("content-length")) || null, { end, onChunk });
      await summed(bytes);
      return { name, bytes };
    });
  }
  /** @param {string} id @param {string} name @returns {Promise<StoreFile>} */
  const guessed = (id, name) => loading(name, async () => ({ name, bytes: await (await download(id, { missing: true })).arrayBuffer() }), true);
  /** @param {string} id @param {number} n @param {AbortSignal} [signal] @returns {Promise<ArrayBuffer>} */
  const head = async (id, n, signal) => (await download(id, { range: `bytes=0-${n - 1}`, signal })).arrayBuffer();
  /** @param {string} id @returns {Promise<string | null>} */
  const checksum = async (id) => seen(await details(id)).check;
  /** @param {Entry} e the page's id of the folder it is in */
  const folderOf = (e) => `${e.parentReference?.driveId ?? driveOf(e.at)} ${e.parentReference?.id ?? ""}`;
  // a cellSens image as one file, its .vsi and the .ets of the _<name>_ folder beside it (req/shell/image/cellsens)
  /** @param {string} id @param {string} name @param {OnStart | null} [onStart] @returns {Promise<StoreFile>} */
  async function pair(id, name, onStart) {
    const [vsi, e] = await Promise.all([download(id), details(id)]);
    onStart?.(name);
    const ets = await download(folderOf(e), {}, [`_${e.name.replace(/\.vsi$/i, "")}_`, "stack1", "frame_t_0.ets"]);
    return { name, bytes: (await pairBytes(name, new Uint8Array(await vsi.arrayBuffer()), new Uint8Array(await ets.arrayBuffer()))).buffer };
  }

  // how far a file had come, and what OneDrive says of its contents
  /** @param {Entry} e */
  const seen = (e) => { const sum = e.file?.hashes?.quickXorHash; return { sha: sum ? sums.get(sum) ?? null : null, check: quickCheck(sum), version: null, head: e.eTag ?? null }; };
  /** @param {Entry} e the file as it is now, by its id and its tag */
  const previewOf = (e) => (!isFolder(e) && PICTURED.test(e.name) ? `${e.at} ${e.eTag ?? ""}` : null);
  /** @type {Map<string, Promise<string>>} */
  const drawn = new Map();
  /** @param {string} preview @returns {Promise<string>} */
  function picture(preview) {
    const had = drawn.get(preview);
    if (had) return had;
    const id = preview.split(" ").slice(0, 2).join(" ");
    const asking = fewReads(() => reached(id, (path) => settled(alone(`${STABLE}${path}/thumbnails/0/medium/content`, {}), { kind: "picture", id }))).then(async (r) => URL.createObjectURL(await r.blob()));
    drawn.set(preview, asking);
    asking.catch(() => drawn.delete(preview));
    return asking;
  }
  /** @param {string} id @param {string} accept @param {{ fresh?: boolean }} [o] @returns {Promise<ListedFile[]>} */
  async function list(id, accept, { fresh } = {}) {
    const opens = accepts(accept), all = await entries(id, fresh), images = all.filter((e) => !isFolder(e) && opens(e.name));
    const pairs = new Set(images.filter((e) => isVsi(e.name)).map((e) => `_${e.name.replace(/\.vsi$/i, "")}_`));
    return [...all.filter((e) => isFolder(e) && !pairs.has(e.name)), ...images].map((e) => ({ id: e.at, name: e.name, folder: isFolder(e),
      size: isFolder(e) || isVsi(e.name) ? null : e.size ?? null, created: e.createdDateTime ? new Date(e.createdDateTime) : null, preview: previewOf(e), sha: seen(e).sha }))
      .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name));
  }
  /** @param {string} id @param {{ fresh?: boolean }} [o] @returns {Promise<StoreItem[]>} */
  const all = async (id, { fresh } = {}) => (await entries(id, fresh)).map((e) => ({ id: e.at, name: e.name, folder: isFolder(e), size: isFolder(e) ? null : e.size ?? null, modified: e.lastModifiedDateTime ?? null, properties: {}, preview: previewOf(e), ...seen(e) }));
  // files by their names, asked for each by its own; a folder just listed answers of itself, and a link's lists what it holds
  /** @param {string} folder @param {readonly string[]} wanted @param {{ fresh?: boolean }} [o] @returns {Promise<NamedEntry[]>} */
  async function named(folder, wanted, { fresh } = {}) {
    const listed = wanted.length > BY_NAME || just.had("entries " + folder, fresh ? TOGETHER : MOMENT) || (isLink(folder) && !await reachedById(folder));
    const found = listed ? (await entries(folder, fresh)).filter((e) => wanted.includes(e.name)) : (await Promise.all(wanted.map((n) => byName(folder, n, fresh)))).filter((e) => e !== null);
    return found.map((e) => ({ id: e.at, name: e.name, folder: isFolder(e), modified: e.lastModifiedDateTime ?? null, by: e.lastModifiedBy?.user?.displayName ?? null, ...seen(e) }));
  }
  /** @param {readonly string[]} ids @returns {Promise<(boolean | null)[]>} */
  const readable = (ids) => Promise.all(ids.map((id) => details(id).then(() => true, (e) => { if (closed(e)) return false; throw e; })));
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
  const name = async (id, { fresh } = {}) => (await details(id, fresh)).name;
  /** @param {readonly string[]} ids @returns {Promise<(string | null)[]>} */
  const namesOf = (ids) => Promise.all(ids.map((id) => orGone(name(id))));
  // the page's id of the folder an item is in: a study's own by its link
  /** @param {string} id @returns {Promise<string | null>} */
  const parent = async (id) => { const e = await details(id); if (!e.parentReference?.id) return null; const at = folderOf(e); return linkAt.get(at) ?? at; };
  // OneDrive keeps earlier versions by numbers of its own, which no save names: a file has the one revision it is at
  /** @param {string} id @returns {Promise<string[]>} */
  const revisions = async (id) => { const { eTag } = await details(id, true); return eTag ? [eTag] : []; };
  // read where the file has moved on since, it is what the file holds now, and a save made from it as the earlier one is refused
  /** @param {string} id @returns {Promise<ArrayBuffer>} */
  const revision = async (id) => (await download(id)).arrayBuffer();

  // ---- who may do what ----
  // the link of the study an item is in, whose sharing is the item's too
  /** @param {string} id */
  const linkOver = (id) => { if (isLink(id)) return id; for (const [at, link] of linkAt) if (driveOf(at) === driveOf(id) && studies.has(link)) return link; return [...studies][0] ?? null; };
  /** @param {string} id @param {boolean} [fresh] @returns {Promise<Permission[]>} */
  const shares = (id, fresh = false) => just.ask("shares " + id, fresh ? TOGETHER : MOMENT, () => reached(id, async (path) => (await question(`${path}/permissions`, { kind: "sharing", id, what: "sharing" })).value));
  // what a link itself lets those who hold it do
  /** @param {string} link @param {boolean} [fresh] @returns {Promise<Permission>} */
  const shareOf = (link, fresh = false) => just.ask("share " + link, fresh ? TOGETHER : MOMENT, () => question(`${sealed(link)}/permission`, { kind: "sharing", id: link, what: "sharing" }, { Prefer: "redeemSharingLinkIfNecessary" }));
  /** @param {Permission} p */
  const anyones = (p) => p.link?.scope === "anonymous";
  /** @param {Permission} p */
  const edits = (p) => !!p.roles?.some((r) => r === "write" || r === "owner" || r === "sp.full control");
  /** @param {string} id @param {{ fresh?: boolean }} [o] @returns {Promise<Sharing>} */
  async function permissions(id, { fresh } = {}) {
    const [all, own] = await Promise.all([shares(id, fresh), isLink(id) ? shareOf(id, fresh) : null]);
    // someone who is not its owner is told of their own part alone, and of the link they hold
    const open = [...all, ...(own ? [own] : [])].filter(anyones), link = open.find(edits) ?? open[0];
    /** @type {Map<string, Sharing["people"][number]>} */
    const people = new Map();
    for (const p of all) for (const who of [p.grantedToV2, ...(p.grantedToIdentitiesV2 ?? [])]) {
      const u = who && { ...who.group, ...who.siteUser, ...who.user };
      if (!u) continue;
      const email = u.email ?? p.invitation?.email ?? who?.siteUser?.loginName?.match(/[^|]+@[^|]+$/)?.[0] ?? null, key = email ?? u.displayName ?? p.id, was = people.get(key);
      if (!was || (edits(p) && !was.edits)) people.set(key, { email, name: u.displayName ?? null, edits: edits(p), role: p.roles?.includes("owner") ? "Owner" : edits(p) ? "Can edit" : "Can view" });
    }
    return { link: link ? { edits: edits(link), grant: link.id, ...(own && anyones(own) && own.id === link.id ? { address: true } : {}) } : null, people: [...people.values()], ...(all.some((p) => p.roles?.includes("owner")) ? {} : { partial: true }) };
  }
  /** @param {string} id @param {{ fresh?: boolean }} [o] @returns {Promise<boolean | null>} */
  const publicly = async (id, { fresh } = {}) => { const link = linkOver(id); return link ? anyones(await shareOf(link, fresh)) : null; };
  // whether the person may write an item: Graph says it of who asks, or, where it left that out, what they were given does
  /** @param {string} id @returns {Promise<boolean>} */
  async function writes(id) {
    const e = await reached(id, (path) => question(`${path}?$select=id,folder,viewpoint`, { kind: "sharing", id, what: "folder" }))
      .catch((/** @type {StoreError} */ err) => { if (err.status === 400) return null; throw err; });
    const may = e?.viewpoint?.accessOperations, said = e?.folder ? may?.canCreateFile : may?.canUpdate;
    return said ?? (await shares(id)).some(edits);
  }
  /** @param {readonly string[]} ids @returns {Promise<(boolean | null)[]>} */
  const canWrite = async (ids) => (signIn?.signedIn() ? Promise.all(ids.map((id) => just.ask("writes " + id, MOMENT, () => writes(id)).catch((e) => { if (closed(e)) return false; throw e; }))) : ids.map(() => null));

  // ---- writing ----
  /** @param {Told} told @param {Blob} blob @returns {Promise<Written>} */
  async function wrote(told, blob) {
    await summed(await blob.arrayBuffer());
    const e = learn(told), into = folderOf(e), link = linkAt.get(into);
    return { id: e.at, name: e.name, parents: link ? [into, link] : [into], ...seen(e) };
  }
  /** @param {string} id @param {string} to what follows the item's address @param {{ method: string, headers?: Record<string, string>, body?: BodyInit }} init @param {Of} of @returns {Promise<Response>} */
  const change = (id, to, init, of) => oneWrite(() => reached(id, (path) => settled(alone(STABLE + path + to, init), of)));
  /** @param {object} body */
  const saying = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  /** @param {Blob} blob @param {Record<string, string>} [headers] */
  const holding = (blob, headers) => ({ method: "PUT", headers: { "content-type": blob.type || "application/octet-stream", ...headers }, body: blob });
  /** @param {StoreAccount} _account @returns {StoreWriter} */
  const writer = (_account) => ({
    // OneDrive asks for no pick
    together() {},
    access: answering("access", async (/** @type {string} */ id) => { const [may] = await canWrite([id]); return /** @type {Access} */ (may === null ? null : may ? "write" : "view"); }),
    accessOf: answering("accessOf", async (/** @type {readonly string[]} */ ids, /** @type {ReadonlyMap<string, boolean>} */ told = new Map()) => {
      const asks = ids.filter((id) => !told.has(id)), may = new Map(told);
      (await canWrite(asks)).forEach((w, k) => { if (w !== null) may.set(asks[k], w); });
      return ids.map((id) => /** @type {Access} */ (may.get(id) === true ? "write" : may.get(id) === false ? "view" : null));
    }),
    create: saving("create", async (/** @type {string} */ into, /** @type {string} */ called, /** @type {Blob} */ blob) =>
      wrote(await (await change(into, `${under(called)}:/content?@microsoft.graph.conflictBehavior=fail`, holding(blob), { kind: "create", id: called })).json(), blob)),
    folder: answering("folder", async (/** @type {string} */ into, /** @type {string} */ called) => {
      const made = await change(into, "/children", saying({ name: called, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }), { kind: "create", id: called, what: "folder" })
        .catch((/** @type {StoreError} */ e) => { if (e.status === 409) return null; throw e; });
      // one made there meanwhile is the folder asked for
      const e = made ? learn(await made.json()) : await byName(into, called, true);
      if (!e) throw refused(404, "", "folder", true);
      return e.at;
    }),
    // whatever the person's OneDrive lets them change, the page may: it writes only the files it means to
    ours: answering("ours", async (/** @type {string} */ id) => !!(await orGone(details(id)))),
    replace: saving("replace", async (/** @type {string} */ id, /** @type {Blob} */ blob, /** @type {{ over?: string }} */ { over } = {}) =>
      ({ ...await wrote(await (await change(id, "/content", holding(blob, over ? { "if-match": over } : {}), { kind: "write", id })).json(), blob), over: !!over })),
    // the link of a study's folder opens what is in it, so a file there needs no link of its own; a folder's new link is another address
    // for it, which is answered where it is not the one the page knows
    share: answering("share", async (/** @type {string} */ id) => {
      if (!isLink(id)) { if (!linkOver(id)) throw refused(403, "", "sharing", true); return; }
      const made = /** @type {Permission} */ (await (await change(id, "/createLink", saying({ type: "view", scope: "anonymous" }), { kind: "share", id, what: "sharing" })).json());
      const link = parse(made.link?.webUrl ?? "")?.id;
      return link && link !== id ? link : undefined;
    }),
    unshare: answering("unshare", async (/** @type {string} */ id, /** @type {string} */ grant) => { await change(id, `/permissions/${encodeURIComponent(grant)}`, { method: "DELETE" }, { kind: "unshare", id, what: "sharing" }); }),
    trash: answering("trash", async (/** @type {string} */ id) => { await change(id, "", { method: "DELETE" }, { kind: "trash", id }); }),
  });

  /** @param {StoreManifest | null | undefined} m @returns {StoreStudy} */
  const study = (m) => {
    const r = m?.root ? parse(m.root) : null, root = r?.kind === "folder" ? r.id : null;
    if (root) studies.add(root);
    return { opens: !!m?.files?.from?.includes("store"), root, thumbs: m?.thumbs || null };
  };
  return {
    kind: KIND, classify, wait, facts: FACTS,
    keeps: { [SUMS]: "Checksums of images opened from OneDrive" },
    label: "OneDrive", short: "OneDrive",
    logo: { id: "onedrive-logo", symbol: html`<symbol id="onedrive-logo" viewBox="0 0 24 16"><path fill="#0364b8" d="M9.2 3.9A7.2 7.2 0 0 1 20 6l-7.7 3.300z"/><path fill="#0078d4" d="M9.2 3.9 14.5 9.5 5 14.800A5.4 5.4 0 0 1 6.3 4.300a7 7 0 0 1 2.9-.4z"/><path fill="#1490df" d="M20 6.100a5 5 0 0 1 3.3 7.400L14 8.6 17.5 6.500a5 5 0 0 1 2.5-.4z"/><path fill="#28a8ea" d="M14 8.600l9.3 4.900A5 5 0 0 1 19 16H5.400a5.4 5.4 0 0 1-4.2-2z"/></symbol>` },
    words: {
      hint: (signed) => (signed ? "Paste the sharing link of an image or a folder your OneDrive can open." : "Sign in with Microsoft to open an image or a folder by its link."),
      placeholder: "https://1drv.ms/…", folderLink: "OneDrive folder link", notLink: "That does not look like a OneDrive sharing link. In OneDrive, press Share, then Copy link.",
      unready: "Needs this site's Microsoft app id", noKey: "needs this site's Microsoft app id",
      throttling: THROTTLING, throttled: THROTTLING + ". Try again in a minute.", signedOut: "you are not signed in with Microsoft", notPicked: "",
    },
    sharing: {
      // a link made view-only is another link, at another address
      apart: isLink, narrows: false,
      link: (_kind, id) => (isLink(id) ? id : known.get(id)?.webUrl ?? linkOver(id) ?? "https://onedrive.live.com/"), check: "Check its sharing in OneDrive", open: "Open its sharing in OneDrive",
      refused: "OneDrive did not let this site change it: change it there, with the link above.",
      address: "We find the study by this link. In OneDrive, make one for the people you choose, send it to us, then remove this one.",
      partial: "OneDrive tells only the folder's owner whom else it is shared with.",
      general: { link: { name: "Anyone with the link", view: "Anyone with the link can view", edit: "Anyone with the link can edit", viewer: "Can view", editor: "Can edit" },
        named: { name: "People you choose", says: "Only the people you choose can open the link" } },
      pictures: { link: [], named: [], editor: [] },
    },
    // one permission reads and writes the person's files, and sees and changes how they are shared
    access: { read: "Files.ReadWrite", write: "Files.ReadWrite", why: WHY, kept: "", steps: [], asks: "", pickGuide: { title: "", go: "", wait: "", steps: [] }, pick: async () => [] },
    use(s) { signIn = s; }, signedIn: () => !!signIn?.signedIn(), ready: !!client,
    watched(w) { watch = w; },
    tells(fn) { tell = fn; for (const [k, v] of early) fn(k, v); early = []; },
    told: () => Promise.resolve(), received: () => received,
    parse, study,
    indexed() {},
    /** @type {(id: string, more?: { name?: string, folder?: string | null }) => StoreSource} */
    source: (id, more = {}) => ({ kind: KIND, id, ...more }),
    owns: (src) => src?.kind === KIND,
    cite: (src) => ({ onedrive_id: src.id }),
    locate(src) { const link = linkOver(src.id); return { source: KIND, onedrive_id: src.id, ...(link ? { url: link } : {}) }; },
    file: answering("file", file), guessed: answering("guessed", guessed), head: answering("head", head), checksum: answering("checksum", checksum),
    revisions: answering("revisions", revisions), revision: answering("revision", revision), list: answering("list", list), all: answering("all", all),
    named: answering("named", named), namedIn: answering("namedIn", namedIn), readable: answering("readable", readable), picturesCall: true, picture: (preview) => work.during(picture(preview).catch((e) => {
      const o = classify(e);
      if (o.kind !== "unknown" || o.why === "failed") console.warn("a small picture was not read:", o.message);
      return null;
    }), "onedrive picture"),
    name: answering("name", name), names: answering("names", namesOf), parent: answering("parent", parent),
    listedAs: (id) => work.during(rootOf(id).then((r) => r.at, (e) => { console.warn("a pasted link was not opened:", e); return null; }), "onedrive link"),
    permissions: answering("permissions", permissions), publicly: answering("publicly", publicly), canWrite: answering("canWrite", canWrite), writer,
  };
}

export const oneDrive = oneDriveOn(window.RAUNTRUTH_CONFIG?.microsoft?.clientId ?? "");
