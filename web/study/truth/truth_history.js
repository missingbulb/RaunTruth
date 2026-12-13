// The annotator's session of GT actions on the image open (req/shell/ground-truth/history): the log and its model live in
// the page while the user annotates, the GT box's Undo and Redo drive it, and it keeps itself as this device's draft of the
// image a few seconds after each edit (req/shell/ground-truth/save-draft). The study reaches it as shell.gt. The log itself, and what replays it, are
// truth_actions.js; the drafts' storage is truth_drafts.js; the Edit History window is edit_history.js.
"use strict";
import { actionLog, check, writeHistory, modelOf, lastBy, withWork } from "../../models/truth_actions.js";
import { studyTag } from "../../models/model_file.js";
import { editHistory } from "./edit_history.js";
import { work } from "../../base/pending.js";
import { settle } from "../../base/pacing.js";
/** @import { GtAction, NewAction, TruthStudy, CheckResult, WrittenHistory } from "../../models/truth_actions.js" */
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @import { GtRun, GtBaseFrom, GtWhy, ViewerActionSpec } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { Draft, truthDrafts } from "./truth_drafts.js" */
/** @import { RingViewer } from "./edit_history.js" */
/** @typedef {TruthStudy<object>} TruthModule */
/** @typedef {ReturnType<typeof actionLog<object>>} ActionLog */
/** @typedef {{name: string, sha256: string, width: number, height: number}} OpenImage */
/** @typedef {{actions: readonly NewAction[], model?: undefined, said: number, count: number, from: string, forget?: () => void}} OldActions */
/** @typedef {OldActions | {model: ModelDoc, actions?: undefined, said: number, count: number, from: string, forget?: () => void}} OldStore */
/** @typedef {GtAction & {from?: GtBaseFrom & {earlier?: boolean}}} RootAction */
/** @typedef {{model?: ModelDoc, count?: number, actions?: readonly NewAction[], from?: unknown, forget?: () => void}} LegacyOffer */
/** @typedef {(model: object | null, why: GtWhy, action?: NewAction) => void} Listener */
/**
 * @typedef {object} TruthHistoryDeps
 * @property {Query} $
 * @property {ReturnType<typeof truthDrafts>} drafts
 * @property {{add(spec: ViewerActionSpec): void}} keys
 * @property {() => boolean} dragging
 * @property {(text: string, err?: boolean) => void} status
 * @property {(text: string) => void} notice
 * @property {(text: string) => boolean} [confirmBox]
 * @property {() => OpenImage | null} image
 * @property {() => string} studyId
 * @property {() => boolean} makesTruth
 * @property {() => RingViewer | null} viewer
 * @property {() => string} remoteLabel
 * @property {(key: string, fallback?: unknown) => unknown} readJSON
 * @property {(key: string, value: unknown) => void} writeJSON
 * @property {() => {site: string | null, code: string | null} | null} [version]
 * @property {() => string | null} [author]
 * @property {() => void} [drawn]
 * @property {(from: "local") => void} [took]
 */

// how long after the last edit the device's draft is written
const AUTOSAVE_MS = 500;

/** @param {GtAction} a */
const isUser = (a) => a.type !== "open" && a.type !== "run" && a.type !== "base";
/** @param {number} n */
const nameOfCount = (n) => `${n} action${n === 1 ? "" : "s"}`;
/** @param {GtAction} a */
const sig = (a) => `${a.type}@${a.at}`;
// when a stored document was saved: as a file of before says, else the time of its history's last action
/** @type {(doc: ModelDoc | null | undefined) => Promise<string | null>} */
const savedAt = async (doc) => doc?.created ?? (await lastBy(doc?.history).catch(() => null))?.at ?? null;

// drawn(): told each time the controls are drawn again; image(): {name, sha256, width, height} of the image open, null while none; studyId(): the study on show;
// makesTruth(): whether the tagger tags now; dragging(): whether a drag is under way; keys: the viewer's actions
// (add(spec)); drafts: truth_drafts.js's store; status and notice: the page's say; confirmBox: its question to the user;
// viewer(): the viewer, which rings an item; remoteLabel(): the remote store's name; readJSON and writeJSON: the shell's storage;
// version(): {site, code} of the page and the study's code, which a run records; author(): the email of who is
// signed in, null while nobody is, whom each new action is by
/** @param {TruthHistoryDeps} deps */
export function truthHistory({ $, drafts, keys, dragging, status, notice, confirmBox = (t) => confirm(t), image, studyId, makesTruth, viewer, remoteLabel, readJSON, writeJSON,
  version = () => null, author = () => null, drawn = () => {}, took = () => {} }) {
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
  const differsFromStore = () => { const now = active().map(sig); return !storeSigs || now.length !== storeSigs.length || now.some((x, k) => x !== /** @type {string[]} */ (storeSigs)[k]); };
  // an old store the study hands over (api.legacy): {model, count, from, forget}, and whether the log holds it as its base now
  let old = /** @type {OldStore | null} */ (null), oldTaken = false;
  // what the study said of each model, or document shown read-only, whether it is final
  /** @type {WeakMap<object, boolean>} */
  let finals = new WeakMap();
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
    return userCount(fresh) + tail.filter((x) => !/^(open|run|base)@/.test(x)).length + kept + (oldTaken ? /** @type {OldStore} */ (old).count : 0);
  };
  /** @param {string | null} when */
  const markSaved = (when) => { lastSaved = when; savedSigs = active().map(sig); };
  /** @param {GtAction} a */
  const describe = (a) => (module?.describe ? module.describe(a, 1, /** @type {ActionLog} */ (log).model) : a.type);

  function paint() {
    const on = rooted();
    const undo = /** @type {HTMLButtonElement} */ ($("#gt-undo")), redo = /** @type {HTMLButtonElement} */ ($("#gt-redo"));
    undo.hidden = redo.hidden = !on || !makesTruth();
    undo.disabled = !on || !/** @type {ActionLog} */ (log).canUndo; redo.disabled = !on || !/** @type {ActionLog} */ (log).canRedo;
    undo.dataset.help = `${!undo.disabled ? `Undo: ${describe(/** @type {GtAction} */ (active().at(-1)))}` : "Nothing to undo"} (Ctrl+Z)`;
    redo.dataset.help = `${!redo.disabled ? `Redo: ${describe(/** @type {ActionLog} */ (log).undone[0])}` : "Nothing to redo"} (Ctrl+Y)`;
    const earlier = on && !!old && !oldTaken;
    $("#gt-offers").hidden = !earlier;
    $("#gt-load-legacy").hidden = !earlier;
    if (earlier) $("#gt-load-legacy").dataset.help = `${/** @type {OldStore} */ (old).said ? `${nameOfCount(/** @type {OldStore} */ (old).said)}, ` : ""}${/** @type {OldStore} */ (old).from}`;
    editWindow?.paint(); drawn();
  }

  const editWindow = editHistory({ $, log: () => log, study: () => module, viewer, shown: () => rooted() && makesTruth(),
    goto: (n) => session.api.goto(n), clearAll: () => clearAll() });

  // the edits kept as the device's draft once they rest, while the user annotates
  /** @type {(why: GtWhy, action?: NewAction) => void} */
  const mutated = (why, action) => { paint(); notify(/** @type {ActionLog} */ (log).model, why, action); if (why !== "open" && makesTruth()) autosave(); };

  // the work in hand written as the device's draft of the image, taken as it stands now, before anything is awaited, so
  // that leaving the image straight after keeps what was on it
  const save = work.counting("the draft's save", async () => {
    const img = image();
    if (!module || !log || !img?.sha256 || log.model === null) return false;
    const actions = active().slice(), saved = new Date().toISOString(), sigs = actions.map(sig);
    // common: the SHA-256 of the store's file the draft is the same as, or null where it differs or that is not known
    /** @type {Draft} */
    const record = { study: studyId(), sha256: img.sha256, name: img.name, saved, count: userCount(actions), model: module.document(log.model), replay: replayState,
      common: !differsFromStore() ? storeSha : null };
    /** @param {unknown} e */
    const fail = (e) => { notice(`The draft could not be saved: ${/** @type {Error | undefined} */ (e)?.message || e}`); return false; };
    try { record.log = await writeHistory(actions, { columns: module.COLUMNS }); await drafts.put(record); } catch (e) { return fail(e); }
    if (image()?.sha256 !== img.sha256) return true;
    stored = record; lastSaved = saved; savedSigs = sigs;
    keepOld();
    paint();
    return true;
  });
  const autosave = settle(AUTOSAVE_MS, () => (unsaved() > 0 ? save() : null));
  // what is not yet in the draft written now
  const flush = () => { autosave.cancel(); return unsaved() > 0 ? save() : Promise.resolve(true); };

  // the old store is let go once a draft holds its base
  function keepOld() {
    if (!old || !oldTaken) return;
    const { forget } = old;
    old = null; oldTaken = false;
    try { forget?.(); } catch (e) { console.warn("shell.gt.legacy: the old store was not forgotten:", e); }
  }

  // a stored log and model taken as the image's, the replay checked; what: how the status line names it
  const take = work.counting("the stored history's replay", /** @type {(record: Pick<Draft, "log" | "model" | "saved">, what: string) => Promise<boolean>} */ async (record, what) => {
    const { replay, actions, error } = await check(/** @type {TruthModule} */ (module), record.log, record.model);
    try { /** @type {ActionLog} */ (log).load(actions); } catch (e) { notice(`${what} could not be loaded: ${/** @type {Error | undefined} */ (e)?.message || e}`); return false; }
    replayState = replay; markSaved(record.saved); oldTaken = false;
    // a history that does not replay is no error: the model saved is the one taken, only its edits are not undone one by one
    status(replay === "verified" ? `${what} loaded: replay verified, ${nameOfCount(userCount(actions))}.`
      : replay === "none" ? `${what} loaded.`
        : `${what} loaded. Its earlier edits can't be undone one by one: they were made by an earlier version of the study.`);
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
    const taken = await take(record, "Draft");
    if (taken) took("local");
    return taken;
  }

  // what Clear all history goes back to: the run it keeps, or the base that stands in for one
  const rootName = () => {
    const root = /** @type {RootAction | undefined} */ (active().findLast((a) => a.type === "run" || a.type === "base"));
    if (root?.type !== "base") return "the algorithm's output";
    return root.from?.earlier ? "the earlier edits" : root.from?.note ? root.from.note : "the stored ground truth";
  };

  const clearAll = work.counting("the history's clearing", async () => {
    const img = image();
    if (!log || !img) return;
    const goes = rootName();
    if (!confirmBox(`Clear all history on ${img.name}? This forgets your draft of this image on this device and goes back to ${goes}; anything you saved stays in ${remoteLabel()}.`)) return;
    try { if (img.sha256) await drafts.delete(studyId(), img.sha256); } catch (e) { notice(`The draft could not be cleared: ${/** @type {Error | undefined} */ (e)?.message || e}`); return; }
    log.clear();
    stored = null; replayState = "verified"; markSaved(null);
    status(`History cleared: back to ${goes}.`);
    mutated("clear");
  });

  const session = {
    // the controls and the window drawn again, as the role or the image changed what shows
    paint,
    /** @param {TruthModule | null} m */
    mount(m) {
      module = m; log = m ? actionLog(m, { author }) : null; replayState = "verified"; finals = new WeakMap(); storeSha = null;
      stored = null; lastSaved = null; savedSigs = []; old = null; oldTaken = false;
      paint();
    },
    leave() { autosave.cancel(); delete document.documentElement.dataset.gtLookup; module = null; log = null; stored = null; lastSaved = null; savedSigs = []; old = null; oldTaken = false; listeners.clear(); paint(); },
    // the image is open: the log starts with it, and a draft of it on this device is looked up (req/shell/ground-truth/draft-offer);
    // true when there is one
    opened: work.counting("the look for the image's draft", async () => {
      const mine = ++opening, img = image();
      autosave.cancel();
      if (!module || !img) { stored = null; lookup("done"); paint(); return false; }
      /** @type {ActionLog} */ (log).open({ name: img.name, sha256: img.sha256, width: img.width, height: img.height }, studyId());
      replayState = "verified"; stored = null; markSaved(null); old = null; oldTaken = false;
      lookup("pending");
      paint(); notify(null, "open");
      if (!img.sha256) { lookup("done"); return false; }
      const device = drafts.get(studyId(), img.sha256).catch((e) => {
        console.warn("the draft was not looked up:", e); status(`The draft of this image on this device could not be read: ${e?.message || e}`, true);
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
    // a newer model of the store taken as the image's, the replay checked, and the actions of this session it lacks replayed
    // on it (req/shell/extractions/save-safe): those whose target is gone are skipped, as a replay skips them, and only they
    // are unsaved. {replayed, skipped}: how many of them there were, and how many were skipped
    /**
     * @param {ModelDoc} doc
     * @param {GtAction[]} tail
     * @returns {Promise<{replayed: number, skipped: number} | null>}
     */
    async replayOnto(doc, tail) {
      if (!module || !log) return null;
      const { replay, actions } = await check(module, doc?.history, doc);
      try { log.load([...actions, ...tail]); } catch (e) { notice(`The newer model could not be loaded: ${/** @type {Error | undefined} */ (e)?.message || e}`); return null; }
      replayState = replay; lastSaved = await savedAt(doc); savedSigs = actions.map(sig); storeSigs = actions.map(sig); oldTaken = false;
      const skipped = tail.filter((_, k) => /** @type {ActionLog} */ (log).skipped.has(actions.length + k)).length;
      mutated("load");
      return { replayed: tail.length, skipped };
    },
    // the device's draft of the image open let go, as Clear all annotations does
    async discard() {
      const img = image();
      if (img?.sha256) await drafts.delete(studyId(), img.sha256);
      stored = null; markSaved(null);
    },
    undo() { if (log?.undo()) mutated("undo"); },
    redo() { if (log?.redo()) mutated("redo"); },
    save, load,
    unsaved,
    // whether the study keeps its ground truth as GT actions
    on: () => !!log,
    // whether the model is final, by the study's own rule (req/shell/ground-truth/final): the log's model, or, given doc, a
    // document shown read-only, its history aside; false where there is no model or the study cannot tell
    /** @param {ModelDoc} [doc] */
    final(doc) {
      const key = doc ?? log?.model;
      if (!module?.final || !key) return false;
      if (!finals.has(key)) {
        let is = false;
        try { const { history: _, ...plain } = doc ?? {}; is = !!module.final(doc ? module.load(plain) : key); } catch (e) { console.warn("whether the model is final could not be told:", e); }
        finals.set(key, is);
      }
      return finals.get(key);
    },
    // the file the person saves or exports: the study's document of the model, and the log that made it; named false, as
    // a batch run's file is, names no one as the author of an action
    /**
     * @param {{named?: boolean}} [options]
     * @returns {Promise<ModelDoc & {study: string, history: WrittenHistory}>}
     */
    async fileDoc({ named = true } = {}) {
      const doc = /** @type {TruthModule} */ (module).document(/** @type {object} */ (/** @type {ActionLog} */ (log).model));
      return { ...doc, study: studyTag(studyId(), doc, /** @type {TruthModule} */ (module).VERSION), history: await writeHistory(active(), { named, columns: /** @type {TruthModule} */ (module).COLUMNS }) };
    },
    // the columns the study's actions are written by, which reading a stored history as its actions needs
    columns: () => module?.COLUMNS,
    // a stored document with the work its history says was done on it, for the study to draw or judge it by
    withWork: work.counting("the stored history's replay", /** @type {<D extends ModelDoc | null | undefined>(doc: D) => Promise<D>} */ async (doc) => (module ? withWork(module, doc) : doc)),
    api: {
      /**
       * @param {NewAction} action
       * @returns {object | null}
       */
      act(action) {
        if (!log) { console.warn("shell.gt.act: this study keeps no GT actions"); return null; }
        /** @type {{skip?: string, model?: object}} */
        let r;
        try { r = log.act(action); } catch (e) { console.warn("shell.gt.act:", /** @type {Error} */ (e).message); return null; }
        if (r.skip) { console.warn("a GT action was not recorded:", r.skip); return null; }
        mutated("act", action);
        return /** @type {object} */ (r.model);
      },
      /** @param {GtRun} run */
      ran(run) {
        if (!log) return;
        log.ran({ ...run, version: run.version ?? version() }); mutated("run");
      },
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
      // a document from before the log, taken as the log's base
      /**
       * @param {ModelDoc} doc
       * @param {GtBaseFrom} [from]
       */
      base(doc, from) {
        if (!log) return;
        log.load([...active(), { type: "base", at: new Date().toISOString(), model: modelOf(doc), from: from ?? {} }]);
        mutated("load");
      },
      // what the study kept of the tagger's edits before it kept GT actions, offered as Load earlier edits: {model: the study's
      // document, count: how many edits it holds, from: what to call it, forget(): removes the old store, which the shell calls
      // once a draft holds it}, or {actions, from, forget} where the store is the GT actions it implies; null withdraws the offer
      /** @param {LegacyOffer | null | undefined} offer */
      legacy(offer) {
        // taken already, by this mount of the study or the one before it in the same session, it stays taken
        if (!log || oldTaken) return;
        const from = String(offer?.from ?? "an earlier store");
        old = offer?.actions?.length ? { actions: offer.actions, said: offer.actions.length, count: 0, from, forget: offer.forget }
          : offer?.model ? { model: offer.model, said: offer.count ?? 1, count: offer.count ?? 1, from, forget: offer.forget } : null;
        oldTaken = false;
        paint();
      },
      /** @param {number} n */
      goto(n) { if (log) { log.goto(n); mutated("goto"); } },
      clear() { if (log) { log.clear(); mutated("clear"); } },
    },
  };

  // the old store's GT actions recorded on the model as it stands, each the tagger's own from now; one that does not fit is left out
  const takeActions = () => {
    let n = 0;
    for (const a of /** @type {OldActions} */ (old).actions) {
      try { if (!/** @type {{skip?: string}} */ (/** @type {ActionLog} */ (log).act({ ...a, at: undefined })).skip) n++; } catch (e) { console.warn("shell.gt.legacy:", /** @type {Error} */ (e).message); }
    }
    if (!n) { status(`None of the earlier edits fits what is here now: ${/** @type {OldStore} */ (old).from}.`, true); return; }
    oldTaken = true;
    status(`Earlier edits loaded, ${nameOfCount(n)}: ${/** @type {OldStore} */ (old).from}.`);
    mutated("act");
  };
  // the old store taken as the log's base, after asking when actions are not saved
  const takeOld = () => {
    if (!log || !old || oldTaken) return;
    if (old.actions) return takeActions();
    if (!mayReplace("the earlier edits")) return;
    log.load([...active(), { type: "base", at: new Date().toISOString(), model: modelOf(old.model), from: { note: old.from, earlier: true } }]);
    oldTaken = true; replayState = "verified"; markSaved(null);
    status(`Earlier edits loaded as a base: ${old.from}.`);
    mutated("load");
  };
  $("#gt-load-legacy").onclick = takeOld;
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
