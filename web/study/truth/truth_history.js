// The annotator's session of GT actions on the image open (req/shell/ground-truth/history): the log and its model live in
// the page while the user annotates, the GT box's Undo and Redo drive it, and it keeps itself as this device's draft of the
// image a few seconds after each edit (req/shell/ground-truth/save-draft). The study reaches it as shell.gt. The log itself, and what replays it, are
// truth_actions.js; the drafts' storage is truth_drafts.js; the Edit History window is edit_history.js.
"use strict";
import { actionLog, check, writeHistory, modelOf, lastBy, once, played, withWork, readAreas } from "../../models/truth_actions.js";
import { isAsked, isTold } from "./asked_truth.js";
import { initial } from "../../models/replay.js";
import { studyTag } from "../../models/model_file.js";
import { checked, isRunOutput } from "../../models/hints.js";
import { editHistory } from "./edit_history.js";
import { work } from "../../base/pending.js";
import { settle } from "../../base/pacing.js";
import { put } from "../../base/redrawn.js";
import { addTips } from "../../base/tips.js";
/** @import { GtAction, NewAction, TruthStudy, CheckResult, WrittenHistory, StoredHistory } from "../../models/truth_actions.js" */
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @import { Box, GtRun, GtBaseFrom, GtWhy, ViewerActionSpec } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { Soon } from "../../models/truth_actions.js" */
/** @import { AskedTruth } from "./asked_truth.js" */
/** @import { Draft, truthDrafts } from "./truth_drafts.js" */
/** @import { RingViewer } from "./edit_history.js" */
/** @typedef {TruthStudy<object> | AskedTruth} TruthModule a study's GT actions, run here or asked of its code in the sandbox */
/** @typedef {ReturnType<typeof actionLog<object>>} ActionLog */
/** @typedef {{name: string, sha256: string, width: number, height: number}} OpenImage */
/** @typedef {GtAction & {from?: GtBaseFrom & {earlier?: boolean}}} RootAction */
/** @typedef {(model: object | null, why: GtWhy, action?: NewAction) => void} Listener */
/**
 * @typedef {object} TruthHistoryDeps
 * @property {Query} $
 * @property {ReturnType<typeof truthDrafts>} drafts
 * @property {{add(spec: ViewerActionSpec): void}} keys
 * @property {() => boolean} dragging
 * @property {(text: string, err?: boolean, more?: import("../../shell/status_line.js").More) => void} status
 * @property {(text: string) => void} notice
 * @property {(text: string) => boolean} [confirmBox]
 * @property {() => OpenImage | null} image
 * @property {() => string} studyId
 * @property {() => boolean} makesTruth
 * @property {() => RingViewer | null} viewer
 * @property {(key: string, fallback?: unknown) => unknown} readJSON
 * @property {(key: string, value: unknown) => void} writeJSON
 * @property {() => {site: string | null, code: string | null} | null} [version]
 * @property {() => string | null} [author]
 * @property {() => void} [drawn]
 * @property {() => void} [read]
 * @property {(from: "local") => void} [took]
 */

const replayed = work.counting("the stored history's replay", withWork);
// whether a document shown read-only is final (req/shell/ground-truth/final): its model as stored, with the areas its
// history checked and unchecked run on it, the history's other actions and its snapshots unread
const finalByAreas = work.counting("whether a model is final", async (/** @type {TruthModule} */ module, /** @type {ModelDoc} */ doc) => {
  try {
    const { history, ...plain } = doc;
    const areas = await readAreas(/** @type {StoredHistory} */ (history), { columns: module.COLUMNS });
    const { state: { model } } = await played(module, { ...initial(), model: await module.load(plain) }, areas, 0);
    return !!(model && await module.final?.(model));
  } catch (e) { if (!isTold(e)) console.warn("whether the model is final could not be told:", e); return false; }
});
// what a change asked of a study in the sandbox comes to, null where the study failed to answer, which is told already
/** @template T @param {Soon<T>} op @returns {Soon<T | null>} */
const settled = (op) => (op instanceof Promise ? op.catch((e) => { if (isTold(e)) return null; throw e; }) : op);

// how long after the last edit the device's draft is written
const AUTOSAVE_MS = 500;

/** @param {GtAction} a */
const isUser = (a) => a.type !== "open" && a.type !== "run" && a.type !== "base";
/** @param {number} n */
const nameOfCount = (n) => `${n} edit${n === 1 ? "" : "s"}`;
/** @param {GtAction} a */
const sig = (a) => `${a.type}@${a.at}`;
// when a stored document was saved: as a file of before says, else the time of its history's last action
/** @type {(doc: ModelDoc | null | undefined) => Promise<string | null>} */
const savedAt = async (doc) => doc?.created ?? (await work.during(lastBy(doc?.history), "when a model was saved").catch(() => null))?.at ?? null;

// drawn(): told each time the controls are drawn again; read(): told a model shown read-only is there to be read; image(): {name, sha256, width, height} of the image open, null while none; studyId(): the study on show;
// makesTruth(): whether the tagger tags now; dragging(): whether a drag is under way; keys: the viewer's actions
// (add(spec)); drafts: truth_drafts.js's store; status and notice: the page's say; confirmBox: its question to the user;
// viewer(): the viewer, which rings an item; readJSON and writeJSON: the shell's storage;
// version(): {site, code} of the page and the study's code, which a run records; author(): the email of who is
// signed in, null while nobody is, whom each new action is by
/** @param {TruthHistoryDeps} deps */
export function truthHistory({ $, drafts, keys, dragging, status, notice, confirmBox = (t) => confirm(t), image, studyId, makesTruth, viewer, readJSON, writeJSON,
  version = () => null, author = () => null, drawn = () => {}, read = () => {}, took = () => {} }) {
  let module = /** @type {TruthModule | null} */ (null), log = /** @type {ActionLog | null} */ (null), replayState = /** @type {CheckResult["replay"]} */ ("verified");
  // what the device's draft of the image open held when last seen, the saved time of the one this visit loaded or saved,
  // and the actions in force then
  let stored = /** @type {Draft | null} */ (null), lastSaved = /** @type {string | null} */ (null), savedSigs = /** @type {string[]} */ ([]), opening = 0;
  // the model as the store holds it, its actions' signatures, once loaded from the store or uploaded there; null where
  // the store's copy is not known to be the one in hand (req/shell/extractions/save)
  /** @type {string[] | null} */
  let storeSigs = null;
  // the SHA-256 of the store's file holding the model in hand, where an upload from here gave it; null where not known
  /** @type {string | null} */
  let storeSha = null;
  const asStore = () => { storeSigs = active().map(sig); };
  // how many of the log's first actions, those in force then those undone, the store's copy holds (req/shell/ground-truth/shared)
  const shared = () => {
    if (!log || !storeSigs) return 0;
    const seq = [...log.actions, ...log.undone], have = /** @type {string[]} */ (storeSigs);
    let k = 0;
    while (k < seq.length && k < have.length && sig(seq[k]) === have[k]) k++;
    return k;
  };
  const differsFromStore = () => { const now = active().map(sig); return !storeSigs || now.length !== storeSigs.length || now.some((x, k) => x !== /** @type {string[]} */ (storeSigs)[k]); };
  // what the study said of each model, or document shown read-only, whether it is final
  /** @type {WeakMap<object, boolean>} */
  let finals = new WeakMap();
  // the study's model of each document shown read-only, null where the study cannot read it
  let /** @type {WeakMap<ModelDoc, unknown>} */ readings = new WeakMap();
  /** @type {Set<{fn: Listener}>} */
  const listeners = new Set();
  // the page's root says whether the look for the open image's draft is under way or over, for a test to wait on
  /** @param {"pending" | "done"} state */
  const lookup = (state) => { document.documentElement.dataset.gtLookup = state; };
  const rooted = () => !!log && active().some((a) => a.type === "run" || a.type === "base");

  /** @type {Listener} */
  const notify = (model, why, action) => { for (const l of [...listeners]) l.fn(model, why, action); };
  const active = () => (log ? log.actions : []);
  /** @param {GtAction[]} list */
  const userCount = (list) => list.filter(isUser).length;
  // how many actions a draft holds: as it says, or for one kept before it said, counted in its log
  /** @param {Draft} record */
  const heldBy = (record) => record.count ?? (Array.isArray(record.log) ? userCount(record.log) : 0);
  // the actions in force that differ from those last saved or loaded: those saved and no longer in force, and those in force
  // and not saved, only the tagger's own counted
  const unsaved = () => {
    const now = active();
    let k = 0;
    while (k < now.length && k < savedSigs.length && sig(now[k]) === savedSigs[k]) k++;
    const tail = savedSigs.slice(k), fresh = now.slice(k);
    /** @param {(GtAction | string)[]} list */
    const runs = (list) => list.filter((x) => /^(run|base)@/.test(typeof x === "string" ? x : sig(x))).length;
    // once something was saved, a run or base after it is a change to it, and a run is counted once however many it replaced
    const kept = savedSigs.some((x) => /^(run|base)@/.test(x)) ? Math.max(runs(fresh), runs(tail)) : 0;
    return userCount(fresh) + tail.filter((x) => !/^(open|run|base)@/.test(x)).length + kept;
  };
  /** @param {string | null} when */
  const markSaved = (when) => { lastSaved = when; savedSigs = active().map(sig); };
  // an action in the study's words. A study in the sandbox is asked for them, all that are wanted at once, and what it
  // said last, or the action's kind, shows until they come; a run's and a base's, which no edit changes, once
  /** @typedef {{ text: string, of: object | null }} Words of: the model they were said of */
  /** @type {WeakMap<GtAction, Map<number, Words>>} */
  let said = new WeakMap();
  let wanted = /** @type {{ action: GtAction, count: number }[]} */ ([]);
  function askWords() {
    const of = wanted, m = module, model = log?.model ?? null;
    wanted = [];
    if (!m || !isAsked(m)) return;
    const before = said;
    m.words(of, model).then((texts) => {
      if (m !== module || before !== said) return;
      let differs = false;
      of.forEach(({ action, count }, k) => {
        const held = said.get(action) ?? new Map(), was = held.get(count);
        if (was?.text !== texts[k]) differs = true;
        held.set(count, { text: texts[k], of: model }); said.set(action, held);
      });
      if (differs) paintWords();
    }).catch((e) => { if (!isTold(e)) throw e; });
  }
  /** @param {GtAction} a @param {number} [count] @returns {string} */
  const describe = (a, count = 1) => {
    if (!module || !log) return a.type;
    if (!isAsked(module)) return module.describe ? module.describe(a, count, log.model) : a.type;
    const had = said.get(a)?.get(count);
    if (!had || (isUser(a) && had.of !== log.model)) { if (!wanted.length) queueMicrotask(askWords); wanted.push({ action: a, count }); }
    return had?.text ?? a.type;
  };
  /** @param {GtAction} a @returns {Soon<Box | null>} */
  const where = (a) => (!module || !log?.model ? null : isAsked(module) ? settled(module.where(a, log.model)) : module.where?.(a, log.model) ?? null);

  function paint() { paintWords(); drawn(); }
  // where the actions are said in the study's words
  function paintWords() {
    const on = rooted();
    const undo = /** @type {HTMLButtonElement} */ ($("#gt-undo")), redo = /** @type {HTMLButtonElement} */ ($("#gt-redo"));
    const hidden = !on || !makesTruth(), canUndo = on && /** @type {ActionLog} */ (log).canUndo, canRedo = on && /** @type {ActionLog} */ (log).canRedo;
    put(undo, { hidden, disabled: !canUndo, attrs: { "data-help": `${canUndo ? `Undo: ${describe(/** @type {GtAction} */ (active().at(-1)))}` : "Nothing to undo"} (Ctrl+Z)` } });
    put(redo, { hidden, disabled: !canRedo, attrs: { "data-help": `${canRedo ? `Redo: ${describe(/** @type {ActionLog} */ (log).undone[0])}` : "Nothing to redo"} (Ctrl+Y)` } });
    editWindow?.paint();
  }

  const editWindow = editHistory({ $, log: () => log, describe, where, viewer, shown: () => rooted() && makesTruth(),
    goto: (n) => session.api.goto(n), shared });

  // the edits kept as the device's draft once they rest, while the user annotates
  /** @type {(why: GtWhy, action?: NewAction) => void} */
  const mutated = (why, action) => { paint(); notify(/** @type {ActionLog} */ (log).model, why, action); if (why !== "open" && makesTruth()) autosave(); };

  // the work in hand written as the device's draft of the image, taken as it stands now, before anything is awaited, so
  // that leaving the image straight after keeps what was on it
  const save = work.counting("the draft's save", async () => {
    const img = image();
    if (!module || !log || !img?.sha256 || log.model === null) return false;
    const { COLUMNS } = module, actions = active().slice(), saved = new Date().toISOString(), sigs = actions.map(sig);
    // common: the SHA-256 of the store's file the draft is the same as, or null where it differs or that is not known
    const held = { study: studyId(), sha256: img.sha256, name: img.name, saved, count: userCount(actions), replay: replayState,
      common: !differsFromStore() ? storeSha : null, shared: Math.min(shared(), actions.length) };
    const document = module.document(log.model);
    /** @type {Draft} */
    let record;
    /** @param {unknown} e */
    const fail = (e) => { notice(`The draft could not be saved: ${/** @type {Error | undefined} */ (e)?.message || e}`); return false; };
    try {
      const model = document instanceof Promise ? await document : document;
      record = { ...held, model, log: await writeHistory(actions, { columns: COLUMNS }) };
      await drafts.put(record);
    } catch (e) { return fail(e); }
    if (image()?.sha256 !== img.sha256) return true;
    stored = record; lastSaved = saved; savedSigs = sigs;
    paint();
    return true;
  });
  // the last save that was asked for at once
  let leftOver = /** @type {Promise<boolean>} */ (Promise.resolve(true));
  const autosave = settle(AUTOSAVE_MS, () => (unsaved() > 0 ? save() : null));
  // what is not yet in the draft written now
  // (an edit the study is still answering is waited for first)
  const flush = () => {
    autosave.cancel();
    const of = log, going = of?.going;
    if (going) return leftOver = going.then(() => (of === log && unsaved() > 0 ? save() : true));
    return leftOver = unsaved() > 0 ? save() : Promise.resolve(true);
  };

  // a stored log and model taken as the image's, the replay checked; what: how the status line names it, back: what it
  // says once the history replayed
  const take = work.counting("the stored history's replay", /** @type {(record: Pick<Draft, "log" | "model" | "saved">, what: string, back?: string) => Promise<boolean>} */ async (record, what, back = `${what} loaded`) => {
    const { replay, actions, error, played: had } = await check(/** @type {TruthModule} */ (module), record.log, record.model);
    try { await /** @type {ActionLog} */ (log).load(actions, had); } catch (e) { notice(`${what} could not be loaded: ${/** @type {Error | undefined} */ (e)?.message || e}`); return false; }
    replayState = replay; markSaved(record.saved);
    // a history that does not replay is no error: the model saved is the one taken, only its edits are not undone one by one
    status(replay === "verified" ? `${back}: ${nameOfCount(userCount(actions))}.`
      : replay === "none" ? `${what} loaded.`
        : `${what} loaded. Its earlier edits cannot be undone`, false, replay === "verified" || replay === "none" ? {}
      : { full: `${what} loaded. Its earlier edits can't be undone one by one: they were made by an earlier version of the study.` });
    if (error) console.info(`${what}: its history did not replay (${error})`);
    mutated("load");
    return true;
  });
  // whether the work in the log may be replaced, the user's own actions being asked about first
  /** @param {string} what */
  const mayReplace = (what) => { const n = userCount(active()); return n === 0 || confirmBox(`Loading ${what} replaces your ${nameOfCount(n)} on this image. Load it?`); };

  /** @param {Draft} record */
  async function load(record) {
    if (!module || !log || !mayReplace("the draft")) return false;
    const taken = await take(record, "Draft", "Your work is back");
    if (taken) { storeSigs = record.shared ? active().slice(0, record.shared).map(sig) : null; paint(); took("local"); }
    return taken;
  }

  // a change of the log, and what follows once it has landed, the image still the one it was made on; landed: null where
  // the study failed to answer
  /**
   * @template T
   * @param {(l: ActionLog) => Soon<T>} change
   * @param {(r: T) => void} landed
   * @returns {Soon<T | null>}
   */
  const changing = (change, landed) => {
    const of = log;
    if (!of) return null;
    const r = once(settled(change(of)), (v) => { if (of === log && (v !== null || !module || !isAsked(module))) landed(/** @type {T} */ (v)); return v; });
    if (r instanceof Promise) work.during(r, "the study's answer").catch(() => {});
    return r;
  };

  // the model of a document shown read-only, asked of a study in the sandbox once for all that reads it
  /** @type {WeakMap<object, Promise<object>>} */
  let asked = new WeakMap();
  /** @param {AskedTruth} m @param {ModelDoc} doc @returns {Promise<object>} */
  const askedModel = (m, doc) => {
    const { history: _, ...plain } = doc, made = asked.get(doc) ?? m.load(plain);
    asked.set(doc, made);
    return made;
  };

  const session = {
    // the controls and the window drawn again, as the role or the image changed what shows
    paint,
    /** @param {TruthModule | null} m */
    mount(m) {
      module = m; log = m ? actionLog(m, { author }) : null; replayState = "verified"; finals = new WeakMap(); readings = new WeakMap(); asked = new WeakMap(); said = new WeakMap(); storeSha = null;
      stored = null; lastSaved = null; savedSigs = [];
      paint();
    },
    leave() { autosave.cancel(); delete document.documentElement.dataset.gtLookup; module = null; log = null; stored = null; lastSaved = null; savedSigs = []; listeners.clear(); paint(); },
    // the image is open: the log starts with it, and a draft of it on this device is looked up (req/shell/ground-truth/draft-offer);
    // true when there is one
    opened: work.counting("the look for the image's draft", async () => {
      const mine = ++opening, img = image();
      autosave.cancel();
      if (!module || !img) { stored = null; lookup("done"); paint(); return false; }
      // a log of its own for each image, which no answer still coming for the last one lands on
      log = actionLog(module, { author });
      log.open({ name: img.name, sha256: img.sha256, width: img.width, height: img.height }, studyId());
      replayState = "verified"; stored = null; markSaved(null);
      lookup("pending");
      paint(); notify(null, "open");
      if (!img.sha256) { lookup("done"); return false; }
      const device = drafts.get(studyId(), img.sha256).catch((e) => {
        console.warn("the draft was not looked up:", e); status("Draft not read" + (String(e?.message || e).length <= 40 ? `: ${e?.message || e}` : ""), true, { full: `The draft of this image on this device could not be read: ${e?.message || e}` });
        return null;
      });
      const d = await device;
      if (mine !== opening) return false;
      stored = d;
      lookup("done");
      paint();
      return !!stored;
    }),
    // the person's extraction has just landed in the remote store: the store holds the model in hand, in the file of SHA-256 sha
    // where the store said it; a draft already holding that model is marked the same as the store's
    /** @param {string | null} [sha] */
    async submitted(sha = null) {
      asStore(); storeSha = sha; paint();
      const img = image();
      if (!stored || unsaved() > 0 || !img || stored.sha256 !== img.sha256 || stored.common === sha) return;
      const record = { ...stored, common: sha };
      try { await drafts.put(record); stored = record; } catch (e) { console.warn("the draft was not marked as the store's:", e); }
    },
    // whether the model in hand differs from the store's copy, so that Update Common Model has something to send
    differsFromStore,
    // the image open is being left: what is not yet in the draft is written first, so nothing is asked
    leaving() { if (makesTruth()) flush(); return true; },
    // what is not yet in the device's draft written now; settles once it is
    flush,
    // the draft this device holds of the image open, {saved, count, common} (its time, how many actions it holds, and the SHA-256
    // of the store's file it is the same as, or null), or null; known once the look for it has ended (the page's `data-gt-lookup`)
    draft: () => (stored ? { saved: stored.saved, count: heldBy(stored), common: stored.common ?? null } : null),
    // the draft taken as the image's, as Continue local annotation work does
    async loadDraft() { return stored ? load(stored) : false; },
    // a ground-truth document of the store taken as the image's, its history replayed where it holds one: what: how the status line names it
    /**
     * @param {ModelDoc} doc
     * @param {string} what
     * @param {{fromStore?: boolean}} [options]
     */
    async loadDocument(doc, what, { fromStore = false } = {}) {
      if (!module || !log || !mayReplace(`the ${what.toLowerCase()}`)) return false;
      const taken = await take({ log: doc?.history, model: doc, saved: await savedAt(doc) || new Date().toISOString() }, what);
      if (taken) { storeSigs = null; if (fromStore) asStore(); paint(); }
      return taken;
    },
    // the device's draft of the image open let go, as Clear all annotations does
    async discard() {
      const img = image();
      if (img?.sha256) await drafts.delete(studyId(), img.sha256);
      stored = null; markSaved(null);
    },
    undo() { return changing((l) => l.undo(), (a) => { if (a) mutated("undo"); }); },
    redo() { return changing((l) => l.redo(), (a) => { if (a) mutated("redo"); }); },
    // settled once what was asked to be saved at once is, for the study's code to leave after
    get leftOver() { return leftOver; },
    save, load,
    unsaved,
    // whether the study keeps its ground truth as GT actions
    on: () => !!log,
    // whether the model is final, by the study's own rule (req/shell/ground-truth/final): the log's model, or, given doc, a
    // document shown read-only, its history aside; false where there is no model or the study cannot tell
    /** @param {ModelDoc} [doc] */
    final(doc) {
      const key = doc ?? log?.model, m = module;
      if (!m?.final || !key) return false;
      if (!finals.has(key)) {
        // a study in the sandbox says it later, and what shows it is drawn then
        finals.set(key, false);
        const { history: _, ...plain } = doc ?? {};
        /** @param {unknown} e */
        const untold = (e) => { if (!isTold(e)) console.warn("whether the model is final could not be told:", e); };
        try {
          const is = isAsked(m) ? (doc ? askedModel(m, doc).then((model) => m.final(model)) : m.final(key)) : m.final(doc ? m.load(plain) : key);
          if (is instanceof Promise) { const into = finals; is.then((yes) => { if (into === finals && yes) { finals.set(key, true); paint(); } }).catch(untold); } else finals.set(key, !!is);
        } catch (e) { untold(e); }
      }
      return finals.get(key);
    },
    // the study's model of doc, a document shown read-only, its history aside
    /** @param {ModelDoc} doc @returns {unknown} */
    modelOf(doc) {
      if (!module) return null;
      if (!readings.has(doc)) {
        readings.set(doc, null);
        const { history: _, ...plain } = doc;
        /** @param {unknown} e */
        const unread = (e) => { if (!isTold(e)) console.warn("the model shown read-only could not be counted:", e); };
        try {
          const m = isAsked(module) ? askedModel(module, doc) : module.load(plain);
          if (m instanceof Promise) { const into = readings; m.then((model) => { if (into === readings) { readings.set(doc, model); read(); } }).catch(unread); } else readings.set(doc, m);
        } catch (e) { unread(e); }
      }
      return readings.get(doc);
    },
    // the file the person saves or exports: the study's document of the model, and the log that made it; named false, as
    // a batch run's file is, names no one as the author of an action
    /**
     * @param {{named?: boolean}} [options]
     * @returns {Promise<ModelDoc & {study: string, history: WrittenHistory}>}
     */
    async fileDoc({ named = true } = {}) {
      const m = /** @type {TruthModule} */ (module), l = /** @type {ActionLog} */ (log);
      if (l.going) await l.going;
      const actions = l.actions, id = studyId(), img = image(), doc = { ...await m.document(/** @type {object} */ (l.model)) };
      // which file the image is, which a study in the sandbox is not told
      if (img && doc.image && typeof doc.image === "object") doc.image = { ...doc.image, name: img.name, sha256: img.sha256 };
      return { ...doc, study: studyTag(id, doc, m.VERSION), history: await writeHistory(actions, { named, columns: m.COLUMNS }) };
    },
    // the columns the study's actions are written by, which reading a stored history as its actions needs
    columns: () => module?.COLUMNS,
    // a stored document as the study's viewer is handed it: its image and model alone, unread past them, where the study
    // says so, whether it is final told by its history's areas alone; else with the work its history says was done on it
    // (req/shell/study/model-schema)
    withWork: /** @type {<D extends ModelDoc | null | undefined>(doc: D) => Promise<D>} */ (async (doc) => {
      if (module && isAsked(module)) await module.ready();
      if (!module || !module.MODEL_ONLY_VIEW) return module ? replayed(module, doc) : doc;
      if (doc && module.final) finals.set(doc, await finalByAreas(module, doc));
      return doc;
    }),
    api: {
      // the model it made, or null where it was not taken; promised by a study in the sandbox
      /**
       * @param {NewAction} action
       * @returns {Soon<object | null>}
       */
      act(action) {
        if (!log) { console.warn("shell.gt.act: this study keeps no GT actions"); return null; }
        /** @param {unknown} e */
        const refused = (e) => { console.warn("shell.gt.act:", /** @type {Error} */ (e).message); return null; };
        try {
          const r = once(changing((l) => l.act(action), (made) => {
            if ("skip" in made) console.warn("a GT action was not recorded:", made.skip); else mutated("act", action);
          }), (made) => (made && "model" in made ? made.model : null));
          return r instanceof Promise ? r.catch(refused) : r;
        } catch (e) { return refused(e); }
      },
      // a run lands only as the image's first action (req/shell/ground-truth/run-first): one that answers once something
      // is on the image is dropped, and the status line says so
      /** @param {GtRun} run */
      ran(run) {
        if (!log || !module) return;
        const unused = () => status("Answer not used: this image already has a model", true, { full: "The algorithm's answer was not used: this image already has a model." });
        if (!log.runnable) return unused();
        const m = module, by = run.version ?? version();
        if (!isAsked(m)) return void changing((l) => l.ran({ ...run, output: checked(run.output, m.ids), version: by }), () => mutated("run"));
        const model = isRunOutput(run.output) && run.output.hints ? run.output.model : null;
        return settled(once(model ? m.idsOf(model) : null, (ids) => {
          if (log && !log.runnable) return unused();
          return changing((l) => l.ran({ ...run, output: checked(run.output, ids ? () => ids : undefined), version: by }), () => mutated("run"));
        }));
      },
      // whether Run algorithm may run on the image: nothing but its opening, or the study's empty model with nothing marked
      runnable: () => !!log && log.runnable,
      model: () => log?.model ?? null,
      // whether the model stands on the study's empty one, no algorithm run and nothing loaded under it
      blank: () => !!log && /** @type {RootAction | undefined} */ (active().findLast((a) => a.type === "run" || a.type === "base"))?.from?.blank === true,
      document: () => (log?.model ? /** @type {TruthModule} */ (module).document(log.model) : null),
      count: () => log?.count ?? 0,
      // fn(model, why, action) after each change, why one of open, run, act, undo, redo, goto, load, clear, action the
      // one acted where why is act; until signal ends it
      /**
       * @param {Listener} fn
       * @param {AbortSignal} [signal]
       */
      on(fn, signal) {
        const l = { fn };
        listeners.add(l);
        signal?.addEventListener("abort", () => listeners.delete(l));
      },
      // a document taken as the log's base, from: what it is
      /**
       * @param {ModelDoc} doc
       * @param {GtBaseFrom} [from]
       */
      base(doc, from) {
        if (!log) return;
        return changing((l) => l.load([...active(), { type: "base", at: new Date().toISOString(), model: modelOf(doc), from: from ?? {} }]), () => mutated("load"));
      },
      /** @param {number} n */
      goto(n) { return changing((l) => l.goto(n), () => mutated("goto")); },
      clear() { return changing((l) => l.clear(), () => mutated("clear")); },
    },
  };

  $("#gt-undo").onclick = () => session.undo();
  $("#gt-redo").onclick = () => session.redo();
  /** @type {(id: string, label: string, codes: string[], control: string, hint?: string) => ViewerActionSpec} */
  const spec = (id, label, codes, control, hint) => ({ id, label, keys: codes, kind: "press", legend: false, control, hint, active: () => !dragging() });
  keys.add(spec("gt-undo", "Undo", ["Ctrl+KeyZ", "Meta+KeyZ"], "#gt-undo"));
  // Ctrl+Y is the one its button says, the shortest of the three
  keys.add(spec("gt-redo", "Redo", ["Ctrl+Shift+KeyZ", "Meta+Shift+KeyZ", "Ctrl+KeyY"], "#gt-redo", "Ctrl+Y"));
  // the page hidden or left: the draft written at once; a leave asks only while that write cannot be sure to land
  document.addEventListener("visibilitychange", () => { if (document.hidden && makesTruth()) flush(); });
  addEventListener("beforeunload", (e) => { if (makesTruth() && unsaved() > 0) { flush(); e.preventDefault(); e.returnValue = ""; } });
  return session;
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 5, for: "taggers", title: "Undo, redo", text: "[Ctrl]+[Z] undoes your last edit, [Ctrl]+[Y] redoes it, all the way back to the algorithm's run.", needs: ["annotating", "keyboard"], retires: { keys: ["gt-undo", "gt-redo"] }, demo: "undo" },
]);
