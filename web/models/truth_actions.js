// The GT action log: an image's ground truth as an ordered list of GT actions, replayed by the study's pure functions
// (start, run, document, load), undone and redone one at a time. No page, no clock of its own.

import { initial, isKept, lastBase, play, tried } from "./replay.js";
/** @import { Played } from "./replay.js" */
/** @import { ModelDoc } from "./model_file.js" */
/** @import { GtActionsModule, GtRun, GtBaseFrom } from "../study/study_contract.js" */
/** @typedef {{type: string, at: string, by?: string, session?: string, [field: string]: unknown}} GtAction */
/** @typedef {{type: string, at?: string, [field: string]: unknown}} NewAction */
/** @typedef {{site?: string | null, code?: string | null}} RunVersion */
/** @typedef {{key: string, params?: unknown}} AlgorithmRef */
/** @typedef {[string, ...string[]]} SessionLine */
/** @typedef {[number, string, ...unknown[]]} ActionLine */
/** @typedef {[number, "run", string | null, unknown, RunVersion | null, string | null, Record<string, unknown>?]} RunLine */
/** @typedef {[number, "base", string | null, Record<string, unknown>?]} BaseLine */
/** @typedef {SessionLine | ActionLine} HistoryLine */
/** @typedef {{lines: HistoryLine[], snapshots: Record<string, string>}} WrittenHistory */
/** @typedef {{lines: HistoryLine[], snapshots?: Record<string, string>}} LinedHistory */
/** @typedef {{lines?: HistoryLine[], snapshots?: Record<string, string>}} HistoryObject */
/** @typedef {HistoryObject | null | undefined} StoredHistory */
/** @typedef {{readonly [type: string]: readonly string[]}} Columns */
/** @typedef {{readonly skip: string}} Skip */
/**
 * @template {object} M
 * @typedef {GtActionsModule<M, NewAction, Record<string, unknown>>} TruthStudy
 */
/**
 * @template {object} M
 * @typedef {{model: M | null, skipped: Map<number, string>, dead: number}} ReplayState
 */
/** @template T @typedef {T | Promise<T>} Soon at once, or a promise of it */
/**
 * A study whose code runs away from the log, in a sandbox: its functions answer with promises, and the log asks for a
 * whole replay, or a new action tried, at once (play and tried, as replay.js has them)
 * @template {object} M
 * @typedef {{play(from: ReplayState<M>, actions: readonly GtAction[], first: number): Promise<Played<M>>,
 *   tried(model: M, action: NewAction): Promise<Skip | {action: NewAction, model: M}>,
 *   document(model: M): Promise<ModelDoc>, load(doc: Record<string, unknown>): Promise<M>, work?(model: M): Promise<unknown>,
 *   ready(): Promise<unknown>, readonly COLUMNS?: Columns}} AskedStudy
 */
/**
 * What a stored history came to, with its actions' replay where they were replayed, for a log to take with them
 * @template {object} [M=object]
 * @typedef {{replay: "verified" | "none" | "mismatch", actions: GtAction[], error?: string, played?: Played<M>}} CheckResult
 */

export const SHELL_KEYS = ["history", "created", "tagger", "image", "accepted", "base", "study", "work"];

// the version a run action records, {site, code}: the site's version and the study's algorithm code hash, either null where
// the page could not tell. A run from a file written before has none: its label says so, and nothing is guessed.
/**
 * @param {GtAction | null | undefined} a
 * @returns {string}
 */
export const versionLabel = (a) => {
  if (a?.type !== "run") return "";
  const v = /** @type {RunVersion | null | undefined} */ (a.version);
  if (!v || typeof v !== "object") return "version unknown";
  return [v.site ? `site ${v.site}` : "", v.code ? `code ${String(v.code).slice(0, 8)}` : ""].filter(Boolean).join(", ") || "version unknown";
};
/**
 * @param {Record<string, unknown>} doc
 * @returns {Record<string, unknown>}
 */
export const bare = (doc) => Object.fromEntries(Object.entries(doc).filter(([k]) => !SHELL_KEYS.includes(k)));
// the model a base action starts from: the stored file less the shell's keys, keeping the study's `image` block, which save
// completes with the image's name, SHA-256 and source (req/shell/extractions/file), and the `work` done on the model,
// which no file holds outside its history (req/shell/study/model-schema)
/**
 * @param {Record<string, unknown>} doc
 * @returns {Record<string, unknown>}
 */
export const modelOf = (doc) => Object.fromEntries(Object.entries(doc).filter(([k]) => k === "image" || k === "work" || !SHELL_KEYS.includes(k)));

/**
 * @param {unknown} v
 * @returns {string}
 */
export function canonical(v) {
  /** @type {(x: unknown) => unknown} */
  const sort = (x) => {
    if (Array.isArray(x)) return x.map(sort);
    if (x && typeof x === "object") return Object.fromEntries(Object.keys(x).sort().filter((k) => /** @type {Record<string, unknown>} */ (x)[k] !== undefined).map((k) => [k, sort(/** @type {Record<string, unknown>} */ (x)[k])]));
    return x;
  };
  return JSON.stringify(sort(v));
}

/**
 * @param {Record<string, unknown>} doc
 * @returns {Promise<string>}
 */
export async function sha256(doc) {
  const bytes = new TextEncoder().encode(canonical(bare(doc)));
  return [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** @type {(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) => Promise<Uint8Array<ArrayBuffer>>} */
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** @param {Uint8Array} bytes */
const toBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
/** @param {string} text */
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** @param {unknown} value */
const deflated = async (value) => toBase64(await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("deflate")));
/** @type {(text: string) => Promise<unknown>} */
const inflated = async (text) => JSON.parse(new TextDecoder().decode(await through(fromBase64(text), new DecompressionStream("deflate"))));
/** @param {string} text */
const hex = async (text) => [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// A history as it is written is {lines, snapshots} (req/shell/ground-truth/history-file). A session line is [when it
// began, who], who left out where nobody is named; an action is [whole seconds since the line before, type, fields]; a
// run is [seconds, "run", algorithm key, params, version, snapshot, other fields] and a base [seconds, "base",
// snapshot, fields]. An action whose type has columns, the study's (`columns`, by type) or the shell's own, is
// [seconds, type, value, ...], a field that is no column in one object after them. A snapshot is a run's output or a base's model, deflated, under the first 8 hex digits of its
// SHA-256. In memory an action carries `at`, `by` (absent when unknown) and `session` (when its session began); named
// false writes no author. The image's opening is not written.
const OWN = new Set(["at", "type", "by", "session"]);
const SNAPSHOT_HEX = 8;
// the whole second of an ISO time as the page writes one, null for anything else
/** @type {(at: string) => number | null} */
const second = (at) => { const t = Date.parse(at); return Number.isFinite(t) && new Date(t).toISOString() === at ? Math.floor(t / 1000) : null; };
/** @param {number} sec */
const iso = (sec) => new Date(sec * 1000).toISOString();
// an action's time as it is recorded: to the second
/**
 * @param {string} at
 * @returns {string}
 */
export const wholeSecond = (at) => { const sec = second(at); return sec === null ? at : iso(sec); };
// a snapshot as it was read or written last, by the value it holds, so one is deflated once and written as it was
/** @type {WeakMap<object, {key: string, text: string}>} */
const snapshotOf = new WeakMap();
/**
 * @param {object} value
 * @returns {Promise<{key: string, text: string}>}
 */
async function snapshot(value) {
  if (!snapshotOf.has(value)) snapshotOf.set(value, { key: (await hex(canonical(value))).slice(0, SNAPSHOT_HEX), text: await deflated(value) });
  return /** @type {{key: string, text: string}} */ (snapshotOf.get(value));
}
/** @param {unknown} algorithm */
const keyed = (algorithm) => algorithm && typeof algorithm === "object" && typeof /** @type {{key?: unknown}} */ (algorithm).key === "string" && Object.keys(algorithm).every((k) => k === "key" || k === "params");
/** @type {(line: ActionLine, fields: Record<string, unknown>) => ActionLine} */
const withFields = (line, fields) => (Object.keys(fields).length ? [...line, fields] : line);
/** @type {(v: unknown) => v is Record<string, unknown>} */
const plainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
// the shell's own actions, the same in every study: an item approved, by its id, and an area checked for a kind of
// omission or error, [kind, ...box]
/** @type {Columns} */
const STANDARD = { approve: ["id"], unapprove: ["id"] };
const AREA = new Set(["checked", "unchecked"]);

// an action's line. A first value that is an object would read as the line's fields, so such an action keeps its
// fields as one object
/**
 * @param {number} dt
 * @param {string} type
 * @param {Record<string, unknown>} fields
 * @param {Columns | undefined} columns
 * @returns {ActionLine}
 */
function lineOf(dt, type, fields, columns) {
  if (AREA.has(type) && typeof fields.kind === "string" && Array.isArray(fields.box) && fields.box.every((v) => typeof v === "number")) {
    const { kind, box, ...rest } = fields;
    return withFields([dt, type, kind, ...box], rest);
  }
  const cols = STANDARD[type] ?? columns?.[type];
  if (!cols) {
    const { args, ...rest } = fields;
    return Array.isArray(args) && args.length && !Object.keys(rest).length && !plainObject(args[0]) ? [dt, type, ...args] : withFields([dt, type], fields);
  }
  const args = cols.map((c) => fields[c] ?? null);
  if (plainObject(args[0])) return withFields([dt, type], fields);
  const rest = Object.fromEntries(Object.entries(fields).filter(([k]) => !cols.includes(k)));
  if (Object.keys(rest).length) return [dt, type, ...args, rest];
  while (args.length && args.at(-1) === null) args.pop();
  return [dt, type, ...args];
}
// the fields of an action's line; where the type's columns are not known, its values as they are written, as `args`
/**
 * @param {ActionLine} line
 * @param {Columns | undefined} columns
 * @returns {Record<string, unknown>}
 */
function fieldsOf(line, columns) {
  const type = line[1], rest = line.slice(2);
  if (!rest.length) return {};
  if (rest.length === 1 && plainObject(rest[0])) return { ...rest[0] };
  if (AREA.has(type)) {
    const extras = plainObject(rest.at(-1)) ? /** @type {Record<string, unknown>} */ (rest.pop()) : {};
    return { kind: rest[0], box: rest.slice(1), ...extras };
  }
  const cols = STANDARD[type] ?? columns?.[type];
  if (!cols) return { args: rest };
  const extras = rest.length > cols.length && plainObject(rest.at(-1)) ? /** @type {Record<string, unknown>} */ (rest.pop()) : {};
  return { ...Object.fromEntries(cols.map((c, k) => [c, rest[k]]).filter(([, v]) => v !== null && v !== undefined)), ...extras };
}

/**
 * @param {GtAction[]} actions
 * @param {{named?: boolean, columns?: Columns}} [options]
 * @returns {Promise<WrittenHistory>}
 */
export async function writeHistory(actions, { named = true, columns } = {}) {
  const lines = /** @type {HistoryLine[]} */ ([]), snapshots = /** @type {Record<string, string>} */ ({});
  /** @param {unknown} value */
  const kept = async (value) => { if (value === undefined || value === null) return null; const { key, text } = await snapshot(value); snapshots[key] = text; return key; };
  let last = /** @type {{who: string | null, key: string | null, from: string} | null} */ (null), prev = /** @type {number | null} */ (null);
  for (const a of actions) {
    if (a.type === "open") continue;
    const who = (named && a.by) || null, key = a.session ?? null;
    if (!last || last.who !== who || last.key !== key) {
      const from = key ?? a.at, sec = second(from);
      last = { who, key, from }; prev = sec;
      lines.push([sec === null ? from : iso(sec).replace(".000Z", "Z"), ...(who ? [who] : [])]);
    }
    const fields = Object.fromEntries(Object.entries(a).filter(([k, v]) => !OWN.has(k) && v !== undefined));
    const sec = prev === null ? null : second(a.at);
    let dt = 0;
    if (sec === null) { if (a.at !== last.from) fields.at = a.at; } else { dt = sec - /** @type {number} */ (prev); prev = sec; }
    if (a.type === "run") {
      const { algorithm, output, version, ...rest } = fields, plain = keyed(algorithm);
      lines.push(withFields([dt, "run", plain ? /** @type {AlgorithmRef} */ (algorithm).key : null, plain ? /** @type {AlgorithmRef} */ (algorithm).params ?? null : null, version ?? null, await kept(output)],
        plain || algorithm === undefined ? rest : { algorithm, ...rest }));
    } else if (a.type === "base") {
      const { model, ...rest } = fields;
      lines.push(withFields([dt, "base", await kept(model)], rest));
    } else lines.push(lineOf(dt, a.type, fields, columns));
  }
  return { lines, snapshots };
}

// only: the types read, where given, the others' lines passed over unread
/**
 * @param {LinedHistory} history
 * @param {Columns | undefined} columns
 * @param {Set<string>} [only]
 * @returns {Promise<GtAction[]>}
 */
async function readLines({ lines, snapshots = {} }, columns, only) {
  /** @type {Map<string, unknown>} */
  const held = new Map();
  /** @param {string | null} key */
  const value = async (key) => {
    if (key === null || key === undefined) return undefined;
    if (!held.has(key)) {
      if (typeof snapshots[key] !== "string") throw new Error(`the file holds no snapshot ${key}`);
      const v = await inflated(snapshots[key]);
      if (v && typeof v === "object") snapshotOf.set(v, { key, text: snapshots[key] });
      held.set(key, v);
    }
    return held.get(key);
  };
  const out = /** @type {GtAction[]} */ ([]);
  let from = /** @type {string | null} */ (null), who = /** @type {string | null} */ (null), t = /** @type {number | null} */ (null);
  for (const line of lines) {
    if (!Array.isArray(line)) continue;
    if (typeof line[0] === "string") {
      const ms = Date.parse(line[0]);
      from = Number.isFinite(ms) ? new Date(ms).toISOString() : line[0]; who = line[1] ?? null; t = Number.isFinite(ms) ? ms : null;
      continue;
    }
    const [dt, type] = line;
    if (only && !only.has(type)) { if (t !== null) t += dt * 1000; continue; }
    let fields;
    if (type === "run") {
      const [, , key, params, version, snap, rest = {}] = /** @type {RunLine} */ (line), output = await value(snap);
      fields = { ...(key !== null && key !== undefined ? { algorithm: { key, ...(params !== null && params !== undefined ? { params } : {}) } } : {}),
        ...(output !== undefined ? { output } : {}), ...(version ? { version } : {}), ...rest };
    } else if (type === "base") {
      const [, , snap, rest = {}] = /** @type {BaseLine} */ (line), model = await value(snap);
      fields = { ...(model !== undefined ? { model } : {}), ...rest };
    } else fields = fieldsOf(/** @type {ActionLine} */ (line), columns);
    if (t !== null) t += dt * 1000;
    const { at = t !== null ? new Date(t).toISOString() : from, ...others } = fields;
    out.push(/** @type {GtAction} */ ({ ...others, type, at, ...(who ? { by: who } : {}), ...(from !== null ? { session: from } : {}) }));
  }
  return out;
}

// the actions a stored history holds, plain; none for anything but its lines
/**
 * @param {StoredHistory} h
 * @param {{columns?: Columns}} [options]
 * @returns {Promise<GtAction[]>}
 */
export async function readHistory(h, { columns } = {}) {
  return Array.isArray(h?.lines) ? readLines(/** @type {LinedHistory} */ (h), columns) : [];
}

// the areas a stored history checked and unchecked, as its actions, none of its snapshots inflated
/**
 * @param {StoredHistory} h
 * @param {{columns?: Columns}} [options]
 * @returns {Promise<GtAction[]>}
 */
export async function readAreas(h, { columns } = {}) {
  return Array.isArray(h?.lines) ? readLines(/** @type {LinedHistory} */ (h), columns, AREA) : [];
}

// a stored history's lines as they are written now
/** @type {(h: StoredHistory, columns: Columns | undefined) => Promise<HistoryLine[]>} */
const linesOf = async (h, columns) => (await writeHistory(await readHistory(h, { columns }), { columns })).lines;
// Whether history `ours` holds all of history `theirs`, perhaps grown since (req/shell/extractions/save-safe): their
// lines are the first of ours. A history of no line is held by none. columns: the study's, by which an action's line is
// written.
/**
 * @param {StoredHistory} theirs
 * @param {StoredHistory} ours
 * @param {{columns?: Columns}} [options]
 * @returns {Promise<boolean>}
 */
export async function extendsHistory(theirs, ours, { columns } = {}) {
  const a = await linesOf(theirs, columns), b = await linesOf(ours, columns);
  return a.length > 0 && a.length <= b.length && a.every((line, k) => canonical(line) === canonical(b[k]));
}
// who made the last action of a stored history, and when: {by, at}, by null where it names nobody
/**
 * @param {StoredHistory} h
 * @returns {Promise<{by: string | null, at: string | null}>}
 */
export async function lastBy(h) {
  const a = (await readHistory(h)).at(-1);
  return a ? { by: a.by ?? null, at: a.at ?? null } : { by: null, at: null };
}

/** @param {GtAction} a */
const isUser = (a) => a.type !== "open" && a.type !== "run" && a.type !== "base";
// f of v, at once where v is there, once it is where it is promised
/**
 * @template T, R
 * @param {Soon<T>} v
 * @param {(v: T) => Soon<R>} f
 * @returns {Soon<R>}
 */
export const once = (v, f) => (v instanceof Promise ? v.then(f) : f(v));
/**
 * @template {object} M
 * @param {TruthStudy<M> | AskedStudy<M>} study
 * @returns {study is AskedStudy<M>}
 */
const isAsked = (study) => "play" in study;
// these actions on this state, the first of them the history's action of place first
/**
 * @template {object} M
 * @param {TruthStudy<M> | AskedStudy<M>} study
 * @param {ReplayState<M>} from
 * @param {readonly GtAction[]} actions
 * @param {number} first
 * @returns {Soon<Played<M>>}
 */
export const played = (study, from, actions, first) => (isAsked(study) ? study.play(from, actions, first) : play(study, from, actions, first));
/**
 * @template {object} M
 * @param {TruthStudy<M> | AskedStudy<M>} study
 * @param {readonly GtAction[]} actions
 */
const whole = (study, actions) => { const base = lastBase(actions, actions.length); return played(study, initial(), actions.slice(base), base); };

/**
 * @template {object} M
 * @param {TruthStudy<M>} study
 * @param {GtAction[]} actions
 * @param {number} [upto]
 * @returns {{model: M | null, skipped: Map<number, string>, dead: number}}
 */
export function replay(study, actions, upto = actions.length) {
  const base = lastBase(actions, upto);
  return play(study, initial(), actions.slice(base, upto), base).state;
}

// history: a stored history as readHistory takes it, or the actions themselves
/**
 * @template {object} M
 * @param {TruthStudy<M> | AskedStudy<M>} study
 * @param {StoredHistory} history
 * @param {ModelDoc} stored
 * @param {{now?: () => string}} [options]
 * @returns {Promise<CheckResult<M>>}
 */
export async function check(study, history, stored, { now = () => new Date().toISOString() } = {}) {
  // work: what the history says was done on the model, where it replays at all: the stored model holds none of it
  /** @type {(work?: unknown) => GtAction} */
  const asBase = (work) => ({ type: "base", at: now(), model: { ...modelOf(stored), ...(work ? { work } : {}) }, from: { tagger: stored.tagger, created: stored.created } });
  let plain = /** @type {GtAction[]} */ ([]), error, work;
  // its columns are not known before it is in
  if (isAsked(study)) await study.ready();
  try { plain = Array.isArray(history) ? history.slice() : await readHistory(history, { columns: study.COLUMNS }); } catch (e) { error = String(e); }
  if (!plain.length) return error ? { replay: "mismatch", actions: [asBase()], error } : { replay: "none", actions: [asBase()] };
  try {
    const all = await whole(study, plain), { model } = all.state;
    // the stored model is the one its study reads it as
    if (model && await sha256(await study.document(model)) === await sha256(await study.document(await study.load(modelOf(stored))))) return { replay: "verified", actions: plain, played: all };
    if (model && study.work) work = await study.work(model);
  } catch (e) { error = String(e); }
  return { replay: "mismatch", actions: [...plain, asBase(work)], ...(error && { error }) };
}

// a stored document with the work its history says was done on it (req/shell/study/model-schema), for a study that is
// handed the document and not its replay; as it is where the study names no work or the history does not replay to it
/**
 * @template {object} M
 * @template {ModelDoc | null | undefined} D
 * @param {TruthStudy<M> | AskedStudy<M> | null | undefined} study
 * @param {D} doc
 * @returns {Promise<D>}
 */
export async function withWork(study, doc) {
  if (!study?.work || !doc || typeof doc !== "object" || doc.work) return doc;
  const r = await check(study, doc.history, doc);
  return r.played ? { ...doc, work: await study.work(/** @type {M} */ (r.played.state.model)) } : doc;
}

// author(): the email of whoever acts now, null while nobody is signed in. Each change lands whole, once the study has
// made its model: at once for a study here, and for one asked for its answers once they come, the changes asked for
// meanwhile each on the one before it.
/**
 * @template {object} M
 * @param {TruthStudy<M> | AskedStudy<M>} study
 * @param {{now?: () => string, author?: () => string | null}} [options]
 */
export function actionLog(study, { now = () => new Date().toISOString(), author = () => null } = {}) {
  let actions = /** @type {GtAction[]} */ ([]), undone = /** @type {GtAction[]} */ ([]), cur = /** @type {ReplayState<M>} */ (initial()), session = /** @type {string | null} */ (null);
  /** @type {Map<number, ReplayState<M>>} */
  const snaps = new Map();
  // the last change under way, settled either way
  let going = /** @type {Promise<void> | null} */ (null);
  /**
   * @template T
   * @param {() => Soon<T>} change
   * @returns {Soon<T>}
   */
  const inTurn = (change) => {
    const r = going ? going.then(change) : change();
    if (r instanceof Promise) { const mine = r.then(() => {}, () => {}).then(() => { if (going === mine) going = null; }); going = mine; }
    return r;
  };

  // the log as these actions leave it, those undone after them
  /** @param {GtAction[]} list @param {GtAction[]} after @param {Played<M>} p */
  const land = (list, after, { state, kept }) => { actions = list; undone = after; cur = state; for (const [n, s] of kept) snaps.set(n, s); };
  /** @param {GtAction[]} list @param {GtAction[]} after @returns {Soon<void>} */
  const rebuild = (list, after) => {
    const base = lastBase(list, list.length);
    let from = 0;
    for (const k of snaps.keys()) if (k <= list.length && k > from && k > base) from = k;
    const start = /** @type {ReplayState<M>} */ (from ? snaps.get(from) : initial());
    return once(played(study, start, list.slice(from || base), from || base), (p) => land(list, after, p));
  };
  // a snapshot of a state still on the redo list stays valid; one a new action diverges from does not
  /** @param {number} n */
  const diverge = (n) => { for (const k of [...snaps.keys()]) if (k > n) snaps.delete(k); };
  /** @param {GtAction[]} list @param {Played<M>} p */
  const reset = (list, p) => { session = null; snaps.clear(); land(list, [], p); };
  // a new action: by whoever acts now, in the session that began with the first action since the log was last loaded
  /** @type {(a: NewAction & {at: string}) => GtAction} */
  const stamped = (a) => { session ??= a.at; const by = author(); return { ...a, ...(by ? { by } : {}), session }; };
  const clock = () => wholeSecond(now());
  const firstRoot = () => actions.findIndex((a) => a.type === "run" || a.type === "base");
  const lastBaseAt = () => actions.findLastIndex((x) => x.type === "base");
  const floor = () => Math.max(firstRoot(), lastBaseAt());
  const canUndo = () => floor() >= 0 && actions.length - 1 > floor();
  const runnable = () => {
    const rest = actions.filter((a) => a.type !== "open");
    return rest.length === 0 || (rest.length === 1 && rest[0].type === "base" && /** @type {GtBaseFrom | undefined} */ (rest[0].from)?.blank === true);
  };

  return {
    get actions() { return actions.slice(); },
    get undone() { return undone.slice(); },
    get model() { return cur.model; },
    get skipped() { return new Map(cur.skipped); },
    get dead() { return cur.dead; },
    get floor() { return floor(); },
    get count() { return actions.filter((a, i) => isUser(a) && i > cur.dead).length; },
    get canUndo() { return canUndo(); },
    get canRedo() { return undone.length > 0; },
    // settled once no change is under way; null where none is
    get going() { return going; },
    /**
     * @param {Record<string, unknown>} image
     * @param {string} studyId
     */
    open(image, studyId) { reset([], { state: initial(), kept: [] }); actions = [stamped({ type: "open", at: clock(), image, study: studyId })]; },
    // whether a run may land (req/shell/ground-truth/run-first): only as the image's first action, past its opening and the
    // study's empty model with nothing marked on it, which the run takes the place of
    get runnable() { return runnable(); },
    /** @param {GtRun} run @returns {Soon<void>} */
    ran({ algorithm, output, version }) {
      return inTurn(() => {
        if (!runnable()) throw new Error("a run lands only as the image's first action");
        const entry = stamped({ type: "run", at: clock(), algorithm, output, ...(version ? { version } : {}) });
        const under = actions.at(-1)?.type === "base" ? actions.slice(0, -1) : actions;
        return once(played(study, initial(), [entry], under.length), (p) => { diverge(under.length); land([...under, entry], [], p); });
      });
    },
    /**
     * @param {NewAction} action
     * @returns {Soon<{skip: string} | {model: M}>}
     */
    act(action) {
      return inTurn(() => {
        if (cur.model === null) throw new Error("a GT action needs a run or a base first");
        if (action.at !== undefined && typeof action.at !== "string") throw new Error("a GT action's `at` is its time: name a place otherwise");
        const at = action.at ?? clock();
        return once(isAsked(study) ? study.tried(cur.model, action) : tried(study, cur.model, action), (r) => {
          if ("skip" in r) return { skip: r.skip };
          const a = stamped({ ...r.action, at }), n = actions.length + 1, state = { ...cur, model: r.model };
          diverge(actions.length);
          land([...actions, a], [], { state, kept: isKept(a, n) ? [[n, state]] : [] });
          return { model: r.model };
        });
      });
    },
    /** @returns {Soon<GtAction | null>} */
    undo() {
      return inTurn(() => {
        if (!canUndo()) return null;
        const a = /** @type {GtAction} */ (actions.at(-1));
        return once(rebuild(actions.slice(0, -1), [a, ...undone]), () => a);
      });
    },
    /** @returns {Soon<GtAction | null>} */
    redo() {
      return inTurn(() => {
        const [a, ...after] = undone, n = actions.length;
        return a ? once(played(study, cur, [a], n), (p) => { land([...actions, a], after, p); return a; }) : null;
      });
    },
    /** @param {number} n @returns {Soon<void>} */
    goto(n) {
      return inTurn(() => {
        if (floor() < 0) return;
        const all = actions.concat(undone), k = Math.min(Math.max(n, floor() + 1), all.length);
        return rebuild(all.slice(0, k), all.slice(k));
      });
    },
    /** @returns {Soon<void>} */
    clear() {
      return inTurn(() => {
        const root = actions.findLast((a) => a.type === "run" || a.type === "base"), list = actions.filter((a, i) => i === 0 && a.type === "open").concat(root ?? []);
        return once(whole(study, list), (p) => reset(list, p));
      });
    },
    // these actions in place of the log's; had: their replay, where it is in hand
    /** @param {GtAction[]} list @param {Played<M>} [had] @returns {Soon<void>} */
    load(list, had) { return inTurn(() => { const own = list.slice(); return once(had ?? whole(study, own), (p) => reset(own, p)); }); },
  };
}
