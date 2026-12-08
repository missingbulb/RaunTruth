// The GT action log: an image's ground truth as an ordered list of GT actions, replayed by the study's pure functions
// (start, run, document, load), undone and redone one at a time. No page, no clock of its own.

// a history as it is written (req/shell/ground-truth/history-file); one of the format before it is still read
export const HISTORY_FORMAT = "rauntruth-gt-history/2";
const HISTORY_V1 = "rauntruth-gt-history/1";
// whom an action is by when nobody was signed in, or the file names nobody
export const UNKNOWN = "unknown";
export const SHELL_KEYS = ["history", "created", "tagger", "image", "accepted", "base"];

// the version a run action records, {site, code}: the site's version and the study's algorithm code hash, either null where
// the page could not tell. A run from a file written before has none: its label says so, and nothing is guessed.
export const versionLabel = (a) => {
  if (a?.type !== "run") return "";
  const v = a.version;
  if (!v || typeof v !== "object") return "version unknown";
  return [v.site ? `site ${v.site}` : "", v.code ? `code ${String(v.code).slice(0, 8)}` : ""].filter(Boolean).join(", ") || "version unknown";
};
export const bare = (doc) => Object.fromEntries(Object.entries(doc).filter(([k]) => !SHELL_KEYS.includes(k)));
// the model a base action starts from: the stored file less the shell's keys, keeping the study's `image` block, which save
// completes with the image's name, SHA-256 and source (req/shell/extractions/file)
export const modelOf = (doc) => Object.fromEntries(Object.entries(doc).filter(([k]) => k === "image" || !SHELL_KEYS.includes(k)));

export function canonical(v) {
  const sort = (x) => {
    if (Array.isArray(x)) return x.map(sort);
    if (x && typeof x === "object") return Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, sort(x[k])]));
    return x;
  };
  return JSON.stringify(sort(v));
}

export async function sha256(doc) {
  const bytes = new TextEncoder().encode(canonical(bare(doc)));
  return [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const toBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const isPacked = (o) => o && typeof o === "object" && typeof o.deflate === "string";

const deflated = async (value) => toBase64(await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("deflate")));
const inflated = async (text) => JSON.parse(new TextDecoder().decode(await through(fromBase64(text), new DecompressionStream("deflate"))));
const hex = async (text) => [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export const pack = (actions) => Promise.all(actions.map(async (a) => (a.type !== "run" || isPacked(a.output) ? a
  : { ...a, output: { deflate: toBase64(await through(new TextEncoder().encode(JSON.stringify(a.output)), new CompressionStream("deflate"))) } })));

export const unpack = (actions) => Promise.all(actions.map(async (a) => (a.type !== "run" || !isPacked(a.output) ? a
  : { ...a, output: JSON.parse(new TextDecoder().decode(await through(fromBase64(a.output.deflate), new DecompressionStream("deflate")))) })));

// A history of version 2 is {format, deflate}, the deflated JSON of {people, sessions}. Each author is written once, in
// `people`; a session is a run of actions by one of them, {by: their index, from: when it began, parent: the hash of the
// sessions before it (null for the first), actions: [[seconds since from, type, fields]]}. An action's time that is not
// a whole ISO time is kept as the string it was. In memory an action carries `by` (absent when unknown) and `session`
// (when its session began); named false writes every author as unknown.
const OWN = new Set(["at", "type", "by", "session"]);
const offset = (from, at) => {
  const t0 = Date.parse(from), t = Date.parse(at);
  return Number.isFinite(t0) && Number.isFinite(t) && new Date(t).toISOString() === at ? (t - t0) / 1000 : at;
};
export async function writeHistory(actions, { named = true } = {}) {
  const people = [], sessions = [];
  let parent = null, last = null;
  for (const a of actions) {
    const who = (named && a.by) || UNKNOWN, key = a.session ?? null;
    if (!last || last.who !== who || last.key !== key) {
      if (last) parent = await hex(canonical([parent, { by: last.who, from: last.s.from, actions: last.s.actions }]));
      if (!people.includes(who)) people.push(who);
      last = { who, key, s: { by: people.indexOf(who), from: key ?? a.at, parent, actions: [] } };
      sessions.push(last.s);
    }
    const fields = Object.fromEntries(Object.entries(a).filter(([k, v]) => !OWN.has(k) && v !== undefined));
    last.s.actions.push([offset(last.s.from, a.at), a.type, fields]);
  }
  return { format: HISTORY_FORMAT, deflate: await deflated({ people, sessions }) };
}

// the actions a stored history holds, plain: a history of version 2, one of version 1 ({format, actions}), or a draft's
// log from before it (its packed actions); none for anything else
export async function readHistory(h) {
  if (Array.isArray(h)) return unpack(h);
  if (h?.format === HISTORY_V1 && Array.isArray(h.actions)) return unpack(h.actions);
  if (h?.format !== HISTORY_FORMAT || typeof h.deflate !== "string") return [];
  const { people, sessions } = await inflated(h.deflate);
  return sessions.flatMap((s) => s.actions.map(([t, type, fields]) => ({ ...fields, type,
    at: typeof t === "number" ? new Date(Date.parse(s.from) + Math.round(t * 1000)).toISOString() : t,
    ...(people[s.by] && people[s.by] !== UNKNOWN ? { by: people[s.by] } : {}), session: s.from })));
}

// the sessions a stored history holds as version 2 writes them, each with its author's email in place of an index
async function sessionsOf(h) {
  const { people, sessions } = await inflated((await writeHistory(await readHistory(h))).deflate);
  return sessions.map((s) => ({ ...s, by: people[s.by] }));
}
// Whether history `ours` holds every session of history `theirs`, its last one perhaps grown since (req/shell/extractions/save-safe):
// their last session has the same parent hash, author and start in ours, and its actions begin ours. A history with no
// session is held by none.
export async function extendsHistory(theirs, ours) {
  const a = await sessionsOf(theirs), b = await sessionsOf(ours), n = a.length - 1, x = a[n], y = b[n];
  return n >= 0 && !!y && x.parent === y.parent && x.by === y.by && x.from === y.from && x.actions.length <= y.actions.length
    && canonical(x.actions) === canonical(y.actions.slice(0, x.actions.length));
}
// the actions of history `ours` that history `theirs` lacks, to replay on theirs: the image's opening and any base set aside,
// for theirs holds the model they stood for
export async function unsavedOver(theirs, ours) {
  const held = new Set((await readHistory(theirs)).map(canonical));
  return (await readHistory(ours)).filter((a) => a.type !== "open" && a.type !== "base" && !held.has(canonical(a)));
}
// who made the last action of a stored history, and when: {by, at}, by null where it names nobody
export async function lastBy(h) {
  const a = (await readHistory(h)).at(-1);
  return a ? { by: a.by ?? null, at: a.at ?? null } : { by: null, at: null };
}

const isSkip = (r) => r && typeof r === "object" && Object.hasOwn(r, "skip");
const isUser = (a) => a.type !== "open" && a.type !== "run" && a.type !== "base";
const initial = () => ({ model: null, carried: [], skipped: new Map(), dead: -1 });
const copy = (s) => ({ ...s, carried: s.carried.slice(), skipped: new Map(s.skipped) });

// `result` is study.run's answer when the caller already has it
function step(study, s, a, i, result) {
  if (a.type === "open") return;
  if (a.type === "base") {
    s.model = study.load(a.model);
    s.carried = []; s.skipped = new Map(); s.dead = i;
  } else if (a.type === "run") {
    // what the tagger did while the run was under way stands on its output
    s.model = study.start(a.output);
    for (const c of s.carried) {
      const r = study.run(s.model, c.a);
      if (isSkip(r)) s.skipped.set(c.i, r.skip);
      else { s.model = r; s.skipped.delete(c.i); }
    }
  } else if (s.model === null) {
    s.skipped.set(i, "no run yet");
  } else {
    const r = result ?? study.run(s.model, a);
    if (isSkip(r)) s.skipped.set(i, r.skip); else s.model = r;
    s.carried.push({ i, a });
  }
}

const lastBase = (actions, upto) => { for (let i = upto - 1; i >= 0; i--) if (actions[i].type === "base") return i; return 0; };

export function replay(study, actions, upto = actions.length) {
  const s = initial();
  for (let i = lastBase(actions, upto); i < upto; i++) step(study, s, actions[i], i);
  return { model: s.model, skipped: s.skipped, dead: s.dead };
}

// history: a stored history as readHistory takes it, or the actions themselves
export async function check(study, history, stored, { now = () => new Date().toISOString() } = {}) {
  const asBase = () => ({ type: "base", at: now(), model: modelOf(stored), from: { tagger: stored.tagger, created: stored.created } });
  let plain = [], error;
  try { plain = await readHistory(history); } catch (e) { error = String(e); }
  if (!plain.length) return error ? { replay: "mismatch", actions: [asBase()], error } : { replay: "none", actions: [asBase()] };
  try {
    const { model } = replay(study, plain);
    // a file saved in a format before the study's model schema is the model its study reads it as
    if (model && await sha256(study.document(model)) === await sha256(study.document(study.load(modelOf(stored))))) return { replay: "verified", actions: plain };
  } catch (e) { error = String(e); }
  return { replay: "mismatch", actions: [...plain, asBase()], ...(error && { error }) };
}

const EVERY = 25;

// author(): the email of whoever acts now, null while nobody is signed in
export function actionLog(study, { now = () => new Date().toISOString(), author = () => null } = {}) {
  let actions = [], undone = [], cur = initial(), session = null;
  const snaps = new Map();

  const snap = () => { if (actions.length % EVERY === 0) snaps.set(actions.length, copy(cur)); };
  const rebuild = () => {
    const base = lastBase(actions, actions.length);
    let from = 0;
    for (const k of snaps.keys()) if (k <= actions.length && k > from && k > base) from = k;
    cur = from ? copy(snaps.get(from)) : initial();
    for (let i = from || base; i < actions.length; i++) { step(study, cur, actions[i], i); if ((i + 1) % EVERY === 0) snaps.set(i + 1, copy(cur)); }
  };
  // a snapshot of a state still on the redo list stays valid; one a new action diverges from does not
  const diverge = () => { undone = []; for (const k of [...snaps.keys()]) if (k > actions.length) snaps.delete(k); };
  const reset = (list) => { actions = list; undone = []; session = null; snaps.clear(); rebuild(); };
  // a new action: by whoever acts now, in the session that began with the first action since the log was last loaded
  const stamped = (a) => { session ??= a.at; const by = author(); return { ...a, ...(by ? { by } : {}), session }; };
  const firstRoot = () => actions.findIndex((a) => a.type === "run" || a.type === "base");
  const lastBaseAt = () => actions.findLastIndex((x) => x.type === "base");
  const floor = () => Math.max(firstRoot(), lastBaseAt());
  const append = (a) => { actions.push(a); step(study, cur, a, actions.length - 1); snap(); };

  return {
    get actions() { return actions.slice(); },
    get undone() { return undone.slice(); },
    get model() { return cur.model; },
    get skipped() { return new Map(cur.skipped); },
    get dead() { return cur.dead; },
    get floor() { return floor(); },
    get count() { return actions.filter((a, i) => isUser(a) && i > cur.dead).length; },
    get canUndo() { return floor() >= 0 && actions.length - 1 > floor(); },
    get canRedo() { return undone.length > 0; },
    open(image, studyId) { reset([]); append(stamped({ type: "open", at: now(), image, study: studyId })); },
    ran({ algorithm, output, version }) {
      const entry = stamped({ type: "run", at: now(), algorithm, output, ...(version ? { version } : {}) });
      // a run straight after a run, or after the study's empty model with nothing marked on it, takes its place
      const last = actions[actions.length - 1];
      if (last && (last.type === "run" || (last.type === "base" && last.from?.blank === true))) { actions.pop(); rebuild(); }
      diverge();
      append(entry);
    },
    act(action) {
      if (cur.model === null) throw new Error("a GT action needs a run or a base first");
      if (action.at !== undefined && typeof action.at !== "string") throw new Error("a GT action's `at` is its time: name a place otherwise");
      const a = stamped({ ...action, at: action.at ?? now() });
      const r = study.run(cur.model, a);
      if (isSkip(r)) return { skip: r.skip };
      diverge();
      actions.push(a);
      step(study, cur, a, actions.length - 1, r);
      snap();
      return { model: r };
    },
    undo() {
      if (!this.canUndo) return null;
      const a = actions.pop();
      undone.unshift(a);
      rebuild();
      return a;
    },
    redo() {
      const a = undone.shift();
      if (!a) return null;
      append(a);
      return a;
    },
    goto(n) {
      if (floor() < 0) return;
      const all = actions.concat(undone);
      const k = Math.min(Math.max(n, floor() + 1), all.length);
      actions = all.slice(0, k); undone = all.slice(k);
      rebuild();
    },
    clear() {
      const keep = actions.filter((a, i) => i === 0 && a.type === "open");
      const root = actions.findLast((a) => a.type === "run" || a.type === "base");
      reset(root ? [...keep, root] : keep);
    },
    load(list) { reset(list.slice()); },
  };
}
