// The annotator's session of GT actions on the image open (req/shell/ground-truth/history): the log and its model live in
// the page while the user annotates, the GT box's Undo, Redo and Save Draft controls drive it, and a draft on this device
// is offered back by Load draft. The study reaches it as shell.gt. The log itself, and what replays it, are
// truth_actions.js; the drafts' storage is truth_drafts.js; the Edit History window is edit_history.js.
"use strict";
import { actionLog, check, writeHistory, bare } from "./truth_actions.js";
import { editHistory } from "./edit_history.js";
import { work } from "./pending.js";

const pad = (n) => String(n).padStart(2, "0");
const clock = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const isUser = (a) => a.type !== "open" && a.type !== "run" && a.type !== "base";
const nameOfCount = (n) => `${n} action${n === 1 ? "" : "s"}`;
const sig = (a) => `${a.type}@${a.at}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const stamp = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${clock(iso)}`; };

// drawn(): told each time the controls are drawn again; image(): {name, sha256, width, height} of the image open, null while none; studyId(): the study on show;
// makesTruth(): whether the tagger tags now; dragging(): whether a drag is under way; keys: the viewer's actions
// (add(spec)); drafts: truth_drafts.js's store; status and notice: the page's say; confirmBox: its question to the user;
// viewer(): the viewer, which rings an item; remoteLabel(): the remote store's name; readJSON and writeJSON: the shell's storage;
// submission(): the person's own extraction of the image open in the remote store, {id, modified} or null, looked up as the
// image opens; readSubmission(id): its file, parsed; version(): {site, code} of the page and the study's code, which a run records; author(): the email of who is
// signed in, null while nobody is, whom each new action is by
export function truthHistory({ $, drafts, keys, dragging, status, notice, confirmBox = (t) => confirm(t), image, studyId, makesTruth, viewer, remoteLabel, readJSON, writeJSON,
  submission = async () => null, readSubmission = async () => { throw new Error("no store"); }, version = () => null, author = () => null, drawn = () => {}, took = () => {} }) {
  let module = null, log = null, replayState = "verified";
  // what the device's draft of the image open held when last seen, the saved time of the one this visit loaded or saved,
  // and the actions in force then
  let stored = null, lastSaved = null, savedSigs = [], opening = 0;
  // the model as the store holds it, its actions' signatures, once loaded from the store or uploaded there; null where
  // the store's copy is not known to be the one in hand (req/shell/extractions/save)
  let storeSigs = null;
  const asStore = () => { storeSigs = active().map(sig); };
  const differsFromStore = () => { const now = active().map(sig); return !storeSigs || now.length !== storeSigs.length || now.some((x, k) => x !== storeSigs[k]); };
  // an old store the study hands over (api.legacy): {model, count, from, forget}, and whether the log holds it as its base now
  let old = null, oldTaken = false;
  // the person's own extraction in the remote store, as the image's opening found it: {id, modified}
  let filed = null;
  // what the study said of each model, or document shown read-only, whether it is final
  let finals = new WeakMap();
  const listeners = new Set();
  // the page's root says whether the look for the open image's draft is under way or over, for a test to wait on
  const lookup = (state) => { document.documentElement.dataset.gtLookup = state; };
  const rooted = () => !!log && active().some((a) => a.type === "run" || a.type === "base");

  const notify = (model, why) => { for (const l of [...listeners]) l.fn(model, why); };
  const active = () => (log ? log.actions : []);
  const userCount = (list) => list.filter(isUser).length;
  // how many actions a draft holds: as it says, or for one kept before it said, counted in its log
  const heldBy = (record) => record.count ?? (Array.isArray(record.log) ? userCount(record.log) : 0);
  // the actions in force that differ from those last saved or loaded: those saved and no longer in force, and those in force
  // and not saved, only the tagger's own counted
  const unsaved = () => {
    const now = active();
    let k = 0;
    while (k < now.length && k < savedSigs.length && sig(now[k]) === savedSigs[k]) k++;
    const tail = savedSigs.slice(k), fresh = now.slice(k);
    const runs = (list) => list.filter((x) => /^(run|base)@/.test(typeof x === "string" ? x : sig(x))).length;
    // once something was saved, a run or base after it is a change to it, and a run is counted once however many it replaced
    const kept = savedSigs.some((x) => /^(run|base)@/.test(x)) ? Math.max(runs(fresh), runs(tail)) : 0;
    return userCount(fresh) + tail.filter((x) => !/^(open|run|base)@/.test(x)).length + kept + (oldTaken ? old.count : 0);
  };
  const markSaved = (when) => { lastSaved = when; savedSigs = active().map(sig); };
  const describe = (a) => (module?.describe ? module.describe(a, 1, log.model) : a.type);

  function paint() {
    const on = rooted();
    const undo = $("#gt-undo"), redo = $("#gt-redo"), n = on ? unsaved() : 0;
    undo.hidden = redo.hidden = !on || !makesTruth();
    undo.disabled = !on || !log.canUndo; redo.disabled = !on || !log.canRedo;
    undo.title = `${!undo.disabled ? `Undo: ${describe(active().at(-1))}` : "Nothing to undo"} (Ctrl+Z)`;
    redo.title = `${!redo.disabled ? `Redo: ${describe(log.undone[0])}` : "Nothing to redo"} (Ctrl+Y)`;
    $("#gt-unsaved").hidden = !n; $("#gt-unsaved").textContent = n ? `· ${n} unsaved` : "";
    $("#gt-save-draft").disabled = !on || !n;
    const offer = $("#gt-load-draft"), offered = !!stored && stored.saved !== lastSaved, earlier = on && !!old && !oldTaken, sent = !!filed;
    $("#gt-offers").hidden = !offered && !earlier && !sent;
    $("#gt-load-submission").hidden = !sent;
    if (sent) $("#gt-load-submission").textContent = `${filed.model ? "Load the model" : "Load your Analysis File"}${filed.modified ? ` · saved ${stamp(filed.modified)}` : ""}`;
    offer.hidden = !offered;
    offer.textContent = offered ? `Load draft · saved ${clock(stored.saved)}, ${nameOfCount(heldBy(stored))}` : "";
    $("#gt-load-legacy").hidden = !earlier;
    if (earlier) $("#gt-load-legacy").title = `${old.said ? `${nameOfCount(old.said)}, ` : ""}${old.from}`;
    editWindow?.paint(); drawn();
  }

  const editWindow = editHistory({ $, log: () => log, study: () => module, viewer, shown: () => rooted() && makesTruth(),
    goto: (n) => session.api.goto(n), clearAll: () => clearAll() });

  const mutated = (why) => { paint(); notify(log.model, why); };

  const save = work.counting("the draft's save", async ({ ask = true } = {}) => {
    const img = image();
    if (!module || !log || !img?.sha256 || log.model === null) return false;
    const fail = (e) => { notice(`The draft could not be saved: ${e?.message || e}`); return false; };
    let existing;
    try { existing = await drafts.get(studyId(), img.sha256); } catch (e) { return fail(e); }
    if (ask && existing && existing.saved !== lastSaved
      && !confirmBox(`Replace the draft saved at ${clock(existing.saved)}, with ${nameOfCount(heldBy(existing))}?`)) return false;
    const record = { study: studyId(), sha256: img.sha256, name: img.name, saved: new Date().toISOString(),
      log: await writeHistory(active()), count: userCount(active()), model: module.document(log.model), replay: replayState };
    try { await drafts.put(record); } catch (e) { return fail(e); }
    stored = record; markSaved(record.saved);
    keepOld();
    paint();
    status(`Draft saved: ${nameOfCount(record.count)}.`);
    return true;
  });

  // the old store is let go once a draft holds its base
  function keepOld() {
    if (!old || !oldTaken) return;
    const { forget } = old;
    old = null; oldTaken = false;
    try { forget?.(); } catch (e) { console.warn("shell.gt.legacy: the old store was not forgotten:", e); }
  }

  // a stored log and model taken as the image's, the replay checked; what: how the status line names it
  const take = work.counting("the stored history's replay", async (record, what) => {
    const { replay, actions, error } = await check(module, record.log, record.model);
    try { log.load(actions); } catch (e) { notice(`${what} could not be loaded: ${e?.message || e}`); return false; }
    replayState = replay; markSaved(record.saved); oldTaken = false;
    status(replay === "verified" ? `${what} loaded: replay verified, ${nameOfCount(userCount(actions))}.`
      : replay === "none" ? `${what} loaded as a base: it held no history.`
        : `${what} loaded as a base: its history did not replay to what was saved${error ? ` (${error})` : ""}.`, replay === "mismatch");
    mutated("load");
    return true;
  });
  // whether what is in the log may be replaced, unsaved actions being asked about first
  const mayReplace = (what) => unsaved() === 0 || confirmBox(`Loading ${what} replaces your ${unsaved()} unsaved action${unsaved() === 1 ? "" : "s"}. Load it?`);

  async function load(record) {
    if (!module || !log || !mayReplace("the draft")) return false;
    const taken = await take(record, "Draft");
    if (taken) took("local");
    return taken;
  }

  // the person's own extraction, read now, the one download
  const loadSubmission = work.counting("the Analysis File's load", async () => {
    if (!module || !log || !filed || !mayReplace("your Analysis File")) return false;
    const { id, modified } = filed;
    let doc;
    try { doc = await readSubmission(id); } catch (e) { notice(`Your Analysis File could not be read: ${e?.message || e}`); return false; }
    const taken = await take({ log: doc?.history, model: doc, saved: modified }, "Your Analysis File");
    if (taken) { filed = null; paint(); took("stored"); }
    return taken;
  });

  // what Clear all history goes back to: the run it keeps, or the base that stands in for one
  const rootName = () => {
    const root = active().findLast((a) => a.type === "run" || a.type === "base");
    if (root?.type !== "base") return "the algorithm's output";
    return root.from?.earlier ? "the earlier edits" : root.from?.note ? root.from.note : "the stored ground truth";
  };

  const clearAll = work.counting("the history's clearing", async () => {
    const img = image();
    if (!log || !img) return;
    const goes = rootName();
    if (!confirmBox(`Clear all history on ${img.name}? This forgets your draft of this image on this device and goes back to ${goes}; anything you saved stays in ${remoteLabel()}.`)) return;
    try { if (img.sha256) await drafts.delete(studyId(), img.sha256); } catch (e) { notice(`The draft could not be cleared: ${e?.message || e}`); return; }
    log.clear();
    stored = null; replayState = "verified"; markSaved(null);
    status(`History cleared: back to ${goes}.`);
    mutated("clear");
  });

  const session = {
    // the controls and the window drawn again, as the role or the image changed what shows
    paint,
    mount(m) {
      module = m; log = m ? actionLog(m, { author }) : null; replayState = "verified"; finals = new WeakMap();
      stored = null; lastSaved = null; savedSigs = []; old = null; oldTaken = false; filed = null;
      paint();
    },
    leave() { delete document.documentElement.dataset.gtLookup; module = null; log = null; stored = null; lastSaved = null; savedSigs = []; old = null; oldTaken = false; filed = null; listeners.clear(); paint(); },
    // the image is open: the log starts with it, and a draft of it on this device is looked up, and for a tagger their own
    // submission in the remote store (req/shell/ground-truth/draft-offer); true when either is to offer
    opened: work.counting("the look for the image's draft", async () => {
      const mine = ++opening, img = image();
      filed = null;
      if (!module || !img) { stored = null; lookup("done"); paint(); return false; }
      log.open({ name: img.name, sha256: img.sha256, width: img.width, height: img.height }, studyId());
      replayState = "verified"; stored = null; markSaved(null); old = null; oldTaken = false;
      lookup("pending");
      paint(); notify(null, "open");
      if (!img.sha256) { lookup("done"); return false; }
      const device = drafts.get(studyId(), img.sha256).catch((e) => {
        console.warn("the draft was not looked up:", e); status(`The draft of this image on this device could not be read: ${e?.message || e}`, true);
        return null;
      });
      const sent = !makesTruth() ? null : submission().catch((e) => {
        console.warn("the submission was not looked up:", e); status(`Your Analysis File of this image could not be looked up: ${e?.message || e}`, true);
        return null;
      });
      const [d, s] = await Promise.all([device, sent]);
      if (mine !== opening) return false;
      stored = d; filed = s;
      lookup("done");
      paint();
      return !!stored || !!filed;
    }),
    // edit mode entered in place (req/shell/analysis/modes): the person's own submission looked up, as an opening in edit
    // mode looks it up (req/shell/ground-truth/draft-offer)
    edited: work.counting("the look for the image's submission", async () => {
      const mine = opening;
      if (!module || !image()?.sha256 || filed || !makesTruth()) return;
      const s = await submission().catch((e) => {
        console.warn("the submission was not looked up:", e); status(`Your Analysis File of this image could not be looked up: ${e?.message || e}`, true);
        return null;
      });
      if (mine !== opening || !module) return;
      filed = s;
      paint();
    }),
    // the person's extraction has just landed in the remote store: nothing there is older than the work, so it is not offered
    submitted() { filed = null; asStore(); paint(); },
    // whether the model in hand differs from the store's copy, so that Update Model has something to send
    differsFromStore,
    // whether the image open may be left: actions not yet saved are asked about first
    leaving(what) {
      const n = makesTruth() ? unsaved() : 0;
      return !n || confirmBox(`Your ${n} unsaved action${n === 1 ? "" : "s"} on ${image()?.name || "this image"} will be lost${what ? ` if you ${what}` : ""}. Go on?`);
    },
    // the draft this device holds of the image open, {saved, count} (its time and how many actions it holds), or null; known
    // once the look for it has ended (the page's `data-gt-lookup`)
    draft: () => (stored ? { saved: stored.saved, count: heldBy(stored) } : null),
    // the draft taken as the image's, as Continue local annotation work does
    async loadDraft() { return stored ? load(stored) : false; },
    // a ground-truth document of the store taken as the image's, its history replayed where it holds one: what: how the status line names it
    async loadDocument(doc, what, { fromStore = false } = {}) {
      if (!module || !log || !mayReplace(`the ${what.toLowerCase()}`)) return false;
      const taken = await take({ log: doc?.history, model: doc, saved: doc?.created || new Date().toISOString() }, what);
      if (taken) { storeSigs = null; if (fromStore) asStore(); paint(); }
      return taken;
    },
    // a newer model of the store taken as the image's, the replay checked, and the actions of this session it lacks replayed
    // on it (req/shell/extractions/save-safe): those whose target is gone are skipped, as a replay skips them, and only they
    // are unsaved. {replayed, skipped}: how many of them there were, and how many were skipped
    async replayOnto(doc, tail) {
      if (!module || !log) return null;
      const { replay, actions } = await check(module, doc?.history, doc);
      try { log.load([...actions, ...tail]); } catch (e) { notice(`The newer model could not be loaded: ${e?.message || e}`); return null; }
      replayState = replay; lastSaved = doc?.created ?? null; savedSigs = actions.map(sig); storeSigs = actions.map(sig); oldTaken = false; filed = null;
      const skipped = tail.filter((_, k) => log.skipped.has(actions.length + k)).length;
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
    // the last of the tagger's own actions in force, {by, at} (by null where no one is named), or null where there is none
    lastEdit() { const a = active().filter(isUser).at(-1); return a ? { by: a.by ?? null, at: a.at ?? null } : null; },
    // whether the study keeps its ground truth as GT actions
    on: () => !!log,
    // whether the model is final, by the study's own rule (req/shell/ground-truth/final): the log's model, or, given doc, a
    // document shown read-only, its history aside; false where there is no model or the study cannot tell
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
    async fileDoc({ named = true } = {}) {
      const doc = module.document(log.model), { replay } = await check(module, active(), doc), { format, deflate } = await writeHistory(active(), { named });
      return { ...doc, history: { format, replay, deflate } };
    },
    api: {
      act(action) {
        if (!log) { console.warn("shell.gt.act: this study keeps no GT actions"); return null; }
        let r;
        try { r = log.act(action); } catch (e) { console.warn("shell.gt.act:", e.message); return null; }
        if (r.skip) { console.warn("a GT action was not recorded:", r.skip); return null; }
        mutated("act");
        return r.model;
      },
      ran(run) {
        if (!log) return;
        log.ran({ ...run, version: run.version ?? version() }); mutated("run");
        const left = log.model?.dropped?.length ?? 0;
        if (left) status(`This run has no item for ${left} earlier decision${left === 1 ? "" : "s"} or edit${left === 1 ? "" : "s"}, which ${left === 1 ? "was" : "were"} left out.`, true);
      },
      model: () => log?.model ?? null,
      document: () => (log?.model ? module.document(log.model) : null),
      count: () => log?.count ?? 0,
      // fn(model, why) after each change, why one of open, run, act, undo, redo, goto, load, clear; until signal ends it
      on(fn, signal) {
        const l = { fn };
        listeners.add(l);
        signal?.addEventListener("abort", () => listeners.delete(l));
      },
      // a document from before the log, taken as the log's base
      base(doc, from) {
        if (!log) return;
        log.load([...active(), { type: "base", at: new Date().toISOString(), model: bare(doc), from: from ?? {} }]);
        mutated("load");
      },
      // what the study kept of the tagger's edits before it kept GT actions, offered as Load earlier edits: {model: the study's
      // document, count: how many edits it holds, from: what to call it, forget(): removes the old store, which the shell calls
      // once a draft holds it}, or {actions, from, forget} where the store is the GT actions it implies; null withdraws the offer
      legacy(offer) {
        // taken already, by this mount of the study or the one before it in the same session, it stays taken
        if (!log || oldTaken) return;
        const from = String(offer?.from ?? "an earlier store");
        old = offer?.actions?.length ? { actions: offer.actions, said: offer.actions.length, count: 0, from, forget: offer.forget }
          : offer?.model ? { model: offer.model, said: offer.count ?? 1, count: offer.count ?? 1, from, forget: offer.forget } : null;
        oldTaken = false;
        paint();
      },
      goto(n) { if (log) { log.goto(n); mutated("goto"); } },
      clear() { if (log) { log.clear(); mutated("clear"); } },
    },
  };

  // the old store's GT actions recorded on the model as it stands, each the tagger's own from now; one that does not fit is left out
  const takeActions = () => {
    let n = 0;
    for (const a of old.actions) {
      try { if (!log.act({ ...a, at: undefined }).skip) n++; } catch (e) { console.warn("shell.gt.legacy:", e.message); }
    }
    if (!n) { status(`None of the earlier edits fits what is here now: ${old.from}.`, true); return; }
    oldTaken = true;
    status(`Earlier edits loaded, ${nameOfCount(n)}: ${old.from}.`);
    mutated("act");
  };
  // the old store taken as the log's base, after asking when actions are not saved
  const takeOld = () => {
    if (!log || !old || oldTaken) return;
    if (old.actions) return takeActions();
    if (unsaved() > 0 && !confirmBox(`Loading the earlier edits replaces your ${unsaved()} unsaved action${unsaved() === 1 ? "" : "s"}. Load them?`)) return;
    log.load([...active(), { type: "base", at: new Date().toISOString(), model: bare(old.model), from: { note: old.from, earlier: true } }]);
    oldTaken = true; replayState = "verified"; markSaved(null);
    status(`Earlier edits loaded as a base: ${old.from}.`);
    mutated("load");
  };
  $("#gt-load-legacy").onclick = takeOld;
  $("#gt-undo").onclick = () => session.undo();
  $("#gt-redo").onclick = () => session.redo();
  $("#gt-save-draft").onclick = () => save();
  $("#gt-load-draft").onclick = () => { if (stored) load(stored); };
  $("#gt-load-submission").onclick = () => loadSubmission();
  const spec = (id, label, codes, control, hint) => ({ id, label, keys: codes, kind: "press", legend: false, control, hint, active: () => !dragging() });
  keys.add(spec("gt-undo", "Undo", ["Ctrl+KeyZ", "Meta+KeyZ"], "#gt-undo"));
  // Ctrl+Y is the one its button says, the shortest of the three
  keys.add(spec("gt-redo", "Redo", ["Ctrl+Shift+KeyZ", "Meta+Shift+KeyZ", "Ctrl+KeyY"], "#gt-redo", "Ctrl+Y"));
  addEventListener("beforeunload", (e) => { if (makesTruth() && unsaved() > 0) { e.preventDefault(); e.returnValue = ""; } });
  return session;
}
