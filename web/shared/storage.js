// The page's one way to a study's files and images (req/shell/drive/storage): every read and write goes through here, and only
// what this layer cannot answer itself goes to the remote store's client, the one file that talks to it. It offers the store's
// own interface, so a caller neither knows nor cares where an answer came from. What the store said is kept in memory for the
// visit, per signed-in user: a reload forgets it, and so do signing in or out and coming back online, as the store may have
// changed while the page could not ask. A write updates what is kept: the file's new
// contents where they are a document, and every listing that held it or the folder it went into, read again when next asked.
// Two reads of the same thing at once share one request. `fresh` reads past what is kept, and keeps what it reads: a write
// that must merge into what is there now (another manager's or tagger's edit) reads through it. What is kept on this device
// (kept_images.js: images, previews files; and the folders' listings for working offline) is the layer's too, and so is
// answering offline from it. The sign-in and the user's own settings file are another provider (account.js), not this layer.
"use strict";
import { remote } from "./drive.js";
import { work } from "./pending.js";
import { savedImage, keepImage, folderPreviews, keptPreviews } from "./kept_images.js";
import { isVsiAlone, storedPart } from "./vsi.js";
import { throttled } from "./drive_throttle.js";
import { CONNECTION } from "./connection.js";

// the documents a study keeps in the store, whose contents are kept for the visit: its settings, index, models and summaries
const DOCUMENT = /\.json$/i;

export const store = (() => {
  // what the store answered, by the read that asked; the reads under way, by the same key
  const kept = new Map(), flying = new Map();
  // per key, the listing or file ids a kept answer holds, so that a write to one of them drops it
  const holds = new Map();
  // the signed-in user the kept answers are theirs, null for none
  let signIn = null, whose;
  // bumped by every write: a read that began before it is not kept, as it may not have seen it
  let writes = 0;
  const who = () => (signIn?.signedIn() ? signIn.email?.() || true : null);
  const forget = () => { kept.clear(); holds.clear(); writes++; };
  const current = () => { const w = who(); if (w !== whose) { whose = w; forget(); } };
  globalThis.addEventListener?.(CONNECTION, (e) => { if (e.detail.online) forget(); });
  const copy = (v) => (v instanceof ArrayBuffer ? v.slice(0) : v && typeof v === "object" ? structuredClone(v) : v);

  // run()'s answer, kept under key; ids(v): the ids the answer holds; fresh: asked of the store whatever is kept; keep: false
  // for an answer shared while it is under way and kept no longer (a file's bytes, which the device keeps where they are kept)
  function once(key, run, { fresh = false, ids = () => [], keep = true } = {}) {
    current();
    if (!fresh && kept.has(key)) return Promise.resolve(copy(kept.get(key)));
    // a fresh read asks the store itself: a read under way may have begun before what it is to see
    const sharing = !fresh && flying.get(key);
    if (sharing) return sharing.then(copy);
    const began = writes, at = whose;
    const p = (async () => {
      try {
        // run once p is in flight, so its end finds it there
        const v = await Promise.resolve().then(run);
        if (keep && began === writes && at === whose) { kept.set(key, v); holds.set(key, new Set(ids(v))); }
        return v;
      } finally { if (flying.get(key) === p) flying.delete(key); }
    })();
    flying.set(key, p);
    return keep ? p.then(copy) : p;
  }
  // a write to the store: what was kept of the files it changed goes, and any read under way is not kept
  const drop = (pred) => { for (const k of [...kept.keys()]) if (pred(k)) { kept.delete(k); holds.delete(k); } };
  const wrote = ({ ids = [], folders = [] }) => {
    writes++;
    drop((k) => ids.some((id) => holds.get(k)?.has(id) || k.split("\0")[1] === id) || folders.some((f) => k.split("\0")[1] === f));
  };
  const sharing = (k) => /^(permissions|publicly|batch|canWrite|access)\0/.test(k);
  const entries = (v) => (Array.isArray(v) ? v.map((f) => f.id) : []);
  const key = (...parts) => parts.join("\0");

  const reads = (fresh) => ({
    all: (id, o = {}) => once(key("all", id, !!o.pictures), () => remote.all(id, o), { fresh, ids: entries }),
    list: (id, accept) => once(key("list", id, accept ?? ""), () => remote.list(id, accept), { fresh, ids: entries }),
    named: (folder, names) => once(key("named", folder, ...names), () => remote.named(folder, names), { fresh, ids: entries }),
    name: (id) => once(key("name", id), () => remote.name(id), { fresh }),
    names: (ids) => once(key("names", ...ids), () => remote.names(ids), { fresh, ids: () => ids }),
    checksum: (id) => once(key("checksum", id), () => remote.checksum(id), { fresh }),
    canWrite: (ids) => once(key("canWrite", ...ids), () => remote.canWrite(ids), { fresh, ids: () => ids }),
    publicly: (id) => once(key("publicly", id), () => remote.publicly(id), { fresh }),
    permissions: (id) => once(key("permissions", id), () => remote.permissions(id), { fresh }),
    batch: (calls) => once(key("batch", ...calls), () => remote.batch(calls), { fresh }),
    // a file's contents: a document's kept for the visit, an image's or another file's asked of the store each time, as the
    // device keeps those (kept_images.js); a download under way with no one following its progress is shared
    file(id, name, onStart, onChunk) {
      if (name && DOCUMENT.test(name)) return once(key("file", id), () => remote.file(id, name, onStart, onChunk), { fresh });
      if (onStart || onChunk) return remote.file(id, name, onStart, onChunk);
      return once(key("download", id), () => remote.file(id, name), { fresh: true, keep: false });
    },
    head: (id, n, signal) => (signal ? remote.head(id, n, signal) : once(key("head", id, n), () => remote.head(id, n), { fresh: true, keep: false })),
  });
  const cached = reads(false), fresh = reads(true);

  // the store's writer for a signed-in user, each write telling this layer what it changed
  function writer(account) {
    const w = remote.writer(account), mine = new Map();
    // a document's contents as written, kept as the store would give them
    const keep = async (id, name, blob) => {
      if (!DOCUMENT.test(name || "") || !(blob instanceof Blob)) return;
      const bytes = await blob.arrayBuffer();
      kept.set(key("file", id), { name, bytes }); holds.set(key("file", id), new Set([id]));
    };
    const named = (id) => { for (const [k, v] of kept) if (k.startsWith("file\0") && k.split("\0")[1] === id) return v.name; return null; };
    return work.counted({
      access: (id) => once(key("access", id), () => w.access(id)),
      async create(parent, name, blob) {
        const r = await w.create(parent, name, blob);
        wrote({ folders: [parent] }); mine.set(r.id, true); await keep(r.id, name, blob);
        return r;
      },
      async folder(parent, name) { const id = await w.folder(parent, name); wrote({ folders: [parent] }); mine.set(id, true); return id; },
      // whether the page made the file never changes, so it is asked once
      async ours(id) { if (!mine.has(id)) mine.set(id, await w.ours(id)); return mine.get(id); },
      async replace(id, blob, o) {
        const name = named(id), r = await w.replace(id, blob, o);
        wrote({ ids: [id] }); await keep(id, name, blob);
        return r;
      },
      async mark(id, properties) { await w.mark(id, properties); wrote({ ids: [id] }); },
      // an item's sharing reaches what it holds, and who may read what: every answer about sharing goes
      async share(id) { await w.share(id); wrote({ ids: [id] }); drop(sharing); },
      async unshare(id, permissionId) { await w.unshare(id, permissionId); wrote({ ids: [id] }); drop(sharing); },
      async trash(id) { await w.trash(id); wrote({ ids: [id] }); },
    }, ["access", "create", "folder", "ours", "replace", "mark", "share", "unshare", "trash"], "store write");
  }

  // What the page tells the layer of this device (both pages, at their start): offline(), whether it works offline now; keeps(),
  // whether an image downloaded is kept (Auto-save images); study(), the study on show; spacing(), the µm between its stacks'
  // slices; stored(), told this device keeps more; throttle(), told the store throttled a download; changed(key), told a kept
  // setting changed
  let device = { offline: () => false, keeps: () => true, study: () => "", spacing: () => null, stored() {}, throttle() {}, changed() {} };
  const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const alone = (bytes) => isVsiAlone(new Uint8Array(bytes));
  const OFFLINE = "This image is not kept on this device, and needs the internet: you are offline.";

  // An image of the store (req/shell/drive/kept-images): the copy kept on this device where it is the file the store holds now
  // (sha: its SHA-256 as a listing gave it, null for none, undefined to ask the store), where trusted (picked from what this device
  // keeps) or offline; else downloaded, and kept while Auto-save images is on. A .vsi kept without its pixels is no copy of the
  // image. {name, bytes, kept} or, for a folder's link, {folder: true, id, name}. path: its folders under the study's link.
  async function image(id, name, { sha, trusted = false, onStart, onChunk, path } = {}) {
    const k = await savedImage(id).then((x) => (x && !alone(x.bytes) ? x : null));
    if (k && !trusted && sha === undefined && !device.offline() && !throttled()) sha = await cached.checksum(id).catch(() => null);
    if (k && (trusted || device.offline() || (sha && sha === (await hex(storedPart(k.bytes)))))) return { ...k, kept: true };
    if (device.offline()) throw Object.assign(new Error(OFFLINE), { offline: true });
    if (throttled()) throw Object.assign(new Error(remote.words.throttling), { throttled: true });
    let f;
    try { f = await remote.file(id, name, onStart, onChunk); } catch (e) { if (e.throttled) device.throttle(); throw e; }
    if (!f.folder && device.keeps() && !alone(f.bytes)) keepImage(id, f.name, f.bytes, { path, study: device.study() }).then(() => device.stored());
    return { ...f, kept: false };
  }
  // A folder's previews file (req/shell/drive/previews), file its entry: the copy kept on this device while the store gives it the same
  // SHA-256, else downloaded and kept; offline, or with no entry to go by (undefined), the copy kept here. null for none.
  const previews = (folder, file) => (file === undefined || device.offline() ? keptPreviews(folder, device.spacing())
    : file ? folderPreviews(folder, file, { spacing: device.spacing(), study: device.study(), throttle: () => device.throttle(), stored: () => device.stored() }) : Promise.resolve(null));

  // The folders' listings kept on this device for working offline (req/shell/drive/offline-listing), the latest KEEP_LISTINGS, each
  // with whether it was read signed in; created in ms, size and sha null where the store gave none
  const LISTINGS = "nor-drive-listings";
  const KEEP_LISTINGS = 50;
  const listings = () => { try { return JSON.parse(localStorage.getItem(LISTINGS)) || {}; } catch { return {}; } };
  const keptListing = (id) => listings()[id]?.items.map((f) => ({ ...f, created: f.created == null ? null : new Date(f.created) })) || null;
  function keepListing(id, all, name) {
    const items = all.map((f) => ({ id: f.id, name: f.name, folder: f.folder, size: f.size, created: f.created ? f.created.getTime() : null, sha: f.sha }));
    const latest = Object.entries({ ...listings(), [id]: { at: Date.now(), name, items, signedIn: remote.signedIn() } }).sort((x, y) => y[1].at - x[1].at).slice(0, KEEP_LISTINGS);
    try { localStorage.setItem(LISTINGS, JSON.stringify(Object.fromEntries(latest))); } catch { /* private mode: lasts for this page only */ }
    device.changed(LISTINGS);
  }
  // A folder's images and subfolders (remote.list), kept on this device as listed (unless keep is false), under the name given, or
  // the one kept; offline, the listing kept, or an Error where none is
  async function list(id, accept, { name, keep = true } = {}) {
    if (device.offline()) {
      const k = keptListing(id);
      if (k) return k;
      throw Object.assign(new Error("This folder is not listed on this device yet: it needs the internet."), { offline: true });
    }
    const all = await cached.list(id, accept);
    if (keep) keepListing(id, all, name ?? listings()[id]?.name);
    return all;
  }

  return {
    ...remote,
    use: (s) => { signIn = s; remote.use(s); },
    ...cached,
    fresh,
    writer,
    list,
    device: (d) => { device = { ...device, ...d }; },
    LISTINGS,
    keptListing,
    image,
    kept: savedImage,
    previews,
  };
})();
