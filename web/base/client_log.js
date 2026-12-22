// The page's log on this device (req/shell/report/action-log): what the user did, by code, the errors the page met, in full,
// and how often each thing was done. Each page keeps its own (the Study page's, Study Setup's), the same code over a
// database of its own; nothing leaves the device but what the user copies, downloads or sends in a problem report.
//
// A record, short-keyed: {q, t, s, c, v?, n?, t2?}: q its number in the session, t ms since the session began, s the scope
// ("sh" the shell, "st" the study on show), c its code, v one value the code allows, n how many times it ran in a row and
// t2 when it last did. Each page load is a session, its records chunked under [session, index], so two tabs never write
// into one another's. An error is kept once per fingerprint, in full, with the records before it; a repeat counts.
// The counts are one record, every code's total, over the device's life and by week.
// Records map onto the OpenTelemetry log data model (the session's head its resource, c its event name, q its sequence)
// for an uploader to read with readSince; none is built.
import { describeError } from "./error_capture.js";
import { random } from "./random.js";

export const LOG_PAGES = /** @type {const} */ (["study", "setup"]);
/** @typedef {typeof LOG_PAGES[number]} LogPage */
export const dbName = (/** @type {LogPage} */ page) => `rauntruth-log-${page}`;
// what one page's log may take on the device, how long it keeps a record, and how many distinct errors
export const BUDGET = 256 * 1024;
export const KEEP_DAYS = 21;
export const MAX_ERRORS = 50;
// the records an error keeps of what came before it
export const BEFORE = 30;
const CHUNK = 16 * 1024;
// new errors kept in full a minute, beyond which they are only counted
const STORM = 10;
const WEEKS = 8;
const DAY = 24 * 3600 * 1000;

/** @typedef {"sh" | "st"} Scope */
/** @typedef {{ q: number, t: number, s: Scope, c: string, v?: string | number, n?: number, t2?: number }} LogRecord */
/** @typedef {{ session: string, page: LogPage, at: number, version: string, browser: string }} SessionHead */
/** @typedef {{ s: string, i: number, head: SessionHead, recs: LogRecord[], end: number }} Chunk */
/**
 * @typedef {{ fp: string, session: string, at: number, last: number, n: number, s: Scope, src: string, type: string, msg: string,
 *   stack: string, cause: string[], study?: string, before: LogRecord[], head: SessionHead }} ErrorEntry
 */
/** @typedef {{ life: { [code: string]: number }, weeks: { [week: string]: { [code: string]: number } } }} Usage */

// a week's name, ISO: 2026-W51
export function isoWeek(/** @type {number} */ ms) {
  const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear(), w = Math.ceil(((+d - Date.UTC(y, 0, 1)) / DAY + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}
const sizeOf = (/** @type {unknown} */ x) => JSON.stringify(x).length;
const req = (/** @type {IDBRequest} */ r) => new Promise((ok, bad) => {
  r.addEventListener("success", () => ok(r.result), { once: true });
  r.addEventListener("error", () => bad(r.error), { once: true });
});
const done = (/** @type {IDBTransaction} */ tx) => new Promise((ok, bad) => {
  tx.addEventListener("complete", () => ok(undefined), { once: true });
  tx.addEventListener("error", () => bad(tx.error), { once: true });
  tx.addEventListener("abort", () => bad(tx.error), { once: true });
});

// A write's steps, each request or promise they yield answered where it settles: a request in its own event, where its
// transaction still takes writes. After an await it may not: Firefox's window.open runs events, a read's among them, before the
// promises they settle.
/** @param {() => Generator<IDBRequest | Promise<unknown>, void, any>} steps @returns {Promise<void>} */ // types: each yield is cast to what it asked for
const inEvents = (steps) => new Promise((ok, bad) => {
  const run = steps();
  /** @param {() => IteratorResult<IDBRequest | Promise<unknown>, void>} go */
  const step = (go) => {
    try {
      const { value: r, done } = go();
      if (done || !r) return ok();
      if (r instanceof Promise) return void r.then((v) => step(() => run.next(v)), (e) => step(() => run.throw(e)));
      r.addEventListener("success", () => step(() => run.next(r.result)), { once: true });
      r.addEventListener("error", () => step(() => run.throw(r.error)), { once: true });
    } catch (e) { bad(e); }
  };
  step(() => run.next());
});

/** @param {IDBFactory} idb @param {string} name @returns {Promise<IDBDatabase>} */
function openDb(idb, name) {
  const r = idb.open(name, 1);
  r.onupgradeneeded = () => {
    const db = r.result;
    db.createObjectStore("chunks", { keyPath: ["s", "i"] });
    db.createObjectStore("errors", { keyPath: "fp" });
    db.createObjectStore("meta");
  };
  return /** @type {Promise<IDBDatabase>} */ (req(r));
}

/**
 * page: whose log; codes: the shell's codes, {code: text}, {store} in their words the remote store's short name, store;
 * version: the site's; track: counts a write as the page's work
 * @param {{ page: LogPage, codes: { [code: string]: string }, store?: string, version?: string, browser?: string, idb?: IDBFactory | null,
 *   now?: () => number, track?: <T>(p: Promise<T>) => Promise<T>, locks?: LockManager | null }} o
 */
export function clientLog({ page, codes: given, store = "", version = "", browser = "", idb = globalThis.indexedDB ?? null, now = Date.now,
  track = (p) => p, locks = globalThis.navigator?.locks ?? null }) {
  const codes = Object.fromEntries(Object.entries(given).map(([c, t]) => [c, t.replaceAll("{store}", store)]));
  const start = now();
  /** @type {SessionHead} */
  const head = { session: random().toString(36).slice(2, 10) + start.toString(36), page, at: start, version, browser };
  /** @type {LogRecord[]} */
  let recs = [];
  let index = 0, q = 0, chunkStart = 0, dirty = false, due = false, refused = false;
  // the earlier sessions' last records, newest session last, read once at the start
  /** @type {{ head: SessionHead, recs: LogRecord[] }[]} */
  let past = [];
  /** @type {Map<string, ErrorEntry>} */
  const errors = new Map();
  /** @type {Map<string, number>} */
  const errorAdds = new Map();
  /** @type {{ [code: string]: number }} */
  let counted = {};
  /** @type {Usage} */
  let usage = { life: {}, weeks: {} };
  let reported = 0, stormMinute = 0, stormN = 0, /** @type {Map<string, number>} */ sizes = new Map();
  /** @type {Set<() => void>} */
  const listeners = new Set();
  /** @type {{ [code: string]: string }} */
  let studyCodes = {}, study = "";

  /** @type {Promise<IDBDatabase | null>} */
  const db = idb ? openDb(idb, dbName(page)).catch(() => null) : Promise.resolve(null);
  // at the start: what is past its days or the budget goes, oldest first, under a lock so two tabs do not prune at once
  const ready = track(db.then(async (d) => {
    if (!d) return;
    const prune = async () => {
      const tx = d.transaction(["chunks", "errors", "meta"], "readwrite"), ch = tx.objectStore("chunks"), er = tx.objectStore("errors");
      const chunks = /** @type {Chunk[]} */ (await req(ch.getAll())), errs = /** @type {ErrorEntry[]} */ (await req(er.getAll()));
      const old = now() - KEEP_DAYS * DAY;
      /** @type {{ at: number, size: number, del: () => unknown, chunk?: Chunk, error?: ErrorEntry }[]} */
      const items = [...chunks.map((c) => ({ at: c.end, size: sizeOf(c), del: () => ch.delete([c.s, c.i]), chunk: c })),
        ...errs.map((e) => ({ at: e.last, size: sizeOf(e), del: () => er.delete(e.fp), error: e }))].sort((a, b) => a.at - b.at);
      let total = items.reduce((a, x) => a + x.size, 0), nErr = errs.length;
      const kept = [];
      for (const x of items) {
        if (x.at < old || total > BUDGET || (x.error && nErr > MAX_ERRORS)) { x.del(); total -= x.size; if (x.error) nErr--; } else kept.push(x);
      }
      usage = /** @type {Usage} */ (await req(tx.objectStore("meta").get("usage"))) || usage;
      reported = /** @type {number} */ (await req(tx.objectStore("meta").get("reported"))) || 0;
      await done(tx);
      for (const x of kept) if (x.chunk) sizes.set(`${x.chunk.s}/${x.chunk.i}`, x.size); else if (x.error) { sizes.set(`e/${x.error.fp}`, x.size); errors.set(x.error.fp, x.error); }
      /** @type {Map<string, { head: SessionHead, recs: LogRecord[] }>} */
      const sessions = new Map();
      for (const x of kept) if (x.chunk && x.chunk.s !== head.session) { const s = sessions.get(x.chunk.s) || { head: x.chunk.head, recs: [] }; s.recs.push(...x.chunk.recs); sessions.set(x.chunk.s, s); }
      past = [...sessions.values()].sort((a, b) => a.head.at - b.head.at);
      for (const s of past) { s.recs.sort((a, b) => a.q - b.q); s.recs = s.recs.slice(-BEFORE); }
    };
    try { await (locks ? locks.request(dbName(page), prune) : prune()); } catch (e) { console.warn("the log could not be pruned:", e); }
    tell();
  }));

  const tell = () => { for (const f of listeners) f(); };
  // written once what runs now has run, so the records one turn adds are one write
  const later = () => {
    dirty = true;
    if (!due && !refused) { due = true; track(Promise.resolve().then(() => flush())); }
  };
  const countCode = (/** @type {string} */ key) => { counted[key] = (counted[key] || 0) + 1; };
  const keyOf = (/** @type {Scope} */ s, /** @type {string} */ c) => (s === "st" ? `st:${study}:${c}` : c);
  function known(/** @type {Scope} */ s, /** @type {string} */ c) {
    if (s === "sh" ? c in codes : c in studyCodes) return true;
    countCode("log.rejected");
    console.warn(`a log code no one declared: ${s} ${c}`);
    return false;
  }

  // a record, run together with the last where it says the same again
  /**
   * @param {string} c
   * @param {string | number} [v]
   * @param {Scope} [s]
   */
  function add(c, v, s = "sh") {
    if (!known(s, c)) return;
    countCode(keyOf(s, c));
    const t = now() - start, last = recs.at(-1);
    if (last && last.s === s && last.c === c && last.v === v) { last.n = (last.n || 1) + 1; last.t2 = t; }
    else recs.push(v === undefined ? { q: ++q, t, s, c } : { q: ++q, t, s, c, v: typeof v === "string" ? v.slice(0, 80) : v });
    later();
  }
  // a code counted, never written to the log: what happens too often to tell one by one
  /** @param {string} c @param {Scope} [s] */
  function count(c, s = "sh") { if (known(s, c)) { countCode(keyOf(s, c)); later(); } }

  // an error, anything thrown or a record error_capture made: src where it was met (page, worker, python, sw, resource, csp, status)
  /**
   * @param {unknown} thrown
   * @param {{ src: string, s?: Scope, described?: ReturnType<typeof describeError> }} o
   */
  function error(thrown, { src, s = "sh", described }) {
    const d = described || describeError(thrown);
    const t = now(), fp = `${src}:${d.fp}`;
    countCode("error");
    const had = errors.get(fp);
    if (had) { had.n++; had.last = t; }
    else {
      const minute = Math.floor(t / 60000);
      if (minute !== stormMinute) { stormMinute = minute; stormN = 0; }
      if (++stormN > STORM) { countCode("error.storm"); later(); return; }
      errors.set(fp, { fp, session: head.session, at: t, last: t, n: 1, s, src, type: d.type, msg: d.msg, stack: d.stack, cause: d.cause,
        ...(study ? { study } : {}), before: recs.slice(-BEFORE).map((r) => ({ ...r })), head });
    }
    errorAdds.set(fp, (errorAdds.get(fp) || 0) + 1);
    const last = recs.at(-1);
    if (last && last.c === "error" && last.v === fp) { last.n = (last.n || 1) + 1; last.t2 = t - start; }
    else recs.push({ q: ++q, t: t - start, s, c: "error", v: fp });
    dirty = true;
    flush();
    tell();
  }

  // what waits is written: this session's chunk, the errors met, the counts; a chunk grown past its size starts the next
  async function flush() {
    due = false;
    if (!dirty) return;
    dirty = false;
    const d = await db;
    if (!d) return;
    const chunk = /** @type {Chunk} */ ({ s: head.session, i: index, head, recs: recs.slice(chunkStart), end: now() });
    const adds = new Map(errorAdds); errorAdds.clear();
    const delta = counted; counted = {};
    const fresh = sizeOf(chunk) > CHUNK;
    if (fresh) { index++; chunkStart = recs.length; }
    await track(inEvents(function* () {
      try {
        const tx = d.transaction(["chunks", "errors", "meta"], "readwrite");
        tx.objectStore("chunks").put(chunk);
        sizes.set(`${chunk.s}/${chunk.i}`, sizeOf(chunk));
        const er = tx.objectStore("errors");
        for (const [fp, n] of adds) {
          const mine = errors.get(fp);
          if (!mine) continue;
          const kept = /** @type {ErrorEntry | undefined} */ (yield er.get(fp));
          // another tab's first occurrence stays the one kept; this tab's repeats add to it
          const e = kept ? { ...kept, n: kept.n + n, last: Math.max(kept.last, mine.last) } : { ...mine, n: mine.n };
          er.put(e); errors.set(fp, e); sizes.set(`e/${fp}`, sizeOf(e));
        }
        const meta = tx.objectStore("meta");
        const u = /** @type {Usage} */ (yield meta.get("usage")) || { life: {}, weeks: {} }, week = isoWeek(now());
        const wk = (u.weeks[week] ||= {});
        for (const [k, n] of Object.entries(delta)) { u.life[k] = (u.life[k] || 0) + n; wk[k] = (wk[k] || 0) + n; }
        for (const w of Object.keys(u.weeks).sort().slice(0, -WEEKS)) delete u.weeks[w];
        meta.put(u, "usage"); usage = u;
        // past the budget or the errors' number mid-session: the oldest chunks and errors go, never the chunk being written
        let total = [...sizes.values()].reduce((a, b) => a + b, 0) + sizeOf(u);
        if (total > BUDGET || errors.size > MAX_ERRORS) {
          const ch = tx.objectStore("chunks"), chunks = /** @type {Chunk[]} */ (yield ch.getAll()).filter((c) => !(c.s === head.session && c.i >= index - 1));
          /** @type {{ at: number, key: string, del: () => unknown, fp?: string }[]} */
          const items = [...chunks.map((c) => ({ at: c.end, key: `${c.s}/${c.i}`, del: () => ch.delete([c.s, c.i]) })),
            ...[...errors.values()].map((e) => ({ at: e.last, key: `e/${e.fp}`, del: () => er.delete(e.fp), fp: e.fp }))].sort((a, b) => a.at - b.at);
          for (const x of items) {
            if (total <= BUDGET && (!x.fp || errors.size <= MAX_ERRORS)) continue;
            x.del(); total -= sizes.get(x.key) || 0; sizes.delete(x.key);
            if (x.fp) errors.delete(x.fp);
          }
        }
        yield done(tx);
      } catch (e) {
        // the device would not keep it: the next record's write tries again with what is left; the warning, which the
        // page may log, is not that record, or a device refusing every write would be asked again without end
        refused = true;
        try { console.warn("the log could not be written:", e); } finally { refused = false; }
      }
    }));
  }
  if (globalThis.document) document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });

  // a record as a line a person reads: its time, its words, how often
  /** @param {LogRecord} r @param {SessionHead} h */
  function line(r, h) {
    const at = new Date(h.at + r.t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const words = r.c === "error" ? `An error (${String(r.v).split(":")[0]}): ${errors.get(String(r.v))?.msg.split("\n")[0].slice(0, 120) ?? ""}`
      : (r.s === "st" ? studyCodes[r.c] ?? r.c : codes[r.c] ?? r.c).replace("{v}", r.v === undefined ? "" : String(r.v));
    return `${at} ${r.s === "st" ? "[study] " : ""}${words}${r.n ? ` (×${r.n})` : ""}`;
  }
  // the errors kept, newest last
  const errorList = () => [...errors.values()].sort((a, b) => a.last - b.last);
  // the counts, those not yet written with them
  function usageNow() {
    const u = /** @type {Usage} */ (JSON.parse(JSON.stringify(usage)));
    const week = (u.weeks[isoWeek(now())] ||= {});
    for (const [k, n] of Object.entries(counted)) { u.life[k] = (u.life[k] || 0) + n; week[k] = (week[k] || 0) + n; }
    return u;
  }
  const visitLine = (/** @type {SessionHead} */ h) => `— an earlier visit, ${new Date(h.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, version ${h.version || "unknown"} —`;

  return {
    head, ready,
    add, count, error, flush,
    // the codes of the study on show, {code: text}, as its study.json declares them; its id names its counts
    /** @param {string} id @param {{ [code: string]: string }} [declared] */
    study(id, declared = {}) { study = id; studyCodes = { ...declared }; },
    // the study's own log, bound to its scope
    forStudy: () => Object.freeze({ log: (/** @type {string} */ c, /** @type {string | number} */ v) => add(c, v, "st"), count: (/** @type {string} */ c) => count(c, "st") }),
    // the last n records as lines, this session's last; an earlier session's, newest first, fill what it lacks, each headed
    /** @param {number} n */
    lines(n) {
      const out = recs.slice(-n).map((r) => line(r, head));
      for (let i = past.length - 1; i >= 0 && out.length < n; i--) {
        const s = past[i], take = s.recs.slice(-(n - out.length - 1)).map((r) => line(r, s.head));
        if (!take.length) break;
        out.unshift(visitLine(s.head), ...take);
      }
      return out.slice(-n);
    },
    // the errors kept, newest last
    errors: errorList,
    // an error's own lines: what it was, its stack and causes, how often, and the records before it
    /** @param {ErrorEntry} e @param {{ before?: number }} [o] */
    errorText(e, { before = BEFORE } = {}) {
      return [`${e.type}: ${e.msg}`, `Where: ${e.src}${e.s === "st" ? `, the study${e.study ? ` ${e.study}` : ""}` : ""}; ${e.n} time(s), first ${new Date(e.at).toISOString()}, last ${new Date(e.last).toISOString()}; version ${e.head.version || "unknown"}`,
        ...(before ? ["Before it:", ...e.before.slice(-before).map((r) => "  " + line(r, e.head))] : []),
        // a stack that opens by repeating the message, as V8's does, gives its frames alone
        e.stack.startsWith(`${e.type}:`) ? e.stack.split("\n").slice(1).join("\n") : e.stack, ...e.cause.map((c) => `Caused by: ${c}`)].filter(Boolean).join("\n");
    },
    // whether an error came since the last report, which the report's icon marks
    unreported: () => [...errors.values()].some((e) => e.last > reported),
    async markReported() {
      reported = now(); tell();
      const d = await db;
      if (d) await track((async () => { const tx = d.transaction("meta", "readwrite"); tx.objectStore("meta").put(reported, "reported"); await done(tx); })()).catch(() => {});
    },
    /** @param {() => void} fn */
    onChange(fn) { listeners.add(fn); },
    // what the log takes on the device now
    bytes: () => [...sizes.values()].reduce((a, b) => a + b, 0) + sizeOf(usage),
    usage: usageNow,
    // everything kept, one JSON object a line: each session's head then its records, the errors, the counts
    async dump() {
      await flush();
      const d = await db, out = [];
      /** @type {Chunk[]} */
      let chunks = [{ s: head.session, i: 0, head, recs, end: now() }];
      if (d) {
        const tx = d.transaction(["chunks"], "readonly");
        chunks = /** @type {Chunk[]} */ (await req(tx.objectStore("chunks").getAll()));
      }
      /** @type {Map<string, Chunk[]>} */
      const by = new Map();
      for (const c of chunks) by.set(c.s, [...(by.get(c.s) || []), c]);
      for (const cs of [...by.values()].sort((a, b) => a[0].head.at - b[0].head.at)) {
        out.push(JSON.stringify({ session: cs[0].head }));
        for (const c of cs.sort((a, b) => a.i - b.i)) for (const r of c.recs) out.push(JSON.stringify(r));
      }
      for (const e of errorList()) out.push(JSON.stringify({ error: e }));
      out.push(JSON.stringify({ usage: usageNow(), codes, studyCodes }));
      return out.join("\n") + "\n";
    },
    // every visit the device keeps, whole, the newest first, each one's records as lines, the newest first
    async visits() {
      await flush();
      const d = await db;
      /** @type {Chunk[]} */
      const chunks = d ? /** @type {Chunk[]} */ (await req(d.transaction(["chunks"], "readonly").objectStore("chunks").getAll())) : [{ s: head.session, i: 0, head, recs, end: now() }];
      /** @type {Map<string, { head: SessionHead, recs: LogRecord[] }>} */
      const by = new Map();
      for (const c of chunks) { const s = by.get(c.s) || { head: c.head, recs: [] }; s.recs.push(...c.recs); by.set(c.s, s); }
      if (!by.has(head.session)) by.set(head.session, { head, recs: [...recs] });
      return [...by.values()].sort((a, b) => b.head.at - a.head.at)
        .map((s) => ({ head: s.head, lines: s.recs.sort((a, b) => b.q - a.q).map((r) => ({ q: r.q, s: r.s, c: r.c, text: line(r, s.head) })) }));
    },
    // the counts as rows: each code in its words without its value, a study's named with it, the most done first
    usageRows() {
      const u = usageNow(), week = u.weeks[isoWeek(now())] || {};
      /** @type {{ [code: string]: number }} */
      const eight = {};
      for (const w of Object.values(u.weeks)) for (const [k, n] of Object.entries(w)) eight[k] = (eight[k] || 0) + n;
      const bare = (/** @type {string} */ t) => t.replace(/[:\s]*\{v\}/, "").trim();
      const label = (/** @type {string} */ k) => {
        const st = k.match(/^st:([^:]*):(.*)$/);
        if (st) return `${st[1]}: ${st[1] === study && studyCodes[st[2]] ? bare(studyCodes[st[2]]) : st[2]}`;
        return codes[k] ? bare(codes[k]) : k;
      };
      return Object.entries(u.life).map(([k, life]) => ({ code: k, label: label(k), week: week[k] || 0, weeks: eight[k] || 0, life }))
        .sort((a, b) => b.life - a.life || a.label.localeCompare(b.label));
    },
    // the records of a session after the q given, for an uploader to resume from
    /** @param {string} session @param {number} after */
    async readSince(session, after) {
      await flush();
      const d = await db;
      if (!d) return session === head.session ? recs.filter((r) => r.q > after) : [];
      const tx = d.transaction(["chunks"], "readonly");
      const chunks = /** @type {Chunk[]} */ (await req(tx.objectStore("chunks").getAll(IDBKeyRange.bound([session, 0], [session, Infinity]))));
      return chunks.flatMap((c) => c.recs).filter((r) => r.q > after).sort((a, b) => a.q - b.q);
    },
    // everything forgotten, this session's records too
    async clear() {
      recs = []; chunkStart = 0; index++; past = []; errors.clear(); errorAdds.clear(); counted = {}; usage = { life: {}, weeks: {} }; sizes = new Map(); reported = 0; dirty = false;
      const d = await db;
      if (d) await track((async () => {
        const tx = d.transaction(["chunks", "errors", "meta"], "readwrite");
        for (const s of ["chunks", "errors", "meta"]) tx.objectStore(s).clear();
        await done(tx);
      })()).catch((e) => console.warn("the log could not be cleared:", e));
      tell();
    },
  };
}
/** @typedef {ReturnType<typeof clientLog>} ClientLog */
