// The browser's IndexedDB, as the page's log keeps itself there (web/base/client_log.js): for every page test, the
// log's databases are kept in the page's memory, so the log's writes cost a test none of the browser's storage. Each
// page starts with an empty log and forgets it on leaving; every other database of the page's is the browser's own. A
// test of what the log keeps across visits or tabs asks for the browser's storage on its device:
//   w.device().keepsItsLog()     the log in the browser's IndexedDB, as the live site keeps it
// Answers come at once, after what runs now, so a write costs the page no turn of its own; a transaction completes once
// something waits for it and no request of its is left; what is stored or read is a copy.
export const LOG_PREFIX = "rauntruth-log-";

export async function fakeLogStorage(ctx) {
  await ctx.addInitScript((prefix) => {
    const real = globalThis.indexedDB;
    if (!real) return;
    const later = (fn) => queueMicrotask(fn);
    /** @type {Map<string, Map<string, { keyPath: string | string[] | undefined, rows: Map<string, { key: unknown, value: unknown }> }>>} */
    const dbs = new Map();
    const id = (key) => JSON.stringify(key);
    const fire = (target, type) => {
      const e = new Event(type);
      target.dispatchEvent(e);
      target["on" + type]?.(e);
    };
    const request = (tx, work) => {
      const r = Object.assign(new EventTarget(), { result: undefined, error: null, readyState: "pending", transaction: tx });
      tx.waiting++;
      later(() => {
        try { r.result = work(); r.readyState = "done"; fire(r, "success"); } catch (e) { r.error = e; r.readyState = "done"; fire(r, "error"); }
        tx.waiting--;
        tx.settle();
      });
      return r;
    };
    const transaction = (stores, names) => {
      // complete once someone waits for it and no request of its is left
      const tx = Object.assign(new EventTarget(), { error: null, waiting: 0, ended: false, heard: false,
        settle() { if (tx.heard && !tx.ended && !tx.waiting) later(() => { if (!tx.ended && !tx.waiting) { tx.ended = true; fire(tx, "complete"); } }); } });
      const listen = tx.addEventListener.bind(tx);
      tx.addEventListener = (type, ...a) => { listen(type, ...a); if (type === "complete") { tx.heard = true; tx.settle(); } };
      tx.objectStore = (name) => {
        if (!names.includes(name) || !stores.has(name)) throw new DOMException(`no object store ${name} in this transaction`, "NotFoundError");
        const s = stores.get(name);
        const keyOf = (value, key) => {
          if (key !== undefined) return key;
          return Array.isArray(s.keyPath) ? s.keyPath.map((k) => value[k]) : value[s.keyPath];
        };
        const sorted = () => [...s.rows.values()].sort((a, b) => real.cmp(a.key, b.key));
        return {
          put: (value, key) => request(tx, () => { const k = keyOf(value, key); s.rows.set(id(k), { key: k, value: structuredClone(value) }); return k; }),
          get: (key) => request(tx, () => structuredClone(s.rows.get(id(key))?.value)),
          getAll: (range) => request(tx, () => sorted().filter((r) => !range || range.includes(r.key)).map((r) => structuredClone(r.value))),
          delete: (key) => request(tx, () => { s.rows.delete(id(key)); }),
          clear: () => request(tx, () => { s.rows.clear(); }),
        };
      };
      return tx;
    };
    // on the prototype, beneath what a test patches there after it
    const proto = IDBFactory.prototype, open = proto.open, remove = proto.deleteDatabase;
    proto.open = function (name, version) {
      if (!String(name).startsWith(prefix) || globalThis.__logKeptInTheBrowser) return open.call(this, name, version);
      const r = Object.assign(new EventTarget(), { result: undefined, error: null, readyState: "pending" });
      later(() => {
        const made = !dbs.has(name);
        if (made) dbs.set(name, new Map());
        const stores = dbs.get(name);
        r.result = {
          name, version: 1, get objectStoreNames() { return Object.assign([...stores.keys()], { contains: (n) => stores.has(n) }); },
          createObjectStore: (store, { keyPath } = {}) => { stores.set(store, { keyPath, rows: new Map() }); },
          transaction: (names) => transaction(stores, [names].flat()),
          close() {},
        };
        r.readyState = "done";
        if (made) fire(r, "upgradeneeded");
        fire(r, "success");
      });
      return r;
    };
    proto.deleteDatabase = function (name) {
      if (!String(name).startsWith(prefix) || globalThis.__logKeptInTheBrowser) return remove.call(this, name);
      dbs.delete(name);
      const r = Object.assign(new EventTarget(), { result: undefined, error: null, readyState: "pending" });
      later(() => { r.readyState = "done"; fire(r, "success"); });
      return r;
    };
  }, LOG_PREFIX);
}

// the device's log in the browser's IndexedDB, for a test of what it keeps across visits and tabs
export const logKeptInTheBrowser = (ctx) => ctx.addInitScript(() => { globalThis.__logKeptInTheBrowser = true; });
