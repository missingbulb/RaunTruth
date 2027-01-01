// The page's one way to a study's files and images (req/shell/drive/storage): every read and write goes through here, and only
// what this layer cannot answer itself goes to the storage system's own client, the one file that talks to it. It offers the store's
// own interface, so a caller neither knows nor cares where an answer came from. What the store said is kept in memory for the
// visit, per signed-in user: a reload forgets it, and so do signing in or out and coming back online, as the store may have
// changed while the page could not ask. A write updates what is kept: the file's new
// contents where they are a document, and every listing that held it or the folder it went into, read again when next asked.
// Two reads of the same thing at once share one request. `fresh` reads past what is kept, and keeps what it reads: a write
// that must merge into what is there now (another manager's or tagger's edit) reads through it. What is kept on this device
// (kept_images.js: images, previews files) is the layer's too, and so is
// answering offline from it. The sign-in and the user's own settings file are another provider (account.js), not this layer.
"use strict";
import { work } from "../base/pending.js";
import { Answer, Pending, ok } from "./outcomes.js";
import { savedBetween } from "./chained_saves.js";
import { checkLike, checkOf } from "./contents_check.js";
import { savedImage, keepImage, folderPreviews, keptPreviews } from "./kept_images.js";
import { isVsiAlone, storedPart } from "../formats/vsi.js";
import { CONNECTION } from "../base/connection.js";
/** @import { StoreSystem, StoreSignIn, StoreAccount, StoreFile, StoreFolderLink, StoreError, OnStart, OnChunk, ReadOutcome } from "./store_contract.js" */
/** @import { AnyOutcome, ValueOf } from "./outcomes.js" */
/** @import { Seen, Written, WriteOutcome } from "./store_contract.js" */
/** @import { Changed } from "./outcomes.js" */
/** @import { SavePolicy } from "../formats/save_policy.js" */
/** @import { PreviewsFolder, PreviewsFile } from "./kept_images.js" */
/** @import { StudyChannel } from "../formats/channels.js" */

/**
 * The sign-in the layer keeps its answers per (account.js)
 * @typedef {StoreSignIn} LayerSignIn
 */
/**
 * What the page tells the layer of this device
 * @typedef {{ offline(): boolean, keeps(): boolean, study(): string, spacing(): number | null, channels(): StudyChannel[] | null, stored(): void, throttle(): void }} StoreDevice
 */
/**
 * An image of the store, with whether it came from this device's copy
 * @typedef {(StoreFile | StoreFolderLink) & { kept: boolean }} StoreImage
 */
/**
 * sha: its SHA-256 as a listing gave it, null for none, undefined to ask the store; trusted: picked from what this device keeps;
 * path: its folders under the study's link
 * @typedef {{ sha?: string | null, trusted?: boolean, onStart?: OnStart, onChunk?: OnChunk, path?: string[] }} ImageOptions
 */

// the documents a study keeps in the store, whose contents are kept for the visit: its settings, index, models and summaries
const DOCUMENT = /\.json$/i;

// one system's layer: what it keeps is that system's alone (systems.js holds one for each)
/** @param {StoreSystem} remote */
export function layer(remote) {
  // what the store answered, by the read that asked; the reads under way, by the same key
  /** @type {Map<string, unknown>} */
  const kept = new Map(), flying = /** @type {Map<string, Promise<unknown>>} */ (new Map());
  // per key, the listing or file ids a kept answer holds, so that a write to one of them drops it
  /** @type {Map<string, Set<string>>} */
  const holds = new Map();
  // the signed-in user the kept answers are theirs, null for none
  /** @type {LayerSignIn | null} */
  let signIn = null, whose = /** @type {string | true | null | undefined} */ (undefined);
  // bumped by every write: a read that began before it is not kept, as it may not have seen it
  let writes = 0;
  const who = () => (signIn?.signedIn() ? signIn.whose?.() || true : null);
  const forget = () => { kept.clear(); holds.clear(); writes++; };
  const current = () => { const w = who(); if (w !== whose) { whose = w; forget(); } };
  globalThis.addEventListener?.(CONNECTION, (e) => { if (/** @type {CustomEvent<{ online: boolean }>} */ (e).detail.online) forget(); });
  /** @template T @param {T} v @returns {T} */
  const copy = (v) => (v instanceof ArrayBuffer ? /** @type {T} */ (v.slice(0)) : v && typeof v === "object" ? structuredClone(v) : v);

  // run()'s answer, its value kept under key where it is ok; ids(v): the ids the value holds; fresh: asked of the store whatever is
  // kept; keep: false for an answer shared while it is under way and kept no longer (a file's bytes, which the device keeps where
  // they are kept). An item the store answers is not there is forgotten wherever a kept answer holds it (req/shell/drive/outcomes).
  /**
   * @template {AnyOutcome} O
   * @param {string} key
   * @param {() => Pending<O>} run
   * @param {{ fresh?: boolean, ids?: (v: ValueOf<O>) => Iterable<string>, keep?: boolean, join?: boolean }} [options]
   * @returns {Pending<O>}
   */
  function once(key, run, { fresh = false, ids = () => [], keep = true, join = !fresh } = {}) {
    current();
    /** @param {Answer<O>} a */
    const copied = (a) => /** @type {Answer<O>} */ (a.map(copy));
    if (!fresh && kept.has(key)) return new Pending(Promise.resolve(new Answer(/** @type {O} */ (ok(copy(kept.get(key)))))));
    // a fresh read asks the store itself, as a read under way may have begun before what it is to see; join: one that may
    // share it all the same (a download, which no write changes under it)
    const sharing = join && /** @type {Promise<Answer<O>> | undefined} */ (flying.get(key));
    if (sharing) return new Pending(sharing.then(copied));
    const began = writes, at = whose;
    /** @type {Promise<Answer<O>> | undefined} */
    const p = (async () => {
      try {
        // run once p is in flight, so its end finds it there
        const a = await Promise.resolve().then(() => run().answer()), o = a.peek();
        if (o.kind === "ok" && keep && began === writes && at === whose) { kept.set(key, o.value); holds.set(key, new Set(ids(/** @type {ValueOf<O>} */ (o.value)))); }
        if (o.kind === "missing") gone(key.split("\0")[1]);
        return a;
      } finally { if (flying.get(key) === p) flying.delete(key); }
    })();
    flying.set(key, p);
    return new Pending(keep ? p.then(copied) : p);
  }
  // an item the store says is not there: every kept answer of it or holding it goes
  /** @param {string | undefined} id */
  const gone = (id) => { if (id) drop((k) => k.split("\0")[1] === id || !!holds.get(k)?.has(id)); };
  // a write to the store: what was kept of the files it changed goes, and any read under way is not kept
  /** @param {(k: string) => boolean} pred */
  const drop = (pred) => { for (const k of [...kept.keys()]) if (pred(k)) { kept.delete(k); holds.delete(k); } };
  /** @param {{ ids?: readonly string[], folders?: readonly string[] }} change */
  const wrote = ({ ids = [], folders = [] }) => {
    writes++;
    drop((k) => ids.some((id) => holds.get(k)?.has(id) || k.split("\0")[1] === id) || folders.some((f) => k.split("\0")[1] === f));
  };
  /** @param {string} k */
  const sharing = (k) => /^(permissions|publicly|readable|canWrite|access|accessOf)\0/.test(k);
  // whether the signed-in user may write each folder a kept write question answered, by id
  const mayWrite = () => {
    /** @type {Map<string, boolean>} */
    const may = new Map();
    for (const [k, v] of kept) if (k.startsWith("canWrite\0")) k.split("\0").slice(1).forEach((id, i) => { const a = /** @type {(boolean | null)[]} */ (v)[i]; if (a !== null) may.set(id, a); });
    return may;
  };
  /** @param {readonly { id: string }[]} v */
  const entries = (v) => (Array.isArray(v) ? v.map((f) => f.id) : []);
  /** @param {...(string | number | boolean)} parts */
  const key = (...parts) => parts.join("\0");

  /** @param {boolean} fresh */
  const reads = (fresh) => ({
    all: (/** @type {string} */ id, /** @type {{ pictures?: boolean }} */ o = {}) => once(key("all", id, !!o.pictures), () => remote.all(id, { ...o, fresh }), { fresh, ids: entries }),
    list: (/** @type {string} */ id, /** @type {string} */ accept) => once(key("list", id, accept ?? ""), () => remote.list(id, accept, { fresh }), { fresh, ids: entries }),
    named: (/** @type {string} */ folder, /** @type {readonly string[]} */ names) => once(key("named", folder, ...names), () => remote.named(folder, names, { fresh }), { fresh, ids: entries }),
    name: (/** @type {string} */ id) => once(key("name", id), () => remote.name(id, { fresh }), { fresh }),
    names: (/** @type {readonly string[]} */ ids) => once(key("names", ...ids), () => remote.names(ids), { fresh, ids: () => ids }),
    checksum: (/** @type {string} */ id) => once(key("checksum", id), () => remote.checksum(id), { fresh }),
    canWrite: (/** @type {readonly string[]} */ ids) => once(key("canWrite", ...ids), () => remote.canWrite(ids), { fresh, ids: () => ids }),
    publicly: (/** @type {string} */ id) => once(key("publicly", id), () => remote.publicly(id, { fresh }), { fresh }),
    permissions: (/** @type {string} */ id) => once(key("permissions", id), () => remote.permissions(id, { fresh }), { fresh }),
    // what a file held before, which no one asks but a save checking what came between, so none of it is kept
    revisions: (/** @type {string} */ id) => remote.revisions(id),
    revision: (/** @type {string} */ id, /** @type {string} */ revision) => remote.revision(id, revision),
    readable: (/** @type {readonly string[]} */ ids) => once(key("readable", ...ids), () => remote.readable(ids), { fresh }),
    // a file's contents: a document's kept for the visit, an image's or another file's asked of the store each time, as the
    // device keeps those (kept_images.js); a download under way with no one following its progress is shared
    /**
     * A file by its name: its contents
     * @overload
     * @param {string} id
     * @param {string} name
     * @param {OnStart | null} [onStart]
     * @param {OnChunk} [onChunk]
     * @returns {Pending<ReadOutcome<StoreFile>>}
     */
    /**
     * By its id alone: a folder's link is a folder
     * @overload
     * @param {string} id
     * @param {string} [name]
     * @param {OnStart | null} [onStart]
     * @param {OnChunk} [onChunk]
     * @returns {Pending<ReadOutcome<StoreFile | StoreFolderLink>>}
     */
    /**
     * @param {string} id
     * @param {string} [name]
     * @param {OnStart | null} [onStart]
     * @param {OnChunk} [onChunk]
     * @returns {Pending<ReadOutcome<StoreFile | StoreFolderLink>>}
     */
    file(id, name, onStart, onChunk) {
      if (name && DOCUMENT.test(name)) return once(key("file", id), () => remote.file(id, name, onStart, onChunk), { fresh });
      if (onStart || onChunk) return remote.file(id, name, onStart, onChunk);
      return once(key("download", id), () => remote.file(id, name), { fresh: true, keep: false, join: true });
    },
    // a document by an id only guessed to name it, kept as file() keeps it: a file() of the same id takes its answer
    /** @param {string} id @param {string} name @returns {Pending<ReadOutcome<StoreFile>>} */
    guess: (id, name) => once(key("file", id), () => remote.guessed(id, name), { fresh }),
    /** @param {string} id @param {number} n @param {AbortSignal} [signal] */
    head: (id, n, signal) => (signal ? remote.head(id, n, signal) : once(key("head", id, n), () => remote.head(id, n), { fresh: true, keep: false, join: true })),
  });
  const cached = reads(false), fresh = reads(true);

  // the store's writer for a signed-in user, each write telling this layer what it changed
  /** @param {StoreAccount} account */
  function writer(account) {
    const w = remote.writer(account), mine = /** @type {Map<string, boolean>} */ (new Map());
    // a document's contents as written, kept as the store would give them
    /** @param {string} id @param {string | null} name @param {Blob} blob */
    const keep = async (id, name, blob) => {
      if (!DOCUMENT.test(name || "") || !(blob instanceof Blob)) return;
      const bytes = await blob.arrayBuffer();
      kept.set(key("file", id), { name, bytes }); holds.set(key("file", id), new Set([id]));
    };
    /** @param {string} id @returns {string | null} */
    const named = (id) => { for (const [k, v] of kept) if (k.startsWith("file\0") && k.split("\0")[1] === id) return /** @type {StoreFile} */ (v).name; return null; };
    // the write's answer, what it changed told to this layer once it is ok, counted as the page's work until then
    /** @template {AnyOutcome} O @param {Pending<O>} p @param {(v: ValueOf<O>) => unknown} done @returns {Pending<O>} */
    const after = (p, done) => new Pending(work.during(p.answer().then(async (a) => { const o = a.peek(); if (o.kind === "ok") await done(/** @type {ValueOf<O>} */ (o.value)); return a; }), "store write"));
    return {
      // what a kept write question already said of the folder answers for it
      access: (/** @type {string} */ id) => once(key("access", id), () => { const known = mayWrite(); return known.has(id) ? w.accessOf([id], known).map(([a]) => a) : w.access(id); }),
      accessOf: (/** @type {readonly string[]} */ ids) => once(key("accessOf", ...ids), () => w.accessOf(ids, mayWrite()), { ids: () => ids }),
      // a new file, in a store that holds no two of one name in a folder: one put there meanwhile is written over, the answer's between
      // saying so, or, with again, answered changed, for a caller that makes its change again on what is there now
      /**
       * @overload
       * @param {string} parent @param {string} name @param {Blob} blob @param {{ again: true }} o
       * @returns {Pending<ReadOutcome<Written> | Changed>}
       */
      /**
       * @overload
       * @param {string} parent @param {string} name @param {Blob} blob
       * @returns {Pending<ReadOutcome<Written & { between?: boolean }>>}
       */
      /**
       * @param {string} parent @param {string} name @param {Blob} blob @param {{ again?: boolean }} [o]
       * @returns {Pending<ReadOutcome<Written & { between?: boolean }> | Changed>}
       */
      create(parent, name, blob, { again = false } = {}) {
        let between = false;
        const put = new Pending(w.create(parent, name, blob).answer().then(async (a) => {
          if (a.peek().kind !== "changed") return a;
          wrote({ folders: [parent] });
          if (again) return a;
          const there = (await remote.named(parent, [name], { fresh: true }).answer()).peek(), id = there.kind === "ok" ? there.value[0]?.id : null;
          between = !!id;
          return id ? w.replace(id, blob).answer() : a;
        }));
        return after(put, async (r) => { wrote({ folders: [parent] }); mine.set(r.id, true); await keep(r.id, name, blob); }).map((r) => (between ? { ...r, between } : r));
      },
      /** @param {string} parent @param {string} name */
      folder: (parent, name) => after(w.folder(parent, name), (id) => { wrote({ folders: [parent] }); mine.set(id, true); }),
      // whether the page made the file never changes, so it is asked once
      /** @param {string} id */
      ours: (id) => (mine.has(id) ? new Pending(Promise.resolve(new Answer(/** @type {ReadOutcome<boolean>} */ (ok(/** @type {boolean} */ (mine.get(id)))))))
        : after(w.ours(id), (v) => { mine.set(id, v); })),
      // onEdited: what the caller did about an edit made elsewhere; the store itself writes over whatever is there. since: how far the
      // file had come when the caller read it: the answer's between then says whether someone else saved it after that, their save
      // now under this one among the store's past versions (req/shell/drive/save-check). over: the revision the contents were made from, for
      // a caller that makes its change again where the file has moved on (chained_saves.js): it alone can be answered changed
      /**
       * @overload
       * @param {string} id @param {Blob} blob
       * @param {{ onEdited: SavePolicy, over: string }} o
       * @returns {Pending<WriteOutcome<Written> | Changed>}
       */
      /**
       * @overload
       * @param {string} id @param {Blob} blob
       * @param {{ onEdited: SavePolicy, keepForever?: boolean, asks?: boolean, since?: Seen | null }} o
       * @returns {Pending<WriteOutcome<Written & { between?: boolean }>>}
       */
      /**
       * @param {string} id @param {Blob} blob
       * @param {{ onEdited: SavePolicy, keepForever?: boolean, asks?: boolean, since?: Seen | null, over?: string }} o
       * @returns {Pending<WriteOutcome<Written & { between?: boolean }> | Changed>}
       */
      replace(id, blob, { since, over, ...o }) {
        const name = named(id), from = over ?? since?.head ?? undefined;
        /** @type {boolean | undefined} */
        let between;
        const put = new Pending(w.replace(id, blob, { ...o, ...(from ? { over: from } : {}) }).answer().then((a) => {
          if (a.peek().kind !== "changed" || over) return a;
          between = true;
          return w.replace(id, blob, o).answer();
        }));
        return after(put, async (r) => {
          wrote({ ids: [id] }); await keep(id, name, blob);
          if (since && !between) between = !r.over && await savedBetween((f) => remote.revisions(f).orThrow(), id, since, r);
        }).map((r) => (between === undefined ? r : { ...r, between }));
      },
      // an item's sharing reaches what it holds, and who may read what: every answer about sharing goes
      /** @param {string} id */
      share: (id) => after(w.share(id), () => { wrote({ ids: [id] }); drop(sharing); }),
      /** @param {string} id @param {string} permissionId */
      unshare: (id, permissionId) => after(w.unshare(id, permissionId), () => { wrote({ ids: [id] }); drop(sharing); }),
      /** @param {string} id */
      trash: (id) => after(w.trash(id), () => { wrote({ ids: [id] }); }),
      /** @param {(string | null)[]} ids */
      together: (ids) => w.together?.(ids),
    };
  }

  // What the page tells the layer of this device (both pages, at their start): offline(), whether it works offline now; keeps(),
  // whether an image downloaded is kept (Auto-save images); study(), the study on show; spacing(), the µm between its stacks'
  // slices; channels(), its channels' settings, which draw its previews; stored(), told this device keeps more; throttle(), told the store throttled a download
  /** @type {StoreDevice} */
  let device = { offline: () => false, keeps: () => true, study: () => "", spacing: () => null, channels: () => null, stored() {}, throttle() {} };
  const look = () => device.channels();
  /** @param {ArrayBuffer} bytes */
  const alone = (bytes) => isVsiAlone(new Uint8Array(bytes));
  const OFFLINE = "This image is not kept on this device, and needs the internet: you are offline.";

  // An image of the store (req/shell/drive/kept-images): the copy kept on this device where it is the file the store holds now
  // (sha: its SHA-256 as a listing gave it, null or undefined to ask the store what it says of it), where trusted (picked from what this device
  // keeps) or offline; else downloaded, and kept while Auto-save images is on. A .vsi kept without its pixels is no copy of the
  // image. {name, bytes, kept} or, for a folder's link, {folder: true, id, name}. path: its folders under the study's link.
  /**
   * @param {string} id
   * @param {string} [name]
   * @param {ImageOptions} [options]
   * @returns {Promise<StoreImage>}
   */
  async function opened(id, name, { sha, trusted = false, onStart, onChunk, path } = {}) {
    const early = begun.get(id);
    begun.delete(id);
    if (early && early.name === name && sha === undefined && !trusted && String(early.path) === String(path)) return early.follow(onStart, onChunk);
    const k = await savedImage(id).then((x) => (x && !alone(x.bytes) ? x : null));
    let check = sha;
    if (k && !trusted && check == null && !device.offline() && !remote.wait.on()) check = await cached.checksum(id).orThrow().catch(() => null);
    if (k && (trusted || device.offline() || (check && check === await checkLike(check, storedPart(k.bytes))))) return { ...k, kept: true };
    if (device.offline()) throw Object.assign(new Error(OFFLINE), { offline: true });
    if (remote.wait.on()) throw Object.assign(new Error(remote.words.throttling), { throttled: true });
    /** @type {StoreFile | StoreFolderLink} */
    let f;
    try { f = await remote.file(id, name, onStart, onChunk).orThrow(); } catch (e) { if (/** @type {StoreError} */ (e).throttled) device.throttle(); throw e; }
    if (!f.folder && device.keeps() && !alone(f.bytes)) work.during(keepImage(id, f.name, f.bytes, { path, study: device.study(), kind: remote.kind }).then(() => device.stored()), "an image kept");
    return { ...f, kept: false };
  }
  // An image's open begun before anything shows it (the image an address names, as soon as the study index names it): the
  // open that then asks for the image as a link opens it takes it over, told where its download has got to; one that asks
  // otherwise opens it itself (req/shell/study/early-reads). unbegin() forgets those never taken over.
  /** @type {Map<string, { name: string, path: string[], follow: (onStart?: OnStart | null, onChunk?: OnChunk) => Promise<StoreImage> }>} */
  const begun = new Map();
  /** @param {string} id @param {string} name @param {string[]} path @returns {Promise<StoreImage>} */
  function begin(id, name, path) {
    /** @type {string | null} */
    let started = null;
    /** @type {Parameters<OnChunk> | null} */
    let last = null;
    /** @type {OnStart | null | undefined} */
    let onStart;
    /** @type {OnChunk | undefined} */
    let onChunk;
    const open = opened(id, name, { path, onStart: (n) => { started = n; onStart?.(n); }, onChunk: (...a) => { last = a; onChunk?.(...a); } });
    open.catch(() => {});
    begun.set(id, { name, path, follow(s, c) {
      onStart = s; onChunk = c;
      if (started != null) s?.(started);
      if (last) c?.(...last);
      return open;
    } });
    return open;
  }
  // A folder's previews file (req/shell/drive/previews), file its entry: the copy kept on this device while the store gives it the same
  // SHA-256, else downloaded and kept; offline, or with no entry to go by (undefined), the copy kept here. null for none.
  /** @param {PreviewsFolder} folder @param {PreviewsFile | null | undefined} file */
  const previews = (folder, file) => work.during(file === undefined || device.offline() ? keptPreviews(folder, device.spacing(), look)
    : file ? folderPreviews(folder, file, { spacing: device.spacing(), look, study: device.study(), from: remote, throttle: () => device.throttle(), stored: () => device.stored() }) : Promise.resolve(null), "a folder's previews read");

  // an image's open as a read's answer (req/shell/drive/outcomes), counted as the page's work while under way
  /** @param {Promise<StoreImage>} p @returns {Pending<ReadOutcome<StoreImage>>} */
  const answer = (p) => new Pending(work.during(p.then((v) => new Answer(/** @type {ReadOutcome<StoreImage>} */ (ok(v))), (e) => new Answer(/** @type {ReadOutcome<StoreImage>} */ (remote.classify(e)))), "store image"));
  /** @param {string} id @param {string} [name] @param {ImageOptions} [options] */
  const image = (id, name, options) => answer(opened(id, name, options));

  return {
    ...remote,
    use: (/** @type {LayerSignIn | null} */ s) => { signIn = s; remote.use(s); },
    ...cached,
    fresh,
    writer,
    device: (/** @type {Partial<StoreDevice>} */ d) => { device = { ...device, ...d }; },
    image,
    begin: (/** @type {string} */ id, /** @type {string} */ name, /** @type {string[]} */ path) => answer(begin(id, name, path)),
    unbegin: () => begun.clear(),
    kept: savedImage,
    previews,
  };
}
/** @typedef {ReturnType<typeof layer>} Store */
