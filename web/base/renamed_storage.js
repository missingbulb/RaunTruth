// What the shell kept on a device under its earlier names, moved to the site's own on the first visit after
// (req/shell/storage/keys-keep-names): run before any other script of the page's, so the browser keys are moved before
// one is read. The caches and the database of files opened from this computer move after, and the page waits for
// renamedStorage.done before it opens any; renamedStorage.record moves the names of the settings a user's remote
// settings file holds. Retired, whole, on 2026-12-30 (#1617).
"use strict";

(() => {
  const OLD = "nor-", NEW = "rauntruth-";
  const SIGN_IN = "google-sign-in";
  const REMOTE_THROTTLED = "drive-throttled-until";
  const REMOTE_LINK = "drive-link";
  const REMOTE_THUMBS = "drive-thumbs";
  const REMOTE_RECENT = "drive-recent";
  const REMOTE_AUTOSAVE = "drive-autosave";
  const KEYS = ["theme", "welcome", SIGN_IN, "study-directory", REMOTE_THROTTLED, "tips-closed", "seen-version",
    "memory-tip-off", "update-bubble-off", "motion", "resources", REMOTE_LINK, REMOTE_THUMBS, REMOTE_RECENT, "connection",
    "actions", "bars-v1", REMOTE_AUTOSAVE, "gt-saved", "unload-python", "local-recent", "recent-tags", "study-index",
    "gt-history", "app-asked", "gt-outbox"];
  const CACHES = ["images-v1", "thumbs-v1", "previews-v1"];
  const HANDLES = { name: "file-handles-v1", store: "files" };
  const named = (/** @type {string} */ k) => (k.startsWith(OLD) && KEYS.includes(k.slice(OLD.length)) ? NEW + k.slice(OLD.length) : k);

  /** @param {Storage} store */
  const moveKeys = (store) => {
    for (const k of KEYS) {
      const v = store.getItem(OLD + k);
      if (v === null) continue;
      if (store.getItem(NEW + k) === null) store.setItem(NEW + k, v);
      store.removeItem(OLD + k);
    }
  };
  try {
    moveKeys(localStorage);
    moveKeys(sessionStorage);
    // the settings this device changed since the remote store last had them, kept with the sign-in by name
    const signedIn = JSON.parse(localStorage.getItem(NEW + SIGN_IN) || "null");
    if (Array.isArray(signedIn?.changed) && signedIn.changed.some((/** @type {string} */ k) => named(k) !== k)) {
      signedIn.changed = signedIn.changed.map(named);
      localStorage.setItem(NEW + SIGN_IN, JSON.stringify(signedIn));
    }
  } catch { /* no storage */ }

  /** @param {Response} r */
  const renamedHeaders = (r) => {
    const headers = new Headers();
    r.headers.forEach((v, k) => headers.set(k.startsWith("x-" + OLD) ? "x-" + NEW + k.slice(2 + OLD.length) : k, v));
    return headers;
  };
  /** @param {Response} r */
  const moved = async (r) => (r.type === "opaque" ? r : new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: renamedHeaders(r) }));
  /** @param {Response} r */
  const oldHeaders = (r) => [...r.headers.keys()].some((k) => k.startsWith("x-" + OLD));

  const moveCaches = async () => {
    if (!self.caches) return;
    const names = await caches.keys();
    for (const c of CACHES) {
      if (!names.includes(OLD + c)) continue;
      const from = await caches.open(OLD + c), to = await caches.open(NEW + c);
      for (const q of await from.keys()) {
        const r = await from.match(q);
        if (r && !(await to.match(q))) await to.put(q, await moved(r));
        await from.delete(q);
      }
      await caches.delete(OLD + c);
    }
    // the site's own copy and the third-party code, kept with headers of the earlier names
    for (const n of names.filter((x) => !CACHES.some((c) => x === OLD + c))) {
      const cache = await caches.open(n);
      for (const q of await cache.keys()) {
        const r = await cache.match(q);
        if (r && r.type !== "opaque" && oldHeaders(r)) await cache.put(q, await moved(r));
      }
    }
  };

  // the database's records copied under their keys, one already there kept, then the earlier database deleted; an
  // earlier one that was never made is not made by looking
  const moveHandles = () => new Promise((done) => {
    if (!self.indexedDB) return done(undefined);
    const q = indexedDB.open(OLD + HANDLES.name);
    q.onupgradeneeded = () => /** @type {IDBTransaction} */ (q.transaction).abort();
    q.onerror = () => done(undefined);
    q.onsuccess = () => {
      const from = q.result, /** @type {[IDBValidKey, unknown][]} */ records = [];
      const read = from.transaction(HANDLES.store).objectStore(HANDLES.store).openCursor();
      read.onerror = () => { from.close(); done(undefined); };
      read.onsuccess = () => {
        const c = read.result;
        if (c) { records.push([c.key, c.value]); c.continue(); return; }
        from.close();
        const o = indexedDB.open(NEW + HANDLES.name, 1);
        o.onupgradeneeded = () => o.result.createObjectStore(HANDLES.store);
        o.onerror = () => done(undefined);
        o.onsuccess = () => {
          const t = o.result.transaction(HANDLES.store, "readwrite"), s = t.objectStore(HANDLES.store);
          for (const [k, v] of records) {
            const add = s.add(v, k);
            add.onerror = (e) => { e.preventDefault(); e.stopPropagation(); };
          }
          t.oncomplete = () => { o.result.close(); const d = indexedDB.deleteDatabase(OLD + HANDLES.name); d.onsuccess = d.onerror = d.onblocked = () => done(undefined); };
          t.onabort = () => { o.result.close(); done(undefined); };
        };
      };
    };
  });

  /** @type {Window & { renamedStorage?: { done: Promise<unknown>, record: (r: Record<string, unknown>) => Record<string, unknown> } }} */ (window).renamedStorage = {
    done: Promise.all([moveCaches().catch((e) => console.warn("caches not renamed:", e)), moveHandles()]),
    // a settings record with each value under the shell's name now, one already there kept
    record: (r) => {
      const out = { ...r };
      for (const [k, v] of Object.entries(r)) if (named(k) !== k) { if (!(named(k) in out)) out[named(k)] = v; delete out[k]; }
      return out;
    },
  };
})();
