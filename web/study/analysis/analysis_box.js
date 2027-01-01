// The Analysis box of the left bar (req/shell/annotate/choice, req/shell/analysis/start, req/shell/extractions/list, req/shell/extractions/save,
// req/shell/ground-truth/tasks): Start, Load and its dialog of the store's Analysis Files of the image,
// one shown read-only, the Analysis Tasks, Unload analysis, the Upload dialog with the saves waiting for the network, and Download Analysis on
// the box's header. The shell owns the mode (annotating, its route, what is on view) and hands it here with the study and the image on show,
// the sign-in and the store, the study's steps, what mounts the study again and what changes the mode in place.
"use strict";
import { truthTasks } from "./truth_tasks.js";
import { algorithmChoice } from "./algorithm_choice.js";
import { work } from "../../base/pending.js";
import { annotateChoice } from "./annotate_choice.js";
import { frozen } from "../../shell/stages.js";
import { stageFrom } from "../../shell/study_stage.js";
import { keepModel } from "../../shell/remembered_files.js";
import { popup } from "../../base/placement.js";
import { cell as csvCell } from "../../models/summary_download.js";
import { historyKey, marksOf, REPEATED } from "../../models/truth_folders.js";
import { lockedFile, lockIcon } from "../../models/lock.js";
import { lastBy } from "../../models/truth_actions.js";
import { modelText, parseModel } from "../../models/model_file.js";
import { put, redraw, redrawHTML } from "../../base/redrawn.js";
import { html } from "../../base/dom.js";
import { ofFile } from "../../shell/status_line.js";
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @import { Moved } from "../../models/truth_folders.js" */
/** @import { TruthSubmission } from "../study_contract.js" */
/** @import { SeenSource } from "../truth/truth_tagger.js" */
/** @import { AnalysisShell, Route, Viewing } from "./analysis_shell.js" */
/** @typedef {{key: string, by: string | null, at: string | null, told?: boolean}} Known */
/** @typedef {{id: string, sha: string | null, locked: boolean, ask?: undefined} | {ask: true, locked: false, id?: undefined, sha?: undefined}} Common */
/** @typedef {{study: string, sha256: string, name: string, source: SeenSource | null, doc: ModelDoc, base: string | null, known?: string | null}} Waiting */

// the saves the store did not take, waiting on this device for the next click online (req/shell/annotate/survives)
export const OUTBOX = "rauntruth-gt-outbox";

/** @param {AnalysisShell} shell */
export function analysisBox(shell) {
  const { $, remote, icon, outline, status, REPO, signIn, st, truth, stageAllows, showBoxes, log, restudyHeld, editing, page, makesTruth, drawSteps, notice, readJSON,
    writeJSON, noteSaved, savedHere, maySave, mayManage, step, working, saveFile, holdView, calls } = shell;
  // the study's ground-truth tasks in the left bar (req/shell/ground-truth/tasks)
  // started: a model loaded (a draft, a file, the store's) carries the run it stands on, so whether the study's first step
  // was done in this visit matters only for one being made from the study's empty model
  const loaded = () => shell.gtSession.on() && !!shell.gtSession.api.model() && !shell.gtSession.api.blank();
  const tasks = truthTasks({ $, icon, started: () => { const first = shell.manifest?.phases[0]?.key; return !first || loaded() || !!shell.steps.find((p) => p.key === first)?.done; },
    heardBy: (on) => shell.view?.tagged?.(on), restated: () => shell.drawEdges(),
    // Update Common Model has something to send only where the model differs from the store's copy (owner, 2026-11-29)
    changed: () => !shell.gtSession.on() || shell.gtSession.differsFromStore(), locked: () => !!commonOf()?.locked, held: (patch) => shell.held(patch) });

  const algorithms = algorithmChoice({ $, outline, failed: shell.failed, repo: REPO });

  // the image's model on the store as this page last loaded or saved it, by the image's SHA-256: {key: its historyKey, by: who
  // made its last action, or null, at: when it was saved} (req/shell/extractions/save-safe)
  const savedBy = work.counting("who saved a model", lastBy);
  /** @type {Map<string, Known>} */
  const known = new Map();
  /**
   * @param {string} sha
   * @param {ModelDoc | null | undefined} doc
   */
  async function knew(sha, doc) {
    /** @type {{by: string | null, at?: string | null}} */
    const last = await savedBy(doc?.history).catch(() => ({ by: null }));
    known.set(sha, { key: historyKey(doc), by: last.by ?? null, at: last.at ?? null });
  }
  const knownKey = (sha = st.sha) => known.get(sha)?.key ?? null;
  // an Analysis File read for the image open, the model's remembered as the one this page loaded
  /**
   * @param {string} id
   * @param {boolean} [model]
   */
  async function readStored(id, model) {
    const doc = await truth.read(id);
    if (model ?? id === commonOf()?.id) await knew(st.sha, doc);
    return doc;
  }
  // the image's model on the store, as its opening found it: {id, sha: its file's SHA-256 or null, locked: whether its owner locked it}; {ask: true} where the
  // store was not asked, the user signed out; or null where there is none or it cannot be asked
  // a model this page just saved for the image of SHA-256 sha, its file r.id, is the image's model as the store would now list it,
  // unlocked, as a save is refused where it is locked
  /** @type {(sha: string, r: {id: string, sha: string | null}) => void} */
  const stored = (sha, r) => {
    if (sha !== st.sha) return;
    const l = shell.listedFor;
    shell.listedFor = r.id ? { sha, found: { ...(l?.sha === sha ? l.found : {}), model: { id: r.id, sha: r.sha ?? null } }, locked: false } : null;
  };
  /** @returns {Common | null} */
  const commonOf = () => {
    const l = shell.listedFor;
    if (l?.sha === st.sha) return l.found?.model ? { id: l.found.model.id, sha: l.found.model.sha ?? null, locked: !!l.locked } : null;
    return !signIn.signedIn() && st.sha && !listHeld() ? { ask: true, locked: false } : null;
  };

  // Whether the user may read the study's root, as the studies' list last said: the list shows who made each extraction to them, and to
  // someone who is not one only the marked, by algorithm version or by hand (req/shell/extractions/outsiders). Not known counts as not.
  const isMember = () => !!shell.manifest && signIn.signedIn() && !!shell.memberIds?.includes(shell.manifest.id);
  // why the store cannot be asked for the image's Analysis Files, "" where it can
  const listHeld = () => (!remote.owns(st.source) ? `Only an image from ${remote.label} has Analysis Files there.`
    : document.documentElement.classList.contains("offline") ? "Needs the internet: you are offline." : "");
  // Whether the store holds the image's model, asked as it opens (req/shell/extractions/list), so that Load Common Model shows
  // only where it does: one request, signed in and online. Signed out the store is asked at its press.
  async function wantList() {
    if (!shell.manifest || !stageAllows("annotate") || !st.img || !st.sha || shell.annotating || shell.storeList || listHeld() || !signIn.signedIn()) return;
    await lookCommon();
  }
  // the same look begun for an image before it opens, beside its download (req/shell/study/early-reads), which the look as it
  // opens then takes in place of asking again: image {name, sha256, source}
  /** @type {{ id: string, sha: string, name: string, found: ReturnType<typeof truth.holds> } | null} */
  let early = null;
  /** @param {{ name: string, sha256: string, source: { id: string } & SeenSource }} image */
  function lookEarly(image) {
    early = { id: image.source.id, sha: image.sha256, name: image.name, found: truth.holds(image) };
    early.found.catch(() => {});
    return early.found;
  }
  /** @param {string} sha */
  const lookedEarly = (sha) => {
    const e = early; early = null;
    return e && e.id === st.source?.id && e.sha === sha && e.name === st.fileName ? e.found : null;
  };
  // what the store holds of the image open, and the study file's mark on its model, GT or Official, read from the study file
  // already in hand; true once known
  async function lookCommon() {
    const mine = ++shell.listing, sha = st.sha;
    shell.storeList = { busy: true }; drawAnnotate();
    let found;
    try { found = await (lookedEarly(sha) ?? truth.holds({ name: st.fileName, sha256: sha, source: st.source })); } catch (e) {
      console.warn("the store was not asked for the image's Analysis Files:", e);
      if (mine === shell.listing) { shell.storeList = { failed: `The Analysis Files of this image could not be looked up: ${/** @type {Error} */ (e).message || e}` }; drawAnnotate(); }
      return false;
    }
    if (mine !== shell.listing) return false;
    const marks = found?.model ? marksOf(await truth.marks().catch(() => ({})), sha) : {};
    if (mine !== shell.listing) return false;
    shell.listedFor = { sha, found, locked: !!found?.model && lockedFile(marks) === found.model.id };
    shell.storeList = found ? { found } : { rows: [] }; drawAnnotate();
    return true;
  }
  // a stored annotation drawn read-only through the study's showTruth, its final results alone
  // Load Common Model (req/shell/annotate/choice): the image's model on the store read now and drawn read-only; signed out,
  // the store asked first whether there is one
  async function loadCommon() {
    if (commonOf()?.ask && !(await lookCommon())) return;
    const c = commonOf(), mine = shell.listing;
    if (!c && shell.listedFor?.sha === st.sha) return status(`This image has no common model on ${remote.label} yet.`);
    if (!c || shell.annotating || !st.img) return;
    // the read held over the image, and said beside the store's logo while it is under way
    let doc;
    holdView(true, `Loading the common model from ${remote.short}…`);
    try { doc = await calls.during("store", "the common model", () => readStored(/** @type {string} */ (c.id), true)); } catch (e) { return shell.failed("Common model not read", e); } finally { holdView(false); }
    const held = doc;
    doc = await shell.gtSession.withWork(doc);
    if (!doc || mine !== shell.listing || shell.annotating || !st.img) return;
    showRead(doc, `the common model${c.locked ? ", locked" : ""}`, /** @type {string} */ (c.id), "stored", held);
    if (shell.manifest && st.sha) keepModel(signIn, shell.manifest.id, st.sha, /** @type {string} */ (c.id));
  }
  // an analysis document drawn read-only, in view mode (req/shell/analysis/modes): label names it, id is its file in the
  // store or null, from: where it came from, "stored" | "file", held: the document as it was read, which a download gives
  /** @type {(doc: ModelDoc) => ModelDoc} */
  const withoutHistory = ({ history: _, ...plain }) => plain;
  /**
   * @param {ModelDoc} doc
   * @param {string} label
   * @param {string | null} id
   * @param {Viewing["from"]} from
   * @param {ModelDoc} held
   */
  function showRead(doc, label, id, from, held) {
    const says = shell.study.showTruth?.(withoutHistory(doc)) ?? "";
    /** @type {Viewing} */
    const viewing = shell.viewing = { label, doc, id, counts: typeof says === "string" ? says : "", from, held };
    if (typeof says !== "string") says.then((counts) => { viewing.counts = counts; if (shell.viewing === viewing) drawAnnotate(); });
    showBoxes(); drawAnnotate();
    status(`Loaded ${label}, read-only.`);
    log.add("analysis.view", from);
  }
  // Open file (req/shell/analysis/from-file): an analysis file from this computer, read-only, refused where it names another image
  const openFile = work.counting("an analysis file opening", async (/** @type {File | undefined} */ file) => {
    if (!file || !st.img || shell.annotating) return;
    let doc;
    try { doc = parseModel(await file.text()); } catch (e) {
      // a file that is not JSON at all says so plainly; the page's own reasons, a format or a newer version, are told
      return status(ofFile(file.name, "not loaded: not a readable analysis file"), true, { full: e instanceof SyntaxError ? `${file.name} is not an analysis file.` : `${file.name} is not an analysis file: ${/** @type {Error} */ (e).message || e}` });
    }
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) return status(ofFile(file.name, "not loaded: not a readable analysis file"), true);
    const of = doc.image?.sha256;
    if (of && of !== st.sha) return status(ofFile(file.name, "not loaded: it is for another image"), true, { full: `${file.name} is the analysis of another image${/** @type {Record<string, unknown>} */ (doc.image).name ? `, ${/** @type {Record<string, unknown>} */ (doc.image).name}` : ""}: nothing was loaded.` });
    const held = doc;
    doc = await shell.gtSession.withWork(doc);
    if (!doc || !st.img || shell.annotating) return;
    showRead(doc, file.name, null, "file", held);
  });
  $("#annotate-file").onclick = () => $("#annotate-file-input").click();
  $("#annotate-file-input").onchange = (e) => { const f = /** @type {HTMLInputElement & {files: FileList}} */ (e.target).files[0]; /** @type {HTMLInputElement} */ (e.target).value = ""; openFile(f); };
  // annotation mode entered: the study mounted again on the same image, in it; then() runs once the image is open
  /**
   * @param {Route} how
   * @param {() => void} then
   */
  function enterAnnotating(how, then) {
    if (!st.img || shell.annotating) return;
    shell.annotating = true; shell.route = how; shell.resume = { then };
    log.add("analysis.from", how);
    restudyHeld();
  }
  // Enter Edit Mode and Back to View Mode (req/shell/analysis/modes): the model on view taken into edit mode, or the edited
  // model back to view mode, in place, the study and the session kept as they are; leaving edit mode keeps what was unsaved
  // as the device's draft. A model shown read-only is loaded into the session first, in place too.
  async function toggleEdit() {
    if (!(await mayEditOver())) return;
    if (!st.img || !stageAllows("annotate")) return;
    if (!shell.annotating) {
      const v = shell.viewing;
      if (v) return editRead(v);
      if (shell.analysisNow() !== "view") return;
      log.add("edit.enter");
      return editing(true);
    }
    await shell.gtSession.flush();
    log.add("edit.leave");
    editing(false);
  }
  // the model shown read-only taken into edit mode: what the study drew of it let go, its document the session's, and the
  // study, its panels and Python as they are; refused, the model stays on view as it was
  /** @param {Viewing} v */
  async function editRead(v) {
    shell.study.dropTruth?.();
    if (!(await shell.gtSession.loadDocument(v.doc, v.from === "file" ? "The file" : "Analysis File", { fromStore: v.from === "stored" }))) {
      if (shell.viewing === v) shell.study.showTruth?.(withoutHistory(v.doc));
      return;
    }
    if (shell.viewing !== v || shell.annotating) return;
    shell.editBase = v.id; shell.route = v.from; shell.viewing = null;
    log.add("edit.enter-from", v.from);
    editing(true); drawAnnotate();
  }
  // Someone else's model (req/shell/analysis/others-model): the model of the store last saved by another person, as this page
  // loaded it; whoever is not signed in counts as another
  const othersModel = () => {
    const k = known.get(st.sha), me = signIn.email()?.toLowerCase() ?? null;
    return !!k?.by && k.by.toLowerCase() !== me;
  };
  // Entering edit mode on the store's model on view that another person saved last says so once, before going on; false where
  // the user stays in view mode. Only a member is told who it was.
  async function mayEditOver() {
    const v = shell.viewing, k = /** @type {Known} */ (known.get(st.sha));
    if (shell.annotating || !v || v.id !== commonOf()?.id || !othersModel() || k.told) return true;
    const who = isMember() ? k.by : "Another person", on = k.at ? new Date(k.at).toLocaleDateString() : "an earlier day";
    if (!confirm(`${who} saved this model last, on ${on}. Make sure you are not working over their edits.`)) return false;
    k.told = true;
    return true;
  }
  // Start (req/shell/analysis/start): the analysis started with the study's default algorithm, Run algorithm pressed for the
  // user (req/shell/processing/runner)
  const runsFirst = () => !!shell.manifest?.algorithms && !!shell.manifest.phases.some((p) => p.action);
  async function startAnalysis() {
    if (!st.img || shell.annotating) return;
    if (runsFirst()) {
      await algorithms.api.ready;
      if (!algorithms.api.default) return status("The study names no default algorithm, so nothing ran.", true);
      if (!st.img || shell.annotating) return;
    }
    beginAnalysis();
  }
  function beginAnalysis() {
    const run = async () => {
      if (!runsFirst()) return;
      await algorithms.api.ready; algorithms.api.choose(/** @type {string} */ (algorithms.api.default));
      pressWhenAble(/** @type {HTMLButtonElement} */ ($("#run")));
    };
    shell.route = "scratch"; log.add("analysis.start");
    showBoxes(); drawAnnotate(); run();
  }
  // Start (req/shell/analysis/start): where the stage lets the user annotate, edit mode on the study's empty model, nothing
  // run, Run algorithm there to run one; elsewhere the analysis started with the study's default algorithm. The study's
  // blank() is its document with nothing marked, or null where it cannot make one before a run
  function startEditing() {
    if (!st.img || shell.annotating) return;
    if (!stageAllows("annotate")) return startAnalysis();
    enterAnnotating("scratch", () => work.during((async () => {
      const image = st.sha, doc = await shell.study.blank?.();
      if (doc && st.sha === image && shell.annotating && !shell.gtSession.api.model()) shell.gtSession.api.base(doc, { note: "the image alone, before any run", blank: true });
    })(), "the study's empty model"));
  }
  // a button pressed for the user as soon as it can be, while the study on show stays
  /** @param {HTMLButtonElement} b */
  function pressWhenAble(b) {
    const press = () => { if (b.disabled) return false; b.click(); return true; };
    if (press()) return;
    const watch = new MutationObserver(() => { if (press()) watch.disconnect(); });
    watch.observe(b, { attributes: true, attributeFilter: ["disabled"] });
    shell.lifetime.signal.addEventListener("abort", () => watch.disconnect());
  }
  const choice = annotateChoice({ $, remote,
    start: () => startEditing(),
    local: () => enterAnnotating("local", () => shell.gtSession.loadDraft()),
    common: () => working(/** @type {HTMLButtonElement} */ ($("#annotate-load")), loadCommon),
    clear: () => clearAnnotations() });
  // the boxes that follow whether an image is open
  const lock = /** @type {HTMLButtonElement} */ ($("#gt-lock"));
  let locking = false;
  page.watch("image", () => { showBoxes(); drawAnnotate(); });
  // the choice drawn from where things stand
  function drawAnnotate() {
    document.documentElement.toggleAttribute("data-annotating", !!shell.manifest && makesTruth());
    const loads = !!shell.manifest && stageAllows("annotate");
    const shown = !!shell.manifest && (loads || runsFirst()) && !!page.get("image");
    choice.draw({ shown, annotating: shell.annotating, loads, draft: shown && loads && !shell.annotating ? shell.gtSession.draft() : null,
      common: commonOf(), viewing: shell.viewing && `Showing ${shell.viewing.label}, read-only${shell.viewing.counts ? `: ${shell.viewing.counts}` : "."}`,
      model: shown && shell.analysisNow() === "view" });
    drawLock(); drawSteps(); shell.drawMode();
  }
  // The owner's lock on the image's model (req/shell/extractions/lock), beside Update Common Model: the owner locks or unlocks it, and
  // anyone sees it locked; its (?) says what locking means
  function drawLock() {
    const c = commonOf(), owner = mayManage() && stageAllows("mark");
    const shown = !!shell.manifest && makesTruth() && !!page.get("image") && !!c?.id && (owner || c.locked);
    put(lock, { hidden: !shown }); put($("#gt-lock-help"), { hidden: !shown });
    if (!shown) return;
    redrawHTML(lock, lockIcon(html, /** @type {Common} */ (c).locked));
    const says = /** @type {Common} */ (c).locked ? (owner ? "Unlock the model" : "The model is locked by the study's owner") : "Lock the model";
    put(lock, { disabled: locking || !owner, attrs: { "aria-pressed": String(/** @type {Common} */ (c).locked), "aria-label": says, "data-help": says } });
    tasks.stepped();
  }
  lock.onclick = () => work.during((async () => {
    const c = commonOf(), sha = st.sha;
    if (locking || !c?.id || !mayManage()) return;
    locking = true; drawLock();
    try {
      // a lock records the model's SHA-256 as the store lists it (req/shell/extractions/lock): from the listing in hand, else asked once
      const sum = c.locked ? null : c.sha ?? (await truth.holds({ name: st.fileName, sha256: sha, source: st.source }).catch(() => null))?.model?.sha ?? null;
      await calls.saving("store", c.locked ? `Unlocked the model of ${st.fileName}.` : `Locked the model of ${st.fileName}.`, () => truth.lock(sha, c.locked ? null : c.id, sum));
      if (shell.listedFor?.sha === sha) shell.listedFor = { ...shell.listedFor, locked: !c.locked };
      log.add(c.locked ? "model.unlock" : "model.lock");
    } catch (e) { shell.failed("Model lock not changed", e); }
    locking = false; drawAnnotate();
  })(), "the model locked or unlocked");
  // Unload analysis (req/shell/annotate/clear): the model off the image, the page back to just after it loaded; the work
  // kept first as the device's draft, so nothing is asked, and the store untouched
  function clearAnnotations() {
    if (!st.img || shell.analysisNow() === "none") return;
    if (shell.annotating) shell.gtSession.flush();
    shell.annotating = false; shell.route = null; shell.viewing = null; shell.storeList = null; shell.editBase = null;
    log.add("analysis.unload");
    restudyHeld();
  }

  // Saves that could not reach the store, kept on this device until a click finds it back: [{study, sha256, name, source, doc, base}]
  // (req/shell/annotate/survives)
  /** @returns {Waiting[]} */
  const outbox = () => { const l = readJSON(OUTBOX, []); return Array.isArray(l) ? l : []; };
  const unsentCount = () => outbox().length;
  function drawWaiting() {
    const n = unsentCount();
    $("#gt-waiting").hidden = !n;
    $("#gt-waiting").textContent = n ? `${n} image${n === 1 ? "" : "s"} waiting to upload: they go with your next click online.` : "";
  }
  /** @param {Waiting} entry */
  function queueSave(entry) {
    writeJSON(OUTBOX, [...outbox().filter((w) => !(w.study === entry.study && w.sha256 === entry.sha256)), entry]);
    drawWaiting();
  }
  let sending = false;
  // the waiting saves of the study on show, tried in the user's click, which a token run out needs to be renewed
  async function sendWaiting() {
    if (sending || !shell.manifest || !unsentCount() || document.documentElement.classList.contains("offline") || !signIn.signedIn()) return;
    sending = true;
    try {
      for (const w of outbox().filter((x) => x.study === /** @type {NonNullable<AnalysisShell["manifest"]>} */ (shell.manifest).id)) {
        let r;
        try { r = await truth.save(w.doc, { name: w.name, sha256: w.sha256, source: w.source }, w.base, w.known ?? null, { columns: shell.gtSession.columns() }); } catch (e) { console.warn("a waiting save did not go:", e); break; }
        writeJSON(OUTBOX, outbox().filter((x) => !(x.study === w.study && x.sha256 === w.sha256)));
        drawWaiting();
        shell.listedFor = null;
        if (r.locked) {
          log.add("upload.waiting.refused", "its model is locked");
          status(ofFile(w.name, "not uploaded: the study owner locked its model"), true, { full: `The waiting analysis of ${w.name} was not uploaded: the study's owner locked its model. It is kept on this device.` });
          continue;
        }
        if (r.refused) {
          log.add("upload.waiting.refused", "its name repeats in its folder");
          status(ofFile(w.name, "not uploaded: another image has the same name"), true, { full: `The waiting analysis of ${w.name} was not uploaded. ${REPEATED(remote)} It is kept on this device.` });
          continue;
        }
        // another's model on the store is left as it is, asked of only in the Upload dialog; the draft kept on this device holds this one
        if (r.moved) {
          log.add("upload.waiting.refused", "a newer model is on the store");
          status(ofFile(w.name, "not uploaded: someone saved a newer model"), true, { full: `The waiting analysis of ${w.name} was not uploaded: someone saved a model of it on ${remote.short}. It is kept on this device: Continue it and upload to choose which stays.` });
          continue;
        }
        noteSaved(w.sha256); stored(w.sha256, r); await knew(w.sha256, r.doc);
        log.add("upload.waiting.done");
      }
    } finally { sending = false; }
  }
  document.addEventListener("click", () => { sendWaiting(); });

  // The Upload dialog (req/shell/extractions/save): a checklist of what is still open, and Upload, which writes the person's
  // model of the image into the image's own folder, beside it, replacing the one there. gt: {doc, count, items: [{level, ok, text}],
  // empty}, count how many of its marks the document holds, nothing to send at 0.
  const LOCKED = "The model is locked by the study's owner, so nothing was uploaded.";
  /** @param {TruthSubmission} gt */
  function submitTruth(gt) {
    if (!makesTruth()) return;
    // a locked model is never updated: Update Common Model is disabled, and nothing else opens the upload
    if (commonOf()?.locked) return status("Not uploaded: the study owner locked this model", true, { full: LOCKED });
    const n = gt.count, send = /** @type {HTMLButtonElement} */ ($("#gt-send")), why = () => truth.blocked();
    redraw($("#gt-problems"), ...gt.items.map((t) => {
      const li = document.createElement("li"); li.className = t.ok ? "ok" : t.level;
      li.append(icon(t.ok ? "done" : t.level === "error" ? "todo" : "part"), Object.assign(document.createElement("span"), { textContent: t.text }));
      return li;
    }));
    // what is known without asking the store again: a file its listing found, or one this device uploaded
    const replaces = !!commonOf() || savedHere().has(st.sha) || known.has(st.sha);
    const goes = `Saves your model as the common model of ${st.fileName}, beside it in its folder${replaces ? ", adding to the one there" : ""}.`;
    $("#gt-msg").textContent = n ? why() || (maySave() ? goes : "") : gt.empty;
    send.hidden = !maySave();
    send.disabled = !n || !!why() || !maySave(); send.dataset.help = why();
    /** @param {boolean} is */
    const done = (is) => { $("#gt-close").textContent = is ? "Close" : "Cancel"; $("#gt-close").classList.toggle("primary", is); send.hidden = is; };
    done(false);
    // a study with GT actions saves the model's document with its history
    /** @returns {Promise<ModelDoc> | ModelDoc} */
    const docOf = () => (shell.gtSession.on() ? shell.gtSession.fileDoc() : /** @type {ModelDoc} */ (gt.doc));
    send.onclick = work.counting("analysis upload", async () => {
      send.disabled = true; $("#gt-msg").textContent = "Updating…";
      const doc = await docOf(), image = { name: st.fileName, sha256: st.sha, source: st.source };
      try {
        let r = await truth.save(doc, image, shell.editBase, knownKey(image.sha256), { columns: shell.gtSession.columns() });
        // someone else's model there: written over only at the person's word, never merged (req/shell/extractions/save-safe)
        if (r.moved) {
          if (!(await mayReplace(r.moved))) return keepMine();
          r = await truth.save(doc, image, shell.editBase, knownKey(image.sha256), { columns: shell.gtSession.columns(), over: true });
        }
        if (r.locked) { $("#gt-msg").textContent = LOCKED; return; }
        if (r.refused) { $("#gt-msg").textContent = REPEATED(remote); send.disabled = false; return; }
        noteSaved(image.sha256); stored(image.sha256, r); await knew(image.sha256, r.doc);
        if (shell.gtSession.on()) { await shell.gtSession.submitted(r.sha); await shell.gtSession.flush(); }
        // a session begun before the owner froze the study saves still, and the Analysis File is said not to count (req/setup/promote):
        // the stage the save's own read of the study file found
        const late = frozen(stageFrom(shell.manifest, { stage: r.stage }));
        $("#gt-msg").textContent = `Updated the common model of ${st.fileName}${late ? ", after the freeze, not counted" : ""}.`;
        step("submit", true);
        log.add(late ? "upload.late" : "upload.done");
        status(late ? ofFile(st.fileName, "updated after the freeze: not counted") : `Updated the common model of ${st.fileName}.`);
        done(true);
      } catch (e) {
        // the store refusing is final; a sign-in run out, or no network, is not: the save waits on this device for the next click
        if (!/** @type {{status?: number}} */ (e).status) {
          queueSave({ study: /** @type {NonNullable<AnalysisShell["manifest"]>} */ (shell.manifest).id, ...image, doc, base: shell.editBase, known: knownKey(image.sha256) });
          if (shell.gtSession.on()) { shell.gtSession.submitted(); await shell.gtSession.flush(); }
          $("#gt-msg").textContent = `${remote.label} could not be reached, so the analysis of ${st.fileName} waits on this device and goes with your next click online.`;
          step("submit", true);
          log.add("upload.waits");
          return done(true);
        }
        $("#gt-msg").textContent = `The common model was not updated: ${/** @type {Error} */ (e).message || e}. Download Analysis, on the Analysis box, keeps a copy.`;
        send.disabled = false;
      }
    });
    // The store holds a model of the image this page did not load or save (req/shell/extractions/save-safe): the person is
    // asked whether theirs replaces it, the one replaced kept as a past version on the store
    /** @param {Moved["moved"]} moved */
    async function mayReplace(moved) {
      const { by, at } = await savedBy(moved.doc?.history).catch(() => ({ by: null, at: null }));
      const who = by && isMember() ? by : "Someone", on = at ? new Date(at).toLocaleDateString() : "an earlier day";
      return confirm(`${who} saved a model of this image on ${on}. Replace it with yours? Theirs stays in ${remote.short}'s version history.`);
    }
    // the person keeps the model there: nothing is written, and their own is downloaded as a file
    async function keepMine() {
      await saveAnalysis();
      log.add("upload.kept-store");
      $("#gt-msg").textContent = "The common model was not updated. Your analysis was downloaded as a file.";
      send.disabled = false;
    }
    /** @type {HTMLDialogElement} */ ($("#gt-dlg")).showModal();
  }
  // Download Analysis, on the Analysis box's header: the model's document with its history, as a file; where nothing can be
  // uploaded, by this user or of this image, that is the last step
  const imageStem = () => st.fileName.replace(/\.[^.]*$/, "");

  const allDownloads = () => [
    ...((shell.viewing || (shell.gtSession.on() && !!shell.gtSession.api.model())) && st.img ? [{ key: "analysis", label: "Analysis (JSON)", save: () => working(/** @type {HTMLButtonElement} */ ($("#analysis-dl")), saveAnalysis) }] : []),
    ...(st.img ? shell.studyTables : []).map((t) => ({ key: t.key, label: t.label, linked: !!t.linked, save: () => working(/** @type {HTMLButtonElement} */ ($("#analysis-dl")), async () => {
      const stem = imageStem(), rows = t.read ? await t.read() : [t.head(), ...t.rows()];
      if (!rows) return;
      saveFile(stem + t.suffix, rows.map((r) => r.map(csvCell).join(",")).join("\n"), "text/csv");
      log.add("download.table", t.key);
    }) }))];
  // but for a table its panel alone links to
  const downloadsNow = () => allDownloads().filter((d) => !("linked" in d && d.linked));
  const dlMenu = $("#analysis-dl-menu");
  popup(dlMenu, { anchor: $("#analysis-dl"), align: "end", gap: 2 });
  // the (?) beside Run algorithm: how the algorithm works and how it is scored, under the button (req/shell/processing/algorithms)
  popup($("#algorithm-pop"), { anchor: $("#algorithm-help"), align: "end", gap: 2 });
  function shutDownloads() { dlMenu.hidden = true; dlMenu.replaceChildren(); $("#analysis-dl").setAttribute("aria-expanded", "false"); }
  function drawDownloads() {
    $("#analysis-dl").hidden = !downloadsNow().length;
    if ($("#analysis-dl").hidden) shutDownloads();
  }
  $("#analysis-dl").onclick = () => {
    const all = downloadsNow();
    if (all.length < 2 || !dlMenu.hidden) { shutDownloads(); if (all.length === 1) all[0].save(); return; }
    redraw(dlMenu, ...all.map((d) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "item", textContent: d.label });
      b.setAttribute("role", "menuitem"); b.dataset.key = d.key; b.dataset.log = `download.${d.key}`;
      b.onclick = () => { shutDownloads(); d.save(); };
      return b;
    }));
    dlMenu.hidden = false; $("#analysis-dl").setAttribute("aria-expanded", "true");
    /** @type {HTMLElement} */ (dlMenu.firstElementChild).focus();
  };
  document.addEventListener("pointerdown", (e) => { if (!dlMenu.hidden && !/** @type {Element} */ (e.target).closest("#analysis-dl-menu, #analysis-dl")) shutDownloads(); });
  dlMenu.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); shutDownloads(); $("#analysis-dl").focus(); } });
  async function saveAnalysis() {
    const v = shell.viewing;
    if (!(v || shell.gtSession.on()) || !st.img) return;
    saveFile(imageStem() + "_analysis.json", await modelText(v ? v.held : await shell.gtSession.fileDoc()), "application/json");
    log.add("download.analysis");
    if (makesTruth() && (!maySave() || truth.blocked())) step("submit", true);
  }
  $("#gt-close").onclick = () => /** @type {HTMLDialogElement} */ ($("#gt-dlg")).close();

  $("#edit-mode").onclick = () => toggleEdit();
  return { drawAnnotate, wantList, lookEarly, tasks, drawWaiting, algorithms, runsFirst, drawDownloads, saveTable: (/** @type {string} */ key) => allDownloads().find((d) => d.key === key)?.save(), submitTruth, othersModel, startAnalysis, loadCommon, clearAnnotations };
}
