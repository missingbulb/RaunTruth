// The page's shell: it runs the study the address names (/<id>, the default at the bare address), and knows
// none of them; the header's switcher offers the ones the build lists and swaps one in without a reload. What it gives a study, as shell in mount(shell): loading images (from the
// computer or the remote store), Python (the study's own, run in the sandbox), the viewer the study asks for,
// the page's state its controls are drawn from (page: get, set, watch(key, fn, {signal}), or watch([keys], fn) for several), the status line and the busy screen, the steps whose button shines (step(key, done) for the study's own), the algorithm chosen among the study's own (algorithm: ready, key, title, on(fn)), the ground-truth tasks listed in the left bar (tasks), the keys of the actions its study.json declares (actions: handle, report) and the boxes' titles (boxDone(box, summary) once a box's task is done), a Markdown outline as HTML (outline(text)), an SVG element to draw over the image with (svg(tag, attrs)), every drag the study makes (drag, so Escape cancels it: req/shell/drag/escape), notices, the user's saved settings, downloads and ground-truth
// submission; and around them the theme, the left bar, foldable boxes, the resources dialog (storage, memory,
// network and CPU) and the version history.
//
// The study's hooks, all optional, returned from mount: ready(info) once its Python is loaded;
// opening(name, source) when an image starts to load; opened(meta) once it is shown; result(action,
// meta, bytes, echo) for each call; error() when Python failed; settled() a promise for the study's own
// work still running, holds(message) while a result is not the last of its kind, and idle() once a held
// button is free again; stored(key), what one of the study's browser keys holds, for the Storage tab:
// {group: "settings", what} or {group: "images", image, what}, null for a key not its own; memory(), the
// study's own large holdings for the Memory tab, [{name, what, size}]; and the viewer's hooks (viewer2d.js).
// A listener a study adds outside its own panels takes shell.signal, which ends it when the study leaves.
"use strict";
import { storedPart } from "../formats/vsi.js";
import { drag, dragging, cancellable, whenCancellable } from "../base/drag.js";
import { svgEl } from "../base/svg.js";
import { looksOf, looksSheet, lookNow } from "../formats/looks.js";
import { el, html, attrs, setHTML, nodeOf, fragment, parseDocument, trusted } from "../base/dom.js";
import { keptChildren } from "../base/kept_children.js";
import { put, redraw, redrawHTML, replaceChanged, replaceChangedHTML } from "../base/redrawn.js";
import { viewer as viewer2d } from "./image/viewer2d.js";
import { within, after, settle as settling } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { complete } from "../storage/study_layout.js";
import { popup, menusIn } from "../base/placement.js";
import { screenLayers } from "./screen_layers.js";
import { imageMenus } from "./image/image_menus.js";
import { viewer3d } from "./image/viewer3d.js";
import { pageState } from "./page_state.js";
import { watchedState } from "./watched_state.js";
import { storeSignIn } from "../shell/store_sign_in.js";
import { identities } from "../shell/identity/list.js";
import { settingsQuestion, personWords } from "../shell/settings_question.js";
import { account } from "../shell/account.js";
import { SETTINGS_FILES } from "../shell/settings_files.js";
import { systems } from "../storage/systems.js";
import { studyStore } from "../storage/study_store.js";
import { UNDER_WAY } from "../storage/chained_saves.js";
import { STORE_CODES, storeCodes } from "../base/log_codes.js";
import { statusLine, failure, ofFile } from "../shell/status_line.js";
import { networkCalls } from "../shell/network_calls.js";
import { studyMenu } from "../shell/study_menu.js";
import { studyRequest } from "../shell/study_request.js";
import { STAGES, stageAllows as allows } from "../shell/stages.js";
import { readStage as readStageOf, stageTag, showStage as showStageOf, showArticle, stagePopup } from "../shell/study_stage.js";
import { helps } from "../base/help.js";
import { settingsDialog } from "./settings_dialog.js";
import { KEYS_CLEARS, KEYS_SIZES, lookOfKeys, sampleKeys } from "./key_caps.js";
import { offline, APP_ASKED } from "./offline.js";
import { markOffline, SAYS } from "../shell/offline_mark.js";
import { CONNECTION, holdOwns } from "../base/connection.js";
import { welcome, WELCOME } from "../shell/welcome.js";
import { signInDialog } from "../shell/sign_in_dialog.js";
import { guide } from "../shell/guide.js";
import { SHELLS, anothers, isOld } from "./old_keys.js";
import { actionLog, LOG_ENTRY, LOG_LABEL } from "../base/action_log.js";
import { dbName } from "../base/client_log.js";
import { problemReport } from "../shell/problem_report.js";
import { logView } from "../shell/log_view.js";
import { logPill } from "../shell/log_pill.js";
import { dialogMotion } from "../base/dialog_motion.js";
import { foldMotion } from "../base/fold_motion.js";
import { focusReturn } from "../base/focus_return.js";
import { dialogStart } from "../base/dialog_start.js";
import { truthTagger, LOCAL_GT } from "./truth/truth_tagger.js";
import { truthHistory } from "./truth/truth_history.js";
import { truthDrafts, dropOldDrafts } from "./truth/truth_drafts.js";
import { lockIcon } from "../models/lock.js";
import { studyPlace, readFolders } from "../storage/study_root.js";
import { readKept } from "../shell/remembered_files.js";
import { imageStudyData } from "./image/image_study_data.js";
import { openImage } from "../formats/image_open.js";
import { CORE, PYODIDE, NOT_HERE, SHORT, packagesOf } from "./python_files.js";
import { studyPython } from "./study_python.js";
import { asLoaded } from "../base/as_loaded.js";
import { actions } from "./actions.js";
import { imageCursor } from "./image/cursor.js";
import { viewToggles } from "./image/image_layers.js";
import { drawViewIcon } from "./image/view_key_icons.js";
import { summaryBox } from "./analysis/summary_box.js";
import { imageKeeping, THUMBS_CACHE } from "../shell/image_keeping.js";
import { IMAGES, IMAGE_NAME, IMAGE_STUDY, IMAGE_STORE, FOLDER_PREVIEWS, IMAGE_AT, keptSize } from "../storage/kept_images.js";
import { imageDialog, standingOf, STUDY_INDEX } from "../shell/image_dialog.js";
import { DIRECTORY } from "../shell/study_directory.js";
import { loadBox, LOCAL_RECENT, RECENT_TAGS } from "./image/load_box.js";
import { FOLLOWS, THEME, TIPS, TIPS_OFF, SEEN_VERSION, MEMORY_TIP, UPDATE_BUBBLE, MOTION, RESOURCES, KEYS_LOOK, KEYS_SIZE, KEYS_CLEAR, REMOTE_LINK, RECENT } from "../base/follows.js";
import { motionOn, showMotion, still, pauseOffscreen, timing } from "../base/motion.js";
import { tips, addTips, pageTips } from "../base/tips.js";
import { idleTips } from "./image/idle_tips.js";
import { tipPopup } from "./image/tip_card.js";
import { siteVersion } from "../shell/site_version.js";
import { flicker } from "../shell/flicker.js";
import { header, headerPopups } from "../shell/header.js";
import { sizeText } from "../base/text.js";
import { analysisBox, OUTBOX } from "./analysis/analysis_box.js";
import { batchRun } from "./analysis/batch_run.js";
import { statusResources } from "./status_resources.js";
import { REPO } from "../storage/github.js";
import { imageAddress } from "../shell/image_address.js";
import { hostLoad } from "../formats/package_host.js";
import { SANDBOXED } from "../shell/sandboxed.js";
import { studyFiles as sandboxFiles, studyRealm } from "../sandbox/realm.js";
import { sandboxedStack } from "./sandboxed_stack.js";
import { sandboxedState } from "./sandboxed_state.js";
import { sandboxedView } from "./sandboxed_view.js";
import { studyPanels } from "./panels.js";
import { mayWrite } from "./view_writers.js";
import { ended as unanswered } from "../sandbox/protocol.js";
import layout from "../storage/study_layout.json" with { type: "json" };
/** @import { Query } from "../shell/page.js" */
/** @import { CallEnd } from "../shell/network_calls.js" */
/** @import { StoreError, StoreSource, StoreFile } from "../storage/store_contract.js" */
/** @import { StudyIndex } from "../storage/study_root.js" */
/**
 * @import { GtLog, StudyShell, PartShell, StudyManifest, StudyJson, StudyHooks, PartHooks, PartName, StudyPageModule, StudyParts, PageValues, Json,
 *   ShellState as ShellFields, KeptFile, ImageSource, OpenedMeta, ResultMessage, OpenedMessage, WorkerAnswer, StudyTable, StudyViewer,
 *   ViewPatch, ShellView, Frozen, Watched, GtAction, StudyPhase } from "./study_contract.js"
 * @import { PythonSaid, PythonStudy, StudyPython } from "./study_python.js"
 * @import { Viewing, StoreList, Route, Listed } from "./analysis/analysis_shell.js"
 * @import { ModelDoc } from "../models/model_file.js"
 */
/**
 * The shell's own fields, as the page's tests read them
 * @typedef {ShellFields} ShellState
 */
/**
 * Every hook the study hands over: its page module's and those its parts gave
 * @typedef {PartHooks<unknown, ModelDoc>} Hooks
 */
/**
 * @typedef {StudyHooks & Hooks["model-view-layer"] & Hooks["model-edit-layer"]
 *   & Hooks["ground-truth-tasks"] & Hooks["context-menu"] & Partial<import("../shell/image_dialog.js").BrowserHooks>} AllHooks
 */
/**
 * What is said beside each message of Python's: how busy it is, and what it holds
 * @typedef {{ busy?: { ms: number, since: number | null }, heap?: number | null, files?: number }} PythonNews
 */
/** @typedef {(PythonSaid | (OpenedMessage & { images?: Uint8Array })) & PythonNews} WorkerMessage */
/**
 * A step of the study's, in order (req/shell/steps)
 * @typedef {{ key: string, name: string, button?: string, done: boolean, action?: string }} Step
 */
/**
 * What the store lets the signed-in user do in the study, and how sure that is
 * @typedef {{ manager: boolean, tagger: boolean, stale?: boolean, failed?: boolean }} StoreRoles
 */
/**
 * The study indexes kept on this device, by the root they were read from, and the outlines of each image's areas as last
 * read, by its id (req/shell/data/areas-file)
 * @typedef {{ [root: string]: { at?: number, index?: StudyIndex | null, signedIn?: boolean, areas?: Record<string, { damaged: [x: number, y: number][][], interest: [x: number, y: number][][] }> } | undefined }} KeptIndexes
 */
/**
 * A call of Python's on its way
 * @typedef {{ end: () => void, left: boolean }} PyCall
 */
/**
 * A wait on the worker's next message of a kind
 * @typedef {{ ok: (m: WorkerMessage) => void, bad: (e: Error) => void }} Waiter
 */
/**
 * What the site keeps on this device, an entry of the Storage tab
 * @typedef {{ kind: string, name: string, what?: string, size: number, del?: (() => unknown) | null, held?: boolean, ask?: boolean }} StoredEntry
 */
/** @typedef {{ id: string, title: string, entries: StoredEntry[], study?: string, about?: string, mark?: boolean, folders?: boolean, kind?: "site" | "study" }} StoredSection */
/**
 * A button whose action takes a while
 * @typedef {HTMLButtonElement & { onclick: (((e: MouseEvent) => unknown) & { slow?: boolean }) | null }} SlowButton
 */
/**
 * What the page's tests drive it through
 * @typedef {{ saveThumb: typeof saveThumb, page: typeof page, work: typeof work, calls: typeof calls, tasks: typeof tasks, mask: typeof summaryMasks.api,
 *   readonly viewer: StudyViewer | null, readonly watched: Watched<object, unknown> | null, readonly steps: { key: string, name: string, done: boolean }[] }} ShellForTests
 */

const $ = /** @type {Query} */ ((s) => document.querySelector(s));
// the status line with nothing under way
const READY = "Ready. Load an image.";
// Batch run on the study's own page (req/shell/batch), once the page is built
/** @type {ReturnType<typeof batchRun> | null} */
let batch = null;
/** @type {StudyManifest | null} */
let manifest = null;
// the store of the study on show, whichever system it is in
const remote = studyStore(systems, () => manifest);
// what the user does here, kept on this device for a problem report (req/shell/report/action-log)
const { of: SYSTEM_CODES, codes } = storeCodes(systems.all);
const log = actionLog({ codes, page: "study", store: remote.short, version: document.getElementById("site-version")?.title.replace(/^version /, "") });
remote.tells((kind, v, system) => log.add(SYSTEM_CODES[system.kind][kind], v));
log.watch();
// the study's own log, its codes as its study.json declares them (req/shell/report/action-log)
const studyLog = log.forStudy();
const DEFAULT_STUDY = "viewer";
// the browser keys the shell saves under; their names predate studies, and a user's saved state lives in them
const TOGGLES = "rauntruth-model-toggles"; // {study: {key: on}}: the Model menu's toggles, each as last left
const BARS = "rauntruth-bars-v1"; // {left}: the left bar's width in pixels (a right bar's, or whether it was collapsed, from before they went, is ignored)
// "on" | "off": whether an image downloaded from the remote store is kept on this device
const AUTO_SAVE = "rauntruth-drive-autosave";
// Auto-save images (req/shell/drive/kept-images): an image downloaded from the remote store is kept on this device
const autoSave = () => readJSON(AUTO_SAVE, "on") !== "off";
// the images this device saved an extraction of, {study: [SHA-256]}, for the Load dialog to say which are yours (req/shell/extractions/marks-shown)
const GT_SAVED = "rauntruth-gt-saved";
const UNLOAD_PYTHON = "rauntruth-unload-python"; // true: Python is shut down as each of a study's runs ends
// the page's memory with a study's Python loaded, and the device
// memory below which it asks the user to free some: browsers say only how much a computer has in all, never
// how much is free
const PAGE_GB = 1, LOW_GB = 4;
// what Chrome holds for the tab beyond what a page can read: the compiled code of Python and its packages, and the
// browser's own share; measured once as Chrome's private memory for the tab against the readable total (2026-10-07)
const UNREAD_MB = 190;
// the calls to other servers in flight, shown in the status bar (req/shell/status-bar/calls)
const calls = networkCalls({ bar: $("#sb-calls"), store: () => remote.kind, servers: {
  ...Object.fromEntries(systems.all.map((s) => [s.kind, { name: s.label, words: s.words, logo: html`<svg viewBox="0 0 24 21"><use href="#${s.logo.id}"/></svg>`, own: true }])),
  python: { name: "jsDelivr", logo: html`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M8 1.5 14 4.7v6.6L8 14.5 2 11.3V4.7Z"/><path d="M2 4.7 8 8l6-3.3M8 8v6.5"/></svg>` },
  site: { name: "rauntruth.com", logo: html`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c2.3 2.2 2.3 10.2 0 12.4M8 1.8c-2.3 2.2-2.3 10.2 0 12.4"/></svg>` },
}, say: (text, err, more) => status(text, err, more) });
// signing in (req/shell/account/sign-in): these settings follow the user to every device, in their own account's storage; the rest stay with this one
const companies = identities((store) => /** @type {(typeof systems.all)[number]} */ (systems.all.find((s) => s.kind === store)).access);
const flickers = flicker({ $, why: () => signIn.with()?.access.why ?? [], readJSON, writeJSON });
const signIn = account({
  with: companies,
  whose: settingsQuestion({ dialog: /** @type {HTMLDialogElement} */ ($("#whose-dlg")) }),
  tells: (kind, v) => log.add(STORE_CODES[kind], v),
  renewed: () => flickers.renewed(),
  keys: FOLLOWS,
  watched: (server, sending) => calls.begin(server, "your settings", { sending }),
  owed: (what) => work.begin(what),
  waits: (server, what) => calls.begin(server, `${what}, waiting for you to sign back in`),
  guide: guide(/** @type {HTMLDialogElement} */ ($("#guide-dlg"))),
  menu: /** @type {HTMLDetailsElement} */ ($("#user-menu")),
  applied: () => reapply(),
  // after the page's own start, which this may run during
  changed: () => queueMicrotask(async () => {
    if (signIn.whose() !== lastWho) forgetReadSignedIn();
    lastWho = signIn.whose();
    if (storeUser.turned() && manifest && place.root()) return requests.closed(() => location.reload());
    if (manifest) placeLoad();
    await readAccess();
    // a tip for the signed-out, or for those signed in, follows who is
    idle.redraw();
  }),
});
let lastWho = signIn.whose();
// what the store lets the person do in the study on show, and which studies they may open, read again as who they are changed
async function readAccess() {
  if (manifest) { storeRoles = await readRoles(); setStage(await readStage()); }
  showAccess(); selector.readMembers().then(selector.draw);
}
// signed in, the remote store is read as the user (req/shell/drive/credentials)
remote.useAs((store) => signIn.of(store));
remote.watched((sending, what = "", system) => calls.begin(system.kind, what, { sending }));
// Python and its packages coming in, from when its thread starts until it says it is ready or fails
/** @type {CallEnd | null} */
let pythonComing = null;
/**
 * @param {boolean} on
 * @param {boolean} [failed]
 */
function pythonLoads(on, failed) {
  $("#spin").classList.toggle("on", on);
  if (on) pythonComing ||= calls.begin("python", "Python and its packages");
  else if (pythonComing) { pythonComing(failed ? new Error("Python did not load") : undefined); pythonComing = null; }
}
// the remote store's name, words and logo, where the page shows them
for (const s of systems.all) $("#logos").prepend(fragment(s.logo.symbol, "svg"));

// who the study's store is read as, and the sign-in it needs: a study in one that answers nobody unknown comes in anew as someone signs in with
// it, or out
const storeUser = storeSignIn({ $, remote, signIn }), user = storeUser.user;


// the study on show's root in the remote store: its settings, the folders Load browses, the roles the store gives
const place = studyPlace(remote, () => manifest);
// what the store lets the signed-in user write in the study on show (req/shell/data/roles), read as the study comes in
/** @type {StoreRoles} */
let storeRoles = { manager: false, tagger: false };
// While the sign-in's token has run out, or the store does not answer, they are the ones it last gave this user here,
// marked as such: stale until the next renewal reads them again, failed when it was asked and did not say
/** @returns {Promise<StoreRoles>} */
async function readRoles() {
  const name = "roles:" + /** @type {StudyManifest} */ (manifest).id, last = () => /** @type {StoreRoles} */ (user.learned(name) || { manager: false, tagger: false });
  if (storeUser.lacking()) return { manager: false, tagger: false, stale: true };
  if (user.signedIn() && !user.token()) return { ...last(), stale: true };
  return place.roles().settle("study.roles", {
    ok: ({ value }) => { user.learn(name, value); if (value.tagger) work.during(place.finishCutShort(remote.writer(user)), "saves cut short"); return value; },
    unknown: ({ error }) => { console.warn("roles not read:", error); return { ...last(), failed: true }; },
  });
}
// whether the roles held are the store's answer to this sign-in, not a guess kept from before
const rolesHeard = () => !storeRoles.stale && !storeRoles.failed;
const truth = truthTagger({ account: user, remote, place,
  image: () => (st.img ? { name: st.fileName, sha256: st.sha, source: st.source } : null), on: () => !!manifest && makesTruth(),
  may: () => (maySave() ? true : !user.signedIn() || rolesHeard() ? false : storeRoles.stale ? null : undefined) });

/**
 * @template [T=Json]
 * @param {string} key
 * @param {T} [fallback]
 * @returns {Json | T}
 */
function readJSON(key, fallback = /** @type {T} */ ({})) {
  try { return JSON.parse(/** @type {string} */ (localStorage.getItem(key))) ?? fallback; } catch { return fallback; }
}
/**
 * @param {string} key
 * @param {unknown} v
 */
function writeJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: lasts for this page only */ }
  signIn.changed(key);
}
// a setting the page writes by itself, not the user: saved with their next save, never starting one
/**
 * @param {string} key
 * @param {unknown} v
 */
function noteJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: lasts for this page only */ }
  signIn.noted(key);
}
// signed out, the study indexes and study list kept as read signed in go, and those kept with no word of how they were
// read: only what the site's key read stays on show (req/shell/drive/dialog)
function forgetReadSignedIn() {
  for (const key of [STUDY_INDEX, DIRECTORY]) {
    const kept = /** @type {{ [key: string]: { signedIn?: boolean } | null }} */ (readJSON(key)), left = Object.fromEntries(Object.entries(kept).filter(([, e]) => e?.signedIn === false));
    if (Object.keys(left).length !== Object.keys(kept).length) writeJSON(key, left);
  }
}

// the page's state: the shell's fields below, and whatever the study keeps beside them
/** @type {ShellFields} */
const st = { worker: null, H: 0, W: 0, um: null, umY: null, img: null, plain: null, zoom: 2, fileName: "", sha: "", source: null, heap: 0, files: 0,
  ready: false, readyInfo: null, held: null, kept: null, busySince: 0, pictured: null, notHere: false, unkept: false, failed: false };
// What the shell's controls are drawn from (page_state.js): image, the image open ({name, source, W, H, um, umY,
// info, planes, channels, Z, spacing}: Z slices, spacing µm between them or null) or null; opening, the one being read ({name}) or null;
// modelShown, whether the user has the model drawn over the image (req/shell/image/layers); imageView, the 2D viewer's view
// over it, null or "alone" (the model alone, req/shell/image/views-2d); framed, whether the area being worked is alone in view;
// and the viewer's own fields.
const page = pageState(/** @type {PageValues} */ ({ image: null, opening: null, modelShown: true, imageView: null, flat: false, framed: false }), { changed: () => watched?.touch() });
// the study's view state and its model, watched (watched_state.js): built as a study mounts, null between studies
/** @type {ReturnType<typeof watchedState<{}, object>> | null} */
let watched = null;
// what a study leaving leaves of the state: the shell's own fields, each as the page loaded, but for its Python and
// what it measures, which stay for the study mounted again
const SHELL_STATE = new Set(/** @type {(keyof ShellFields)[]} */ (Object.keys(st))), ST_LOADED = { ...st }, PYTHON_STATE = ["worker", "heap", "files", "busySince"];
// the shell's own popups, placed as every popup is (req/shell/popups/placement): the header's (header.js), the list of recent images as
// wide as its selector, and every other menu under its button, before the page as it loaded is taken
headerPopups($);
popup($("#image-menu > .pop"), { anchor: $("#image-menu"), width: true, gap: 6 });
menusIn(document);
// what a study leaving puts back as the page loaded: the parts of the page an image or a study changes, the holds
// offline puts on a control kept
const asStarted = asLoaded(["#busy", "#notice", "#load"].map((s) => $(s)), holdOwns);
// and what is out of view read again, which putting a class back forgets
function restoreLoaded() {
  const out = [...document.querySelectorAll(".offscreen")];
  asStarted();
  for (const el of out) { inView.unobserve(el); inView.observe(el); }
}
const { dropOldThumbs, saveThumb, keptIds, picture, saveImage, idOf, thumbUrl, turning, imageUrl } = imageKeeping({ st, diskBar, get view() { return view; }, get manifest() { return manifest; } });
let /** @type {AllHooks} */ study = {}, /** @type {StudyViewer | null} */ view = null, base = "";
// the study's Python as one hash, as the worker said when the study came up; null where it could not tell
/** @type {string | null} */
let studyCode = null;

// ---------- status ----------
// said: the last thing the page said, {text, err}; loading: what the remote files dialog's thumbnails say while they
// load, in its place unless that was an error (req/shell/drive/dialog)
let /** @type {{ text: string, err: boolean, more?: import("../shell/status_line.js").More } | null} */ said = null, loading = "";
const line = statusLine({ $, fixes: { "sign-in": () => storeUser.restore(), allow: () => signIn.allow(), restart: async () => { if (realm?.now.state === "stopped") realm.restart(); pythonStopped = false; } }, fixed: () => status("Ready.") });
// the study's code in the sandbox, for a study that runs there; once it stopped, the line says so until it is started
// again, but for an error of the page's own (req/shell/study/sandbox/unanswering)
/** @type {ReturnType<typeof studyRealm> | null} */
let realm = null;
// what that study draws over the stack in 3D
/** @type {ReturnType<typeof sandboxedStack> | null} */
let stack3d = null;
// its state for that study's code (req/shell/study/sandbox/state), asking the realm once it is made
/** @typedef {ReturnType<typeof sandboxedState> & { at: ReturnType<typeof studyRealm> | null, view: ReturnType<typeof sandboxedView> | null }} SandboxState view: what it draws over the image, once the study's parts are in */
let sandboxed = /** @type {SandboxState | null} */ (null);
// and its panels in frames of their own (req/shell/study/sandbox/panels)
let framed = /** @type {ReturnType<typeof studyPanels> | null} */ (null);
/** @returns {SandboxState} */
function sandboxState() {
  /** @type {SandboxState} */
  const state = Object.assign(sandboxedState({ watched: () => /** @type {NonNullable<typeof watched>} */ (watched), gt: gtSession.api, makesTruth,
    ask: async (role, kind, p) => { if (!state.at) throw unanswered("left"); return state.at.ask(role, kind, p); }, tell: (role, kind, p) => state.at?.tell(role, kind, p),
    looks: () => state.view?.looks() ?? {}, toggles: menus.toggles, choices: menus.choices, algorithm: chosen, mask: () => ({ areas: summaryMasks.api.polygons(), damaged: summaryMasks.api.damaged() }), failed: (e, kind) => state.at?.failed(e, kind),
    page: { step, status: (text) => status(text), busy: studyBusy, draws3d: logicDraws3d },
    zoom3d: () => stack3d?.zoom() ?? null }), { at: /** @type {SandboxState["at"]} */ (null), view: /** @type {SandboxState["view"]} */ (null) });
  return state;
}
// the algorithm chosen, the same object until another is
let choice = /** @type {{ key: string, title: string } | null} */ (null);
function chosen() {
  const { key, title } = algorithms.api;
  if (choice?.key !== key) choice = key ? Object.freeze({ key, title: title ?? "" }) : null;
  return choice;
}
const STOPPED = "This study stopped answering.";
// the study's Python stopped answering, which the line says too until its next start
let pythonStopped = false;
const counted = logPill({ $ });
const say = () => {
  said ||= { text: $("#status").textContent, err: false };
  if ((realm?.now.state === "stopped" || pythonStopped) && !said.err) return line(STOPPED, true, { fix: "restart" });
  if (loading && !said.err) line(loading, false); else line(said.text, said.err, said.more);
};
/**
 * @param {string} text
 * @param {boolean} [err]
 * @param {import("../shell/status_line.js").More} [more]
 */
function status(text, err, more = {}) {
  said = { text, err: !!err, more }; say(); counted(text, !!err);
  if (err && !more.logged) log.toldRed(more.full ?? text);
  if (st.busySince) $("#busy-text").textContent = text;
  if (err) busy(false);
}
// what failed, with why (req/shell/status-bar/short)
/** @param {string} lead @param {unknown} e */
function failed(lead, e) { const { text, ...more } = failure(lead, e, { label: remote.label, words: remote.words }); status(text, true, more); }
// the spinner and elapsed time shown while Python loads or works. look "scan": work over an image shows a
// photocopier's light sweeping across it instead of the spinner
/**
 * @param {boolean} on
 * @param {string} [text]
 * @param {"scan" | null | false} [look]
 */
function busy(on, text, look) {
  st.busySince = on ? st.busySince || Date.now() : 0;
  $("#spin").classList.toggle("on", on); $("#busy").hidden = !on;
  $("#busy").classList.toggle("scan", on && look === "scan");
  if (!on) return;
  $("#busy-text").textContent = text || $("#status").textContent;
}
// a study's own work: over an image the light sweeps it, whatever the study is doing (req/shell/waiting/visible)
const studyBusy = (/** @type {boolean} */ on, /** @type {string | undefined} */ text) => busy(on, text, st.img ? "scan" : null);
// the memory the tab holds: Python's (the bulk, and it never shrinks), its files and, in Chrome and Edge, the
// page's own scripts, plus an estimate of what a page cannot read
function statusBar() {
  const { js, total } = memoryNow(), gb = navigator.deviceMemory, el = $("#sb-memory");
  showNumber(el, total == null ? "" : `${mbOf(total)} MB`);
  el.classList.toggle("warn", !!gb && /** @type {number} */ (total) > gb * 2 ** 30 / 4);
  el.dataset.help = total == null ? "" : `Python ${mbOf(/** @type {number} */ (st.heap))} MB, its files ${mbOf(st.files)} MB` + (js ? `, the page ${mbOf(js)} MB` : "") +
    `, and an estimated ${UNREAD_MB} MB for Python's compiled code and the browser. Click for more.`;
  if (tabOn("memory")) ramList();
}
function memoryNow() {
  const js = (/** @type {Performance & { memory?: { usedJSHeapSize: number } }} */ (performance)).memory?.usedJSHeapSize;
  return { js, total: st.heap == null ? null : st.heap + st.files + (js || 0) + UNREAD_MB * 2 ** 20 };
}
const mbOf = (/** @type {number} */ n) => Math.round(n / 2 ** 20);

// the Memory tab: what holds the tab's memory, the image and the study's results within the page's share
function ramList() {
  const { js, total } = memoryNow(), gb = navigator.deviceMemory;
  const image = Object.values(st.img || {}).reduce((/** @type {number} */ a, c) => a + (/** @type {{ byteLength?: number } | null} */ (c)?.byteLength || 0), 0);

  /** @type {[name: string, what: string, size: number | null | undefined, within?: boolean][]} */
  const within = [...(st.img ? [/** @type {[string, string, number, boolean]} */ (["The image", `${st.W} × ${st.H} px, each colour layer`, image, true])] : []),
    ...(study.memory?.() || []).map((r) => /** @type {[string, string, number, boolean]} */ ([r.name, r.what, r.size, true]))];
  /** @type {[name: string, what: string, size: number | null | undefined, within?: boolean][]} */
  const rows = [
    ["Python", "Its memory as far as it has grown", st.heap],
    ["Python's files", "Python's library, its packages and the study's code", st.files],
    ["The page", js == null ? "Only Chrome and Edge say it" : "Its scripts and what they hold" + (within.length ? ", the indented rows among it" : ""), js],
    ...within,
    ["Compiled code and the browser", "An estimate: a page cannot read it", UNREAD_MB * 2 ** 20],
  ];
  $("#ram-total").textContent = total == null ? "Python is still loading." : `This tab holds about ${mbOf(total)} MB` + (gb ? ` of this computer's ${gb} GB.` : ".");
  redraw($("#ram-list"), ...rows.map(([name, what, size, within]) => entry(name, what, size == null ? "–" : sizeText(size), within)));
}
// a row of a tab: a name, what it is beneath, and a size
/**
 * @param {string} name
 * @param {string} what
 * @param {string} size
 * @param {boolean} [within]
 */
function entry(name, what, size, within) {
  const row = document.createElement("div"); row.className = "entry" + (within ? " within" : "");
  setHTML(row, html`<span class="label"><span class="name"></span><span class="what"></span></span><span class="size"></span>`);
  /** @type {HTMLElement} */ (row.querySelector(".name")).textContent = name; /** @type {HTMLElement} */ (row.querySelector(".what")).textContent = what; /** @type {HTMLElement} */ (row.querySelector(".size")).textContent = size;
  return row;
}
$("#sb-memory").onclick = () => usage("memory");

// the disk: what the site keeps on this device, as Manage storage counts it
function diskBar() { return work.during(diskBarNow(), "the disk counted"); }
async function diskBarNow() {
  let got;
  // what the site keeps can change while it is counted (a cache entry deleted between listing and reading it):
  // the bar keeps its last count until the next one
  try { got = await inventory(); } catch (e) { return console.warn("what the site keeps could not be counted:", e); }
  const { sections, settings, overhead } = got;
  showDisk(sections.reduce((a, x) => a + x.entries.reduce((b, e) => b + e.size, 0), settings + overhead));
}
const showDisk = (/** @type {number} */ n) => showNumber($("#sb-disk"), sizeText(n));
$("#sb-disk").onclick = () => usage("storage");

const { showNumber, tabOn, usage, cpu, showResources } = statusResources({ $, remote, storageTab, ramList, readJSON, RESOURCES, writeJSON, memoryNow, still, sizeText, entry });
// ---------- animations: on unless the user turned them off in the CPU tab (motion.js) ----------
const motion = /** @type {HTMLInputElement} */ ($("#motion"));
const drawMotion = () => { motion.checked = motionOn(); showMotion(); };
drawMotion();
motion.onchange = () => { writeJSON(MOTION, motion.checked); showMotion(); };
// ---------- Python after a run: kept loaded for the next, unless the user trades the speed for the memory ----------
const unloading = /** @type {HTMLInputElement} */ ($("#unload-python"));
const showUnloading = () => { unloading.checked = readJSON(UNLOAD_PYTHON, false) === true; };
showUnloading();
unloading.onchange = () => { writeJSON(UNLOAD_PYTHON, unloading.checked); unloadIfDone(); };
dialogMotion(still);
foldMotion();
focusReturn();
dialogStart();

$("#sb-net").onclick = () => usage("network");
$("#sb-cpu").onclick = () => usage("cpu");

// ---------- the study's stage and steps ----------
// What the stage opens (req/shell/study/stage): the one table of stages.js read for the study on show, whose stage is its study file's
// once that is read (readStage), its study.json's until then, and none for a study outside the model.
const stageAllows = (/** @type {import("../shell/stages.js").Action} */ action) => !!manifest && allows(manifest.stage, action);
// whether opening the study reads its root: the roles do for a sign-in that holds a token, the stage for a visitor not signed in
const readsRoot = () => !!manifest && !!place.root() && !storeUser.lacking() && (user.signedIn() ? !!user.token()
  : manifest.stage != null && remote.ready && !document.documentElement.classList.contains("offline"));
const readStage = ({ fresh = false } = {}) => readStageOf({ manifest, remote, signIn: user, place, fresh, onSettings: (id, file) => selector.settingsRead(id, file),
  offline: () => document.documentElement.classList.contains("offline") });
// the study's stage changed, by Study Setup's promotion or a read: what follows from it is drawn again
/** @param {import("../shell/stages.js").Stage | null} stage */
function setStage(stage) {
  if (!manifest || manifest.stage == null || manifest.stage === stage || !STAGES.includes(stage)) return;
  manifest.stage = stage;
  showStage(); showBoxes(); drawAnnotate(); imageData?.draw();
}
const showStage = () => showStageOf($, /** @type {StudyManifest} */ (manifest));
helps($);
// the stages pop up beside the switcher while a study's stage label is hovered, about that study
const stages = stagePopup({ $, place, current: () => manifest, may: () => ({ manager: !!storeRoles.manager, save: maySave(), manage: mayManage() }) });

// ---------- annotating (req/shell/annotate/choice) ----------
// After an image loads the user chooses how to get annotations on it. Annotation mode is on from the choice that enters it,
// the study mounted afresh in it on the same image, or from Enter Edit Mode, in place, until the image goes or the mode is left;
// route says how it began: "scratch" | "local" | "stored". resume holds a choice made until the study has the image again:
// {then()} what to do once it has.
let annotating = false, /** @type {Route | null} */ route = null, /** @type {{ readonly then: () => void } | null} */ resume = null;
// the annotation of the store shown read-only, {label, doc, counts}, or null, and what the store's list of them held when last asked
let /** @type {Viewing | null} */ viewing = null, /** @type {StoreList | null} */ storeList = null;
// the extraction the annotation being made was edited from, its file's id, which Save records (req/shell/extractions/list)
/** @type {string | null} */
let editBase = null;

const makesTruth = () => !!manifest && stageAllows("annotate") && annotating;
// the walk's frame is offered while the study tags areas (req/shell/image/toolbar)
const framing = () => !!manifest?.groundTruth?.areas && tasks.tagging();
// The analysis's mode (req/shell/analysis/modes): "none", no model on the image; "view", a model drawn on it; "edit", the model
// being edited. The page state holds it, and the toolbar's Enter Edit Mode / Back to View Mode is drawn from it.
function analysisNow() {
  if (!manifest || !page.get("image")) return "none";
  if (makesTruth()) return "edit";
  // an analysis Start began has its model on the way: it may be edited from the image alone before the run answers
  return viewing || (gtSession.on() && (gtSession.api.model() || (route === "scratch" && runsFirst()))) ? "view" : "none";
}
function drawMode() { if (manifest) page.set({ analysis: analysisNow() }); }
// Enter Edit Mode and Back to View Mode change the mode in place (req/shell/analysis/modes): annotation mode on or off over
// the model on view, the study told through its tasks' tagging, and what the shell shows of the mode drawn again
/** @param {boolean} on */
function editing(on) {
  annotating = !!on;
  menus.mode(makesTruth());
  tasks.tagging(makesTruth());
  if (makesTruth() && st.source?.kind === "local") notice(LOCAL_GT(remote));
  makeSteps(true); truth.draw();
  showBoxes(); gtSession.paint(); keys.refresh();
}
page.watch("analysis", (a) => {
  const b = $("#edit-mode");
  b.hidden = !a || a === "none" || !manifest || !stageAllows("annotate") || !gtSession.on();
  b.textContent = a === "edit" ? "Back to View Mode" : "Enter Edit Mode";
  b.classList.toggle("on", a === "edit");
});
// whether the store lets this user save ground truth to the study, as far as last read
const maySave = () => user.signedIn() && storeRoles.tagger;
const mayManage = () => user.signedIn() && storeRoles.manager && remote.ready;
// the Image box's study data of the image open (image_study_data.js)
/** @type {ReturnType<typeof imageStudyData> | null} */
let imageData = null;
// the user's access, or the study's roots, changed: what they may do shows again, the annotation mode kept
function showAccess() {
  if (!manifest) return;
  // Study Setup, for those the store lets write the study's root (req/setup/page), opens in a page of its own, where a sign-in run out
  // is renewed: a click may open one window
  const link = $("#open-setup");
  link.hidden = !(mayManage() && !storeRoles.stale);
  link.setAttribute("href", `setup?study=${encodeURIComponent(manifest.id)}`);
  $("#gt-submit").hidden = !maySave();
  imageData?.draw();
  truth.draw();
  wantList();
  drawAnnotate();
  idle.redraw();
}

// The study's steps, in order, in one state that the shining button is drawn from (req/shell/steps):
// [{key, name, button, done}]. Load image and Save are the shell's, the study's own come from its
// study.json; the step to do now is the first not done.
let /** @type {Step[]} */ steps = [], /** @type {HTMLElement[]} */ shone = [];
const stepsWatch = new MutationObserver(() => drawSteps());
// kept: the steps done so far stay done, as the mode changes
function makeSteps(kept = false) {
  const was = new Map(kept ? steps.map((p) => [p.key, p.done]) : []);
  steps = [{ key: "load", name: "Load image", button: loadButton() }, .../** @type {StudyManifest} */ (manifest).phases.map((p) => /** @type {Omit<Step, "done">} */ (p.action ? { ...p, button: "#run" } : p)),
    ...(makesTruth() ? [{ key: "submit", name: "Upload", button: "#gt-submit" }] : [])]
    .map((p) => ({ ...p, done: !!was.get(p.key) }));
  // a step's button shines only while it can be pressed
  stepsWatch.disconnect();
  for (const p of steps) if (p.button && $(p.button)) {
    stepsWatch.observe($(p.button), { attributes: true, attributeFilter: ["disabled", "hidden"] });
  }
  drawSteps();
  tasks.stepped();
}
// a step done or not
/**
 * @param {string} key
 * @param {boolean} done
 */
function step(key, done) {

  const p = steps.find((x) => x.key === key);
  if (!p) return;
  if (done && !p.done) {
    log.add("step.done", p.name);
    if (key === "load") foldLoad();
  }
  p.done = !!done;
  drawSteps();
  tasks.stepped();
}
function drawSteps() {
  const now = steps.findIndex((p) => !p.done);
  // the button lit last time may belong to no step now: the study switched, or the step's button changed
  for (const b of shone.splice(0)) b.classList.remove("shine");
  steps.forEach((p, k) => {
    // a step of the study's whose button waits behind Start: Start is what to press now
    const own = p.button && $(p.button), b = /** @type {HTMLButtonElement | "" | undefined} */ (own && route !== "scratch" && $("#processing-box").contains(own) && !$("#annotate-box").hidden ? $("#annotate-choices > [data-lead]") : own);
    if (b && k === now && !b.disabled && !b.hidden) { b.classList.add("shine"); shone.push(b); }
  });
}

// ---------- buttons whose action takes a while: disabled, with a small spinner, until the action is done ----------
// the worker's next message of a kind ("opened", or "result:<action>"), or its error
/** @type {{ [kind: string]: Waiter[] }} */
const waiting = {};
const kindOf = (/** @type {WorkerMessage} */ m) => (m.type === "result" ? "result:" + m.action : m.type);
const until = /** @type {StudyShell["until"]} */ ((/** @type {string} */ kind) => /** @type {Promise<WorkerMessage>} */ (new Promise((ok, bad) => (waiting[kind] ||= []).push({ ok, bad }))));
// a wait that working() takes up a frame later: its failure counted as handled from the start, so the study leaving
// within that frame is no uncaught error
/** @type {<P extends Promise<unknown>>(p: P) => P} */
const taken = (p) => { p.catch(() => {}); return p; };
/** @param {WorkerMessage} m */
function settle(m) {
  if (m.type === "error") for (const w of Object.values(waiting)) w.splice(0).forEach((x) => x.bad(new Error(m.text)));
  else if (waiting[kindOf(m)] && !study.holds?.(/** @type {WorkerAnswer} */ (m))) waiting[kindOf(m)].splice(0).forEach((x) => x.ok(m));
}
// a frame after the button is disabled, so it shows before the work holds the page
const painted = () => /** @type {Promise<void>} */ (new Promise((ok) => requestAnimationFrame(() => after(0, ok))));
// a button's action, counted as the page's work from the press until it is done
/**
 * @param {HTMLButtonElement} btn
 * @param {() => unknown} action
 */
function working(btn, action) {
  if (btn.classList.contains("working")) return;
  return work.during(holding(btn, action), `#${btn.id} at work`);
}
/**
 * @param {HTMLButtonElement} btn
 * @param {() => unknown} action
 */
async function holding(btn, action) {
  btn.classList.add("working"); btn.disabled = true;
  // whatever the page redraws meanwhile, the button stays held until the action is done
  const hold = new MutationObserver(() => { if (!btn.disabled) btn.disabled = true; });
  hold.observe(btn, { attributes: true, attributeFilter: ["disabled"] });
  try {
    await painted(); await action();
    await study.settled?.();
  } catch (e) {
    // the study leaving ends the wait on purpose: nothing went wrong
    if (!(/** @type {{ cancelled?: boolean } | null | undefined} */ (e))?.cancelled) console.warn(e);
  } finally {
    hold.disconnect(); btn.classList.remove("working"); btn.disabled = false; study.idle?.();
  }
}
// The study's algorithm run (req/shell/processing/runner): each step its study.json names a Python action for, in order,
// with the default algorithm, each waiting for the one before it to answer; the study's code may add to a call's
// arguments (starting(action, algorithm)), and hears each answer in its result hook as ever
const runs = () => !!manifest?.phases.some((p) => p.action);
// the Model menu's toggles as the person left them, by study (req/shell/image/toolbar)
const togglesKept = () => /** @type {{ [study: string]: import("./image/image_menus.js").Toggles }} */ (readJSON(TOGGLES));
const menus = imageMenus($, { turned: () => watched?.touch(), keep: { read: (id) => togglesKept()[id] ?? {}, write: (id, on) => writeJSON(TOGGLES, { ...togglesKept(), [id]: on }) } });
page.watch("analysis", (a) => menus.modelled(!!a && a !== "none"));
async function runAlgorithm() {
  await algorithms.api.ready;
  const algorithm = algorithms.api.key;
  if (!algorithm) return status("The study names no default algorithm, so nothing ran.", true);
  for (const p of /** @type {StudyManifest} */ (manifest).phases.filter((x) => x.action)) {
    studyBusy(true, /** @type {StudyManifest} */ (manifest).progress?.[/** @type {string} */ (p.action)] || `${p.name}…`);
    const args = { ...((await study.starting?.(/** @type {string} */ (p.action), { key: algorithm, title: algorithms.api.title })) || {}), algorithm };
    const answered = taken(until(`result:${p.action}`));
    call(/** @type {string} */ (p.action), args);
    // a step that fails ends the run: the page has said why, on the status line, as for any of Python's errors
    try { await answered; } catch { return; }
  }
}
// Run algorithm waits for an image, and for a study with an algorithm to run
function drawRun() { const b = /** @type {HTMLButtonElement} */ ($("#run")); if (!b.classList.contains("working")) b.disabled = !runs() || !page.get("image"); }
// before an analysis has started (a batch run on Study Setup, the button hidden), Run algorithm starts one as Start does
$("#run").onclick = () => (route === "scratch" ? runAlgorithm() : startAnalysis());
// once only: the shell's own buttons outlive a study, so a study slowing one again on its next mount would hold
// it from inside its own hold, and the click would do nothing
const slow = (/** @type {HTMLElement} */ btn) => {
  if ((/** @type {SlowButton} */ (btn)).onclick?.slow) return;
  const act = /** @type {(e: MouseEvent) => unknown} */ (btn.onclick); btn.onclick = Object.assign((/** @type {MouseEvent} */ e) => working(/** @type {HTMLButtonElement} */ (btn), () => act.call(btn, e)), { slow: true });
};

slow($("#run"));

page.watch("image", drawRun);

// ---------- Python ----------
async function start() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("sw.js");
      // the same worker for the app's address with no slash, which its own scope stops short of, so it opens offline too
      const app = new URL(".", new URL("sw.js", location.href)).pathname.replace(/\/$/, "");
      navigator.serviceWorker.register("sw.js", { scope: app }).catch((e) => console.info(`no service worker at ${app}:`, e.message));
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        // first visit: wait for the cache to take control so the downloads below are kept
        await within(3000, new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })));
      }
    } catch (e) { console.warn("no cache for third-party files:", e); }
    offlineCopy.keepSite().then(diskBar, (e) => console.warn("no copy of the site for offline:", e));
  }
  status(READY); statusBar(); diskBar();
  dropOldThumbs(); dropOldDrafts();
  keepPython();
  if (/** @type {number} */ (navigator.deviceMemory) <= LOW_GB) memoryTip();
}
// Python's own files and the study's packages kept on this device while the page is open, those not there yet, one
// after another and below everything else, so the first Run only starts Python (req/shell/python/on-run)
function keepPython() { return work.during(keepPythonNow(), "Python's files kept"); }
async function keepPythonNow() {
  // a study with no step to run never starts Python
  if (!manifest?.phases?.length || !("caches" in self)) return;
  const id = manifest.id, python = manifest.python;
  st.unkept = false;
  try {
    const stopped = await hostLoad("python.keep", async () => {
      // each counted by itself: one that fails ends the keeping with the other still being read
      const [lock, vendored] = await Promise.all([fetch(PYODIDE + "pyodide-lock.json", { priority: "low" }), fetch("vendor/wheels.json")].map((r) => work.during(r.then((x) => x.json()), "a list of Python's files read")));
      const urls = [...CORE, ...packagesOf(/** @type {NonNullable<StudyManifest["python"]>} */ (python), lock, vendored, new URL("vendor/", location.href).href).map((w) => w.url)];
      for (const u of urls) {
        if (manifest?.id !== id || st.worker) return true;
        if (!(await caches.match(u))) await (await fetch(u, { priority: "low" })).arrayBuffer();
      }
      return false;
    });
    if (stopped) return;
    if (st.notHere) { st.notHere = false; status(READY); }
  } catch (e) {
    // with no network, the study says it cannot run here yet; the network back, its files are kept then
    if (manifest?.id === id && !st.worker) st.unkept = true;
    if (st.unkept && offlineCopy.offline()) notHere();
    else console.warn("Python's files are not kept yet:", e);
  }
}
const notHere = () => { st.notHere = true; status(SHORT[NOT_HERE], false, { full: NOT_HERE }); };
// the study's Python, in place of any before it
function pythonWorker() {
  endPython();
  pythonLoads(true);
  st.heap = null; // its memory, unknown until it says
  st.worker = studyPython(/** @type {PythonStudy} */ (manifest), onWorker);
}
// Python shut down, whatever it is doing, with what it held; what it was asked is over
function endPython() {
  st.worker?.end(); pythonLoads(false); pythonStopped = false;
  for (const asked of pyCalls.splice(0)) asked.end();
  Object.assign(st, { worker: null, held: null, ready: false, failed: false, heap: 0, files: 0 });
}
// What the study keeps of the image opened from its store (req/shell/data/annotations): its tags (req/shell/image/file-info),
// from its study index, the one kept on this device offline, and the study's areas (req/shell/data/damaged,
// req/shell/data/area-of-interest), read from the image's areas file in its folder (req/shell/data/areas-file), as this device
// kept them where that cannot be read. Settled once the areas are read, or could not be
/** @param {ImageSource | null} source */
async function studyAreas(source) {
  if (!source?.id || !remote.owns(source) || !place.root()) return;
  const root = /** @type {string} */ (place.root()), kept = /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))[root];
  let ix = kept?.index || null;
  if (!offlineCopy.offline()) ix = await place.index().catch(() => ix);
  const im = ix?.images?.find((i) => i.id === source.id);
  if (st.source !== source) return;
  page.set({ tags: { of: source.id, tags: im?.tags || [] } });
  const folder = im?.folder ?? /** @type {{ folder?: string }} */ (source).folder ?? null, name = im?.name ?? st.fileName;
  const names = folder && ix ? ix.images.filter((i) => i.folder === folder).map((i) => i.name) : [name];
  await /** @type {NonNullable<typeof imageData>} */ (imageData).of(source.id, { folder, name, sha: im?.sha ?? null, names,
    kept: /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))[root]?.areas?.[source.id] ?? null });
}
// the outlines of an image's areas as last read or written, kept on this device for working offline, in the study index kept
// for the study's root, none kept for an image with none
/** @param {string} id @param {{ damaged: [x: number, y: number][][], interest: [x: number, y: number][][] }} areas */
function keepAreas(id, areas) {
  const root = place.root();
  if (!root) return;
  const all = /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX)), was = all[root], now = { ...was?.areas };
  if (areas.damaged.length || areas.interest.length) now[id] = { damaged: areas.damaged, interest: areas.interest }; else delete now[id];
  if (!was && !Object.keys(now).length) return;
  writeJSON(STUDY_INDEX, { ...all, [root]: { ...(was ?? { at: Date.now(), signedIn: user.signedIn() }), areas: now } });
}
// the read of the open image's areas, which a call of Python's waits for, and whether it is under way
let areasRead = Promise.resolve(), reading = false;
/** @param {ImageSource | null} source */
function readAreasOf(source) {
  reading = true;
  const now = work.during(studyAreas(source).catch((e) => console.warn("the image's study data was not read:", e)), "the image's study data read")
    .then(() => { if (areasRead === now) reading = false; });
  areasRead = now;
}
// the calls of Python's waiting for that read, in the order asked
let posting = Promise.resolve(), waitingToPost = 0;
// one of the study's Python actions; its answer reaches the study's result hook. Python starts with the first, and is
// handed the image's file as it is stored before any (req/shell/python/file-bytes)
/**
 * @param {string} action
 * @param {object} [args]
 * @param {unknown} [echo]
 */
function call(action, args, echo) {
  // one still at work for a study the person left, or in a loop there, is not waited for
  if (!st.worker || pyCalls.some((asked) => asked.left)) pythonWorker();
  pyCalls.push({ end: work.begin(`Python ${action}`), left: false });
  const worker = /** @type {StudyPython} */ (st.worker);
  const post = () => {
    if (worker !== st.worker) return;
    if (st.kept && st.held !== st.kept) {
      worker.open(st.kept.name, st.kept.bytes);
      st.held = st.kept;
    }
    // the study's damaged areas of the image, for the study's Python to leave out (req/shell/data/damaged)
    worker.call(action, args, echo, summaryMasks.api.damaged());
  };
  if (!reading && !waitingToPost) return post();
  // Python is handed the image's damaged areas only once they are read (req/shell/data/damaged)
  waitingToPost++;
  posting = posting.then(() => areasRead).then(() => { waitingToPost--; post(); });
}

// Python started, and its code version known: the ones waiting on it, {ok, bad}
/** @type {{ ok: () => void, bad: (e: Error) => void }[]} */
const started = [];
function pythonReady() {
  if (st.ready) return Promise.resolve();
  if (!st.worker) pythonWorker();
  return /** @type {Promise<void>} */ (new Promise((ok, bad) => started.push({ ok, bad })));
}
// the run a batch waits on, ended by this when Python answers it with an error
/** @type {((e: Error) => void) | null} */
let runFailed = null;

// ---------- the low-memory popup: on a computer with little memory, and whenever the page runs out of it ----------
const OUT_OF_MEMORY = /MemoryError|out of memory|Memory\.grow|allocation failed|Maximum memory|OOM/i;
/** @param {boolean} [ranOut] */
function memoryTip(ranOut) {
  if (!ranOut && readJSON(MEMORY_TIP, false)) return;
  const mac = /Mac|iPhone|iPad/.test(navigator.userAgentData?.platform || navigator.platform);
  $("#memory-mod").textContent = mac ? "⌘" : "Ctrl";
  $("#memory-why").textContent = ranOut
    ? "The page ran out of memory. Please close other tabs and apps, then reload the page."
    : `This computer has ${navigator.deviceMemory} GB of memory and this page needs about ${PAGE_GB} GB. ` +
      "Please close other tabs and apps, so it does not slow down or stop.";
  $("#memory-never").hidden = !!ranOut; /** @type {HTMLInputElement} */ ($("#memory-off")).checked = false;
  if (!(/** @type {HTMLDialogElement} */ ($("#memory-dlg"))).open) /** @type {HTMLDialogElement} */ ($("#memory-dlg")).showModal();
}
$("#memory-off").onchange = () => writeJSON(MEMORY_TIP, /** @type {HTMLInputElement} */ ($("#memory-off")).checked);

// Python's calls on their way, each ended by its answer, its error, or Python stopped; left: asked by a study the
// person has since left, whose answer is nobody's, even once they are back in that study
/** @type {PyCall[]} */
const pyCalls = [];
/** @param {WorkerMessage} m */
function onWorker(m) {
  const asked = m.type === "result" || m.type === "error" ? pyCalls.shift() : null;
  asked?.end();
  if (asked?.left) { statusBar(); return ended(m); }
  if (m.heap != null) { st.heap = m.heap; st.files = m.files || 0; }
  if (m.busy) cpu.py = m.busy;
  // the page opens images itself (req/shell/image/open): Python only holds the file
  if (m.type === "opened") return statusBar();
  if (m.type === "stopped") return pythonGone();
  handle(m); settle(m); statusBar(); ended(m);
}
const ended = (/** @type {WorkerMessage} */ m) => (m.type === "result" || m.type === "error") && unloadIfDone();
// Python shut down once nothing is asked of it, when the user chose to (req/shell/resources-dialog/unload-python): its
// memory freed, and the next call starts it again and hands it the image again
function unloadIfDone() {
  if (!unloading.checked || !st.worker || pyCalls.length) return;
  endPython(); st.heap = null;
  statusBar();
}
// Python stopped answering: what it was asked is over, and the next thing asked starts it again
function pythonGone() {
  const e = new Error(STOPPED);
  study.error?.();
  for (const w of started.splice(0)) w.bad(e);
  runFailed?.(e); settle({ type: "error", text: STOPPED });
  endPython(); pythonStopped = true;
  status(STOPPED, true, { fix: "restart" });
  statusBar();
}
/** @param {WorkerMessage} m */
function handle(m) {
  if (m.type === "progress") status(m.text);
  else if (m.type === "error") {
    // the request that failed is over: its button can be pressed again
    study.error?.();
    if (!st.ready) { st.failed = true; pythonLoads(false, true); }
    for (const w of started.splice(0)) w.bad(new Error(m.text));
    runFailed?.(new Error(m.text));
    // what being offline stops is said plainly: the online icon already says why (req/shell/offline/default)
    // what failed, whole: Python's traceback or the worker's stack, the study's part where it was the study's
    if (!m.offline) log.error({ name: m.pyType ? "PythonError" : "WorkerError", type: m.pyType, message: m.trace || m.text, stack: m.stack || "" }, { src: m.pyType ? "python" : "worker", s: "st" });
    if (m.offline) status(SHORT[m.text] ?? m.text, false, { full: m.text }); else status(m.short ?? "Error: " + m.text, true, { logged: true, full: "Error: " + m.text });
    if (OUT_OF_MEMORY.test(m.text)) memoryTip(true);
  } else if (m.type === "ready") {
    st.ready = true; st.readyInfo = m.info; studyCode = m.code; pythonLoads(false);
    for (const w of started.splice(0)) w.ok();
    study.ready?.(m.info); statusBar(); diskBar();
  } else if (m.type === "result") {
    study.result?.(m.action, m.meta, m.bytes, m.echo);
  }
}
// the image the page has read, shown: in the page's state, the viewer, the steps and the study
/** @param {OpenedMessage & { images: Uint8Array }} m */
function imageOpened(m) {

  st.um = m.meta.um; st.umY = m.meta.um_y;
  page.set({ opening: null, image: { name: st.fileName, source: st.source, W: m.meta.W, H: m.meta.H, um: st.um, umY: st.umY,
    info: m.meta.info, more: m.meta.more || [], planes: m.images, channels: m.meta.channels || null, Z: m.meta.Z || 1, spacing: m.meta.spacing ?? null } });
  busy(false); statusBar();
  showImage();
  const from = systems.ofSource(st.source)?.label ?? (st.source?.kind === "preview" ? `its preview in ${remote.label}` : "this computer");
  step("load", true);
  log.add("image.open", `${from}, ${m.meta.W} × ${m.meta.H} px, ${m.meta.Z || 1} slice(s)`);
  status("Image loaded."); // the study's opened hook says what comes next, if anything
  summaryMasks.opened(); readAreasOf(st.source);
  truth.draw();
  study.opened?.(m.meta);
  // annotation mode lasts as long as the image: this one is in it only when the choice that entered it brought it here
  const resumed = resume; resume = null;
  if (!resumed) { annotating = false; route = null; editBase = null; }
  viewing = null; storeList = null; listing++;
  if (resumed && annotating) tasks.tagging(true);
  showBoxes();
  if (!resumed) { listedFor = null; looked = wantList(); }
  // a draft of the image on this device is offered with the tasks, Load draft in view (req/shell/ground-truth/draft-offer)
  gtSession.opened().then(async () => {
    if (resumed) await resumed.then?.();
    drawAnnotate();
    // the choice just made took the focus with it: it goes to what is left of the box
    if (resumed && document.activeElement === document.body) $("#analysis-box h2").focus({ preventScroll: true });
  });
  truth.paint(); drawAnnotate(); drawWaiting();
  if (st.source && st.source.kind === "local" && makesTruth()) notice(LOCAL_GT(remote));
  if (remote.owns(st.source) && st.pictured !== /** @type {StoreSource} */ (st.source).id) saveThumb(/** @type {StoreSource} */ (st.source).id, st.fileName);
  addressOfOpened();
}

const { tip, closeTip } = tips({ readJSON, writeJSON });

// ---------- loading ----------
const { loadButton, loadHolder, noteSha, remember, recentHere, recentAll, agoTag, agoWords, showRecent, placeLoad } = loadBox({ $, remote, readJSON, page, st, status, storeUser, restudyHeld: unloadImageHeld, closeTip, writeJSON, noteJSON, truth, standing, notice, drawSteps, keptIds,
  // read only while a study is on show
  get manifest() { return /** @type {StudyManifest} */ (manifest); }, get openBytes() { return openBytes; }, get openRemote() { return openRemote; },
  get gtSession() { return gtSession; }, get offlineCopy() { return offlineCopy; }, get putTruthTag() { return putTruthTag; },
  get openRecent() { return openRecent; }, get steps() { return steps; } });
// source: where the image came from, {kind: "local"} or the remote store's source of it
const openBytes = (/** @type {string} */ name, /** @type {ArrayBuffer} */ bytes, /** @type {ImageSource} */ source) => work.during(openNow(name, bytes, source), `opening ${name}`);
/**
 * @param {string} name
 * @param {ArrayBuffer} bytes
 * @param {ImageSource} source
 */
async function openNow(name, bytes, source) {
  // an image chosen while the study is still coming in opens into it, once it is in
  await work.during(studyIn.catch(() => {}), "waiting for the study");
  if (st.img && !gtSession.leaving()) return;
  // another image asks again how to get annotations: the study comes in afresh, out of annotation mode
  if (annotating && !resume) { annotating = false; route = null; viewing = null; editBase = null; await restudy(false); }
  const opened = taken(until("opened")); working(/** @type {HTMLButtonElement} */ (loadHolder()), () => opened);
  st.fileName = name; st.source = source;
  for (const p of steps) p.done = false;
  drawSteps();
  // the file as it came, for Python at a Run (a copy is handed over then) and the problem report
  const kept = st.kept = { name, source, bytes };
  tasks.tagging(false);
  summaryCsv.clear(); summaryMasks.left();
  study.opening?.(name, source);
  st.sha = await sha256(storedPart(bytes));
  if (remote.owns(source)) noteSha(/** @type {StoreSource} */ (source).id, st.sha);
  page.set({ opening: { name } }); statusBar();
  /** @type {StudyViewer} */ (view).clear();
  busy(true, "Reading the image…");
  let im;
  try { im = await openImage(bytes, /** @type {StudyManifest} */ (manifest).view || {}); } catch (e) {
    busy(false); page.set({ opening: null });
    return onWorker({ type: "error", short: ofFile(name, "could not be opened"), text: `${name} could not be read: ${/** @type {Error} */ (e).message || e}` });
  }
  if (st.kept !== kept) return; // another image came meanwhile, or none is open
  const images = im.images;
  const meta = { W: im.W, H: im.H, Z: im.Z, um: im.um, um_y: im.umY, spacing: im.spacing, info: im.info, more: im.more, channels: im.channels };
  imageOpened({ type: "opened", meta, images }); settle({ type: "opened", meta }); statusBar();
}
/** @param {Uint8Array<ArrayBuffer>} bytes */
async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// settings retired: from before each study loaded from one place (req/shell/load/from), and the folders listed and the
// links pasted per study from before Open Image picked by tag (req/shell/drive/dialog), and Show thumbnails, the thumbnails
// now always shown (req/shell/account/settings)
const RETIRED_LISTINGS = "nor-drive-listings";
const RETIRED_LINKS = "nor-drive-links";
const RETIRED_THUMBS = "rauntruth-drive-thumbs";
try { for (const k of ["nor-load-source", "nor-role", RETIRED_LISTINGS, RETIRED_LINKS, RETIRED_THUMBS]) localStorage.removeItem(k); } catch { /* nothing kept */ }
// what study own kept in this browser before, by its study.json's keeps (req/shell/ground-truth/old-stores): nothing where the
// other studies are not known, whose keys it may name
function forgetOld(/** @type {string} */ own, /** @type {readonly string[]} */ old) {
  const studies = selector.listed.map((s) => s.id), whose = { own, studies, shells: [SHELLS, ...Object.keys(OWN_SETTINGS), summaryMasks.startOf(own)] };
  if (!studies.length) return;
  const wrong = old.filter((o) => anothers(o, whose));
  if (wrong.length) console.warn(`an old key the study names may be another's, so it stays: ${wrong.join(", ")}`);
  const its = old.filter((o) => !wrong.includes(o));
  try { for (const k of Object.keys(localStorage)) if (its.some((o) => isOld(k, o))) localStorage.removeItem(k); } catch { /* nothing kept */ }
}
// no image open, and Python, if it holds it, letting it go
function dropImage() {
  if (st.held && st.worker) st.worker.close();

  Object.assign(st, { kept: null, held: null, fileName: "", source: null, sha: "", um: null, umY: null });
  page.set({ image: null, opening: null });
  viewing = null; storeList = null; listing++;
}
// the study mounted again in place, Python kept; again: the image open, opened again in it
function restudy(again = true) {
  if (!again) { annotating = false; route = null; resume = null; editBase = null; }
  return swapping = swapping.then(async () => {
    // no study came in before this turn: there is none to mount again
    if (!manifest) return;
    const { ready, readyInfo } = st, id = manifest.id, image = again && st.img ? st.kept : null, ruler = image && view?.rulerHeld();
    dropImage();
    leaveStudy();
    try { await mountStudy(id); } catch (e) { return status("Error: " + (/** @type {Error} */ (e).message || e), true); }
    if (ready) { st.ready = true; st.readyInfo = readyInfo; study.ready?.(readyInfo); }
    statusBar(); status(READY);
    if (image) await openBytes(image.name, image.bytes, image.source);
    if (ruler && st.kept?.name === image?.name) view?.rulerBack(ruler);
  });
}
// The study mounted again, on the image open or (again false) with none, the page held on screen as it is until it is back
// (req/shell/annotate/held): the browser keeps showing what it showed while the change is made, where it can
function restudyHeld(again = true) { return work.during(restudyHeldNow(again), "the study started over"); }
/** @param {boolean} again */
function restudyHeldNow(again) {
  if (!document.startViewTransition) return restudy(again);
  const root = document.documentElement;
  root.dataset.held = "";
  /** @type {ReturnType<typeof restudy> | undefined} */
  let mounted;
  const t = document.startViewTransition(() => (mounted = restudy(again)));
  t.ready.catch(() => {}); // the browser giving the hold up shows the page as it then is: only the hold is lost
  t.finished.finally(() => { delete root.dataset.held; });
  return t.updateCallbackDone.then(() => mounted, () => mounted);
}


// what the study says of an image's model, {needed, locked, saved}, or null where it says nothing: from the study
// index's requests for ground truth, the study file's marks and this device's record of what it saved
/** @typedef {{ [study: string]: string[] | undefined }} SavedShas */
const savedHere = () => { const l = /** @type {SavedShas} */ (readJSON(GT_SAVED, {}))[/** @type {string} */ (manifest?.id)]; return new Set(Array.isArray(l) ? l : []); };
const noteSaved = (/** @type {string} */ sha) => {
  const all = /** @type {SavedShas} */ (readJSON(GT_SAVED, {})), l = new Set(Array.isArray(all[/** @type {StudyManifest} */ (manifest).id]) ? all[/** @type {StudyManifest} */ (manifest).id] : []);
  if (!l.has(sha)) writeJSON(GT_SAVED, { ...all, [/** @type {StudyManifest} */ (manifest).id]: [...l, sha] });
};
/**
 * @param {Map<string, { needed: boolean }>} map
 * @param {import("../models/lock.js").Marks} marks
 * @param {string} id
 * @param {string} sha
 * @returns {{ needed: boolean | null, locked: boolean, saved: boolean } | null}
 */
function standing(map, marks, id, sha) {
  return standingOf(map, marks, id, sha, savedHere());
}
// an image's tag, [text, title, state], from its standing: its model locked (the lock alone), else saved from here, else GT wanted
/**
 * @param {ReturnType<typeof standing>} g
 * @returns {[text?: string, title?: string, state?: string]}
 */
function truthTag(g) {
  if (!g) return [];
  if (g.locked) return ["", "Its model is locked by the study's owner", "locked"];
  if (g.saved) return ["yours: saved", "You saved its model from this device", "saved"];
  return g.needed ? ["GT wanted", "A study owner marked it as needing ground truth", "wanted"] : [];
}
/** @type {(tag: HTMLElement | null, g: ReturnType<typeof standing>) => void} */
const putTruthTag = (tag, g) => {
  const [text, title, state] = truthTag(g);
  if (!tag || !state) return;
  if (state === "locked") { setHTML(tag, lockIcon(html)); tag.setAttribute("role", "img"); tag.setAttribute("aria-label", "Locked"); } else tag.textContent = /** @type {string} */ (text);
  Object.assign(tag.dataset, { help: title, state });
};

const { throttle, throttled, openRemote, openRecent, openStored, remoteLeft, reopenRemote, remoteDialog, ownBrowser } = imageDialog({ $, remote, readJSON, writeJSON, remember, picture, tip, openBytes, busy, idOf, sizeText,
  thumbUrl, keptIds, recentHere, RECENT, place, agoTag, agoWords, truth, standing, storeUser, say, turning,
  // read only while a study is on show
  get manifest() { return /** @type {StudyManifest} */ (manifest); }, get offlineCopy() { return offlineCopy; }, get loading() { return loading; },
  set loading(v) { loading = v; }, get base() { return base; }, get study() { return study; },
  get studyIn() { return studyIn; }, opens: true });

const bytesOf = (/** @type {string} */ k) => 2 * (k.length + (localStorage.getItem(k) || "").length); // UTF-16

// ---------- the user: whoever opened the page on this device, and what the site keeps here ----------
// what each of the shell's own setting keys holds, in the user's words
/** @type {{ [key: string]: string }} */
const OWN_SETTINGS = {
  [THEME]: "Theme", [BARS]: "Left bar width", [REMOTE_LINK]: `Last ${systems.names("label")} link`,
  [AUTO_SAVE]: `Auto-save images from ${systems.names("label")}`,
  [RECENT]: `Recent images from ${systems.names("label")}`,
  [LOCAL_RECENT]: "Recent files from this computer",
  [RECENT_TAGS]: "Each recent image's lock and tags as last read, shown at once",
  [STUDY_INDEX]: "Each study's index of its images as last read, for working offline",
  ...Object.fromEntries(systems.all.flatMap((s) => [[s.wait.key, `Wait after ${s.short} downloads were throttled`], ...Object.entries(s.keeps ?? {})])),
  [TOGGLES]: "Each study's Model menu, its toggles as you left them",
  [TIPS]: "Tips you closed",
  [TIPS_OFF]: "Tips in the empty viewer turned off",
  [SEEN_VERSION]: "Version you saw last",
  [MEMORY_TIP]: "Low-memory popup turned off",
  [UPDATE_BUBBLE]: "Popup after updates turned off",
  ...Object.fromEntries(companies.map((c) => [c.key, [c.keyLabel, c.access.kept].filter(Boolean).join(", and ")])),
  [SETTINGS_FILES]: "The settings of each account signed in with here, and this computer's own",
  [UNDER_WAY]: `Saves to ${systems.names("label")} under way, to finish one that was cut short`,
  [OUTBOX]: `Annotations waiting to be saved to ${systems.names("label")}`,
  [GT_SAVED]: `The images you saved an annotation of in each study`,
  [MOTION]: "Animations turned off",
  [UNLOAD_PYTHON]: "Unload Python after each run",
  [RESOURCES]: "The status bar's disk, memory, network and CPU: auto-hiding or always open",
  [KEYS_LOOK]: "The look of the keys on the image",
  [KEYS_SIZE]: "The size of the keys on the image",
  [KEYS_CLEAR]: "How transparent the keys on the image are",
  [APP_ASKED]: "Asked for the site as an app",
  [WELCOME]: "Sign in or go on anonymously, as answered on opening the page",
  [DIRECTORY]: "Each study's name, stage and description as its settings file last said them, for the study list",
};
// What the site keeps, by what it takes to work offline (req/shell/storage/manage): a section per study, then what they share; settings
// apart, which Settings keeps (req/shell/account/settings), and with them what nobody names. An entry: {kind, name, what, size, del, held, ask}, del
// absent for what cannot go alone. Kinds in a section's order:
const KINDS = ["site", "python", "code", "image", "thumb", "selections", "other"];
const SHARED_ABOUT = "The site itself, so it opens offline; Python itself; and the packages two studies or more use.";
// which offline mark a study carries: "site" for one that needs nothing beyond the site's own copy
/** @type {(s: import("./offline.js").StudyFiles | undefined) => "site" | "study"} */
const markOf = (s) => (s && !s.manifest.python && !s.manifest.offline?.length ? "site" : "study");
// a package's name from its wheel's file name
const packageOf = (/** @type {string} */ url) => decodeURIComponent(/** @type {string} */ (url.split("/").pop())).split("-")[0].replace(/_/g, "-");
// [{id, title, about, mark, entries}], what the settings take apart from them, and the rest
/** @returns {Promise<{ sections: StoredSection[], settings: number, overhead: number }>} */
async function inventory() {
  const drop = (/** @type {string[]} */ ...keys) => keys.forEach((k) => { try { localStorage.removeItem(k); } catch { /* nothing kept */ } });
  const studies = await offlineCopy.studyFiles().catch((e) => { console.warn("the studies could not be read:", e); return /** @type {import("./offline.js").StudyFiles[]} */ ([]); });
  const live = await offlineCopy.available().catch(() => /** @type {Set<string>} */ (new Set()));
  const sections = studies.map((s) => /** @type {StoredSection} */ ({ id: "study:" + s.id, study: s.id, title: s.title, mark: live.has(s.id), folders: !!s.manifest.root, kind: markOf(s), entries: [] }));
  /** @type {StoredSection} */
  const shared = { id: "shared", title: "Shared", about: SHARED_ABOUT, entries: [] };
  // a study's own, else the study on show's: kept before images were told apart by study
  const sectionOf = (/** @type {string | null | undefined} */ id) => sections.find((x) => x.study === id) || sections.find((x) => x.study === manifest?.id) || shared;
  // each section's thumbnails and its folders' previews, one record
  /** @typedef {{ pics: number, previews: number, size: number, dels: (() => unknown)[] }} Thumbs */
  const /** @type {Map<StoredSection, Thumbs>} */ thumbsOf = new Map(), /** @type {(x: StoredSection, size: number, del: () => unknown, preview?: boolean) => void} */ thumb = (x, size, del, preview) => {
    const t = thumbsOf.get(x) || { pics: 0, previews: 0, size: 0, dels: [] };
    t[preview ? "previews" : "pics"]++; t.size += size; t.dels.push(del); thumbsOf.set(x, t);
  };
  const unused = { size: 0, dels: /** @type {(() => unknown)[]} */ ([]) };
  // the study each remote image belongs to: the one it was kept in, else the one it was last opened in
  /** @type {{ [id: string]: string }} */
  const studyOf = {};
  for (const r of /** @type {{ id: string, study?: string }[]} */ (readJSON(RECENT, []))) if (r.study && !(r.id in studyOf)) studyOf[r.id] = r.study;
  let settings = 0, overhead = 0, /** @type {string[]} */ keys = [];

  try { keys = Object.keys(localStorage); } catch { /* no storage */ }
  const stores
 = window.caches ? await Promise.all((await caches.keys()).map(async (n) => ({ name: n, cache: await caches.open(n) }))) : [];
  const images = stores.find((c) => c.name === IMAGES);
  if (images) for (const q of await images.cache.keys()) { const kept = (await images.cache.match(q))?.headers.get(IMAGE_STUDY); if (kept) studyOf[idOf(q.url)] = kept; }

  /** @type {Map<string, { name: string, whats: Set<string>, keys: string[], size: number, dels?: (() => unknown)[] }>} */
  const selections = new Map();
  for (const k of keys) {
    if (OWN_SETTINGS[k]) { settings += bytesOf(k); continue; }
    const masked = summaryMasks.keyOf(k);
    if (masked) {
      if (masked.study === manifest?.id) {
        const im = selections.get(masked.image) || { name: masked.image, whats: new Set(), keys: [], size: 0 };
        im.whats.add("summary mask"); im.keys.push(k); im.size += bytesOf(k); selections.set(masked.image, im);
      } else sectionOf(masked.study).entries.push({ kind: "selections", name: masked.image, what: "Your selections: summary mask", size: bytesOf(k), del: () => drop(k), held: true, ask: true });
      continue;
    }
    const s = study.stored?.(k);
    if (s && s.group === "images") {
      const im = selections.get(s.image) || { name: s.image, whats: new Set(), keys: [], size: 0 };
      im.whats.add(s.what); im.keys.push(k); im.size += bytesOf(k); selections.set(s.image, im);
    } else if (s) settings += bytesOf(k);
    else overhead += bytesOf(k);
  }
  // a draft of ground truth kept in IndexedDB joins its image's selections, in its study's section (req/shell/ground-truth/save-draft)
  /** @type {Awaited<ReturnType<typeof gtDrafts.all>>} */
  let kept = [];
  try { kept = await gtDrafts.all(); } catch (e) { console.warn("the ground-truth drafts could not be read:", e); }
  for (const r of kept) {
    const size = JSON.stringify(r).length, del = () => gtDrafts.delete(r.study, r.sha256);
    if (r.study === manifest?.id) {
      const im = selections.get(r.name) || { name: r.name, whats: new Set(), keys: [], size: 0 };
      im.whats.add("ground-truth draft"); im.size += size; (im.dels ||= []).push(del); selections.set(r.name, im);
    } else sectionOf(r.study).entries.push({ kind: "selections", name: r.name, what: "Your selections: ground-truth draft", size, del, held: true, ask: true });
  }
  for (const im of selections.values()) sectionOf(manifest?.id).entries.push({ kind: "selections", name: im.name, what: "Your selections: " + [...im.whats].join(", "), size: im.size,
    del: () => { drop(...im.keys); return Promise.all((im.dels || []).map((f) => f())); }, held: true, ask: true });

  // the packages: whose they are; Python itself, the lock naming its packages and the build's vendored list, shared
  /** @type {Map<string, import("./offline.js").StudyFiles[]>} */
  const users = new Map();
  for (const s of studies) for (const u of s.python) users.set(u, [...(users.get(u) || []), s]);
  const itself = new Set(offlineCopy.core), python = { size: 0, dels: /** @type {(() => unknown)[]} */ ([]) };

  const /** @type {{ [study: string]: number }} */ code = {}, site = { size: 0, files: 0, del: /** @type {(() => Promise<boolean>) | null} */ (null) };

  for (const { name: c, cache } of stores) {
    for (const req of await cache.keys()) {
      // one dropped since the keys were read, as the thumbnails beyond the latest hundred are, is gone
      const res = await cache.match(req);
      if (!res) continue;
      const u = new URL(req.url), size = await keptSize(res), del = () => cache.delete(req);
      if (c === offlineCopy.siteCache()) {
        const id = u.pathname.match(/\/studies\/([\w-]+)\//)?.[1];
        if (id && sections.some((x) => x.study === id)) code[id] = (code[id] || 0) + size;
        else { site.size += size; site.files++; }
        site.del = () => caches.delete(c);
        continue;
      }
      if (c === THUMBS_CACHE) {
        thumb(sectionOf(studyOf[idOf(req.url)]), size, del);
        continue;
      }
      if (c === FOLDER_PREVIEWS) {
        thumb(sectionOf(res.headers.get(IMAGE_STUDY)), size, del, true);
        continue;
      }
      if (c === IMAGES) {
        const at = Number(res.headers.get(IMAGE_AT)), id = idOf(req.url);
        sectionOf(studyOf[id]).entries.push({ kind: "image", name: decodeURIComponent(res.headers.get(IMAGE_NAME) || id), size, del,
          what: `Image from ${(systems.ofKept({ kind: res.headers.get(IMAGE_STORE) ?? undefined }) ?? remote).label}` + (at ? " · saved " + new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "") });
        continue;
      }
      if (itself.has(req.url) || u.pathname.endsWith("/vendor/wheels.json")) { python.size += size; python.dels.push(del); continue; }
      const who = users.get(req.url) || [];
      const entry = { kind: "python", name: packageOf(req.url), size, del };
      if (who.length === 1) sectionOf(who[0].id).entries.push({ ...entry, what: "Python package" });
      else if (who.length) shared.entries.push({ ...entry, what: "Python package, used by " + who.map((x) => x.title).join(", ") });
      else { unused.size += size; unused.dels.push(del); }
    }
  }
  for (const x of sections) if (code[/** @type {string} */ (x.study)]) x.entries.push({ kind: "code", name: "Its pages and code", what: "Part of the site's copy, kept whole with it", size: code[/** @type {string} */ (x.study)] });
  for (const [x, t] of thumbsOf) {
    const what = [t.pics && `${t.pics} ${t.pics === 1 ? "image" : "images"}`, t.previews && `${t.previews} ${t.previews === 1 ? "folder's" : "folders'"} previews`].filter(Boolean).join(", ");
    x.entries.push({ kind: "thumb", name: "Thumbnails", what: `Small pictures for the ${remote.label} dialog: ${what}`, size: t.size, del: () => Promise.all(t.dels.map((d) => d())) });
  }
  if (unused.dels.length) shared.entries.push({ kind: "other", name: "Older code", what: `${unused.dels.length} files no study uses now`, size: unused.size, del: () => Promise.all(unused.dels.map((d) => d())) });
  if (python.dels.length) shared.entries.push({ kind: "python", name: "Python itself", what: "Every study runs on it", size: python.size, del: () => Promise.all(python.dels.map((d) => d())) });
  if (site.files) shared.entries.push({ kind: "site", name: "The site itself", what: `${site.files} files, so it opens offline; deleting it deletes every study's pages too`, size: site.size + Object.values(code).reduce((a, b) => a + b, 0), del: site.del, held: true });
  const all = [...sections, shared];
  for (const x of all) x.entries.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.name.localeCompare(b.name));
  return { sections: all, settings, overhead };
}
// the Storage tab; fresh: just opened, every section folded, where a redraw after a deletion keeps what the user unfolded
/** @param {boolean} fresh */
function storageTab(fresh) { return work.during(listStorage(fresh), "the storage listing"); }
/** @param {boolean} fresh */
async function listStorage(fresh) {
  const list = $("#storage-list"), open = new Set(fresh ? [] : [.../** @type {NodeListOf<HTMLElement>} */ (list.querySelectorAll(".group[open]"))].map((g) => g.dataset.group));
  if (fresh) { list.textContent = "Reading what this device keeps…"; $("#storage-total").textContent = ""; }
  const { sections, settings, overhead } = await inventory();
  const held = () => { $("#storage-reload").hidden = false; $("#storage-msg").textContent = "The page still holds what you deleted until it reloads."; };
  /** @type {(items: StoredEntry[], ask: string | false | undefined) => Promise<void>} */
  const act = work.counting("what the device keeps deleted", async (items, ask) => {
    if (ask && !confirm(ask)) return;
    for (const e of items) await /** @type {() => unknown} */ (e.del)();
    if (items.some((e) => e.held)) held();
    storageTab(false);
  });
  // each study's colour follows its place among the studies, never its size; Shared and Settings are greys
  const studyIds = sections.filter((x) => x.study).map((x) => x.id);
  const colour = (/** @type {StoredSection} */ x) => (x.study ? `var(--series-${(studyIds.indexOf(x.id) % 8) + 1})` : "var(--dim)");
  const sizeOf = (/** @type {StoredSection} */ x) => x.entries.reduce((a, e) => a + e.size, 0);
  const largest = Math.max(1, ...sections.map(sizeOf));
  const ordered = [...sections.filter((x) => x.study && x.entries.length), ...sections.filter((x) => !x.study), ...sections.filter((x) => x.study && !x.entries.length)];
  const icon = (/** @type {string} */ d) => html`<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const DOWNLOAD = "M8 2v8.5M4.5 7 8 10.5 11.5 7M2.5 13.5h11", BIN = "M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4";
  const moreToKeep = ordered.some((x) => x.study && x.mark && x.folders);
  redraw(list, ...ordered.map((x) => {
    const items = x.entries, size = sizeOf(x), gone = items.filter((e) => e.del);
    const box = document.createElement("details"); box.className = "group"; box.dataset.group = x.id; box.open = open.has(x.id) && !!items.length;
    box.classList.toggle("empty", !items.length);
    const needs = x.folders ? "its Python and at least one of its images" : "its Python";
    const about = x.about || (x.kind === "site" ? (x.mark ? SAYS.site : "") : x.mark ? `Available offline: ${needs} ${x.folders ? "are" : "is"} on this device.` : `Not available offline yet: it needs ${needs} on this device.`);
    const kept = items.length ? `${items.length} ${items.length === 1 ? "entry" : "entries"}, ${sizeText(size)}` : "Nothing kept on this device";
    setHTML(box, html`<summary><span class="swatch" style="background: ${colour(x)}"></span><span class="title" ${attrs({ "data-help": about || null })}>${x.title}</span><span class="bar" data-help="${kept}"><i style="width: ${items.length ? `${Math.max(2, Math.round((size / largest) * 100))}%` : "0%"}; background: ${colour(x)}"></i></span></summary>`);
    const row = /** @type {HTMLElement} */ (box.firstChild), slot = () => { const s = document.createElement("span"); s.className = "slot"; row.append(s); return s; };
    // the row's right-hand columns, each kept where it is empty: more to keep, offline or not, and clearing
    const more = moreToKeep ? slot() : null, offline = slot(), bin = slot();
    if (x.mark) markOffline(offline, x.kind || "study", true);
    // a study not available offline offers to make it so; one with a remote folder, to keep more of its images
    if (x.study && (!x.mark || x.folders)) {
      const make = Object.assign(document.createElement("button"), { type: "button", className: "icon-btn make-offline" });
      make.dataset.log = "make-offline";
      setHTML(make, icon(DOWNLOAD)); make.setAttribute("aria-label", "Make Available Offline"); make.dataset.help = "Make Available Offline";
      make.onclick = (e) => { e.preventDefault(); offlineCopy.makeAvailable(/** @type {string} */ (x.study), () => storageTab(false)); };
      (x.mark ? /** @type {HTMLElement} */ (more) : offline).append(make);
    }
    if (gone.length) {
      const clear = Object.assign(document.createElement("button"), { type: "button", className: "icon-btn clear" });
      clear.dataset.log = "clear-cache";
      setHTML(clear, icon(BIN)); clear.setAttribute("aria-label", "Clear cache"); clear.dataset.help = "Clear cache: delete what this device keeps here";
      const ask = x.study ? `Delete everything kept for ${x.title} on this device? What other studies use stays, and so do its pages, kept with the site.`
        : `Delete all ${gone.length} of "${x.title}" from this device?`;
      clear.onclick = (e) => { e.preventDefault(); act(gone, ask); };
      bin.append(clear);
    }
    for (const e of items) {
      const row = document.createElement("div"); row.className = "entry"; row.dataset.name = e.name; row.dataset.kind = e.kind;
      setHTML(row, html`<span class="label"><span class="name"></span>${e.what ? html`<span class="what"></span>` : ""}</span><span class="size">${sizeText(e.size)}</span>${
        e.del ? html`<button type="button" class="del" data-log="delete-entry" data-help="Delete from this device" aria-label="Delete ${e.name} from this device">×</button>` : html`<span class="del-none"></span>`}`);
      /** @type {HTMLElement} */ (row.querySelector(".name")).textContent = e.name;
      if (e.what) /** @type {HTMLElement} */ (row.querySelector(".what")).textContent = e.what;
      if (e.del) /** @type {HTMLElement} */ (row.querySelector(".del")).onclick = () => act([e], e.ask && `Delete everything kept for ${e.name}?`);
      box.append(row);
    }
    return box;
  }));
  // one bar of all the site keeps: a segment per section keeping anything, then Settings, each named in its hover and the legend
  const parts = [...ordered.filter((x) => x.entries.length).map((x) => ({ name: x.title, size: sizeOf(x), colour: colour(x) })), { name: "Settings", size: settings + overhead, colour: "color-mix(in srgb, var(--dim) 45%, transparent)" }];
  const total = parts.reduce((a, p) => a + p.size, 0);
  const est = await navigator.storage?.estimate?.().catch(() => null);
  showDisk(total);
  redrawHTML($("#storage-bar"), html`${parts.map((p) => html`<span class="seg" style="flex-grow: ${Math.max(p.size, total / 200)}; background: ${p.colour}" data-help="${p.name}: ${sizeText(p.size)}"></span>`)}`);
  const totalEl = $("#storage-total");
  totalEl.textContent = sizeText(total);
  totalEl.dataset.help = est?.quota ? `All this site keeps on this device; the browser allows it up to ${sizeText(est.quota)}.` : "All this site keeps on this device.";
  $("#storage-cache").dataset.help = "Not counted here: Python's files, about 50 MB, which the browser keeps in its own cache for 30 days. " +
    "The site can neither measure nor clear that cache; the browser's own \"clear browsing data\" for cached files does.";
  const link = Object.assign(document.createElement("button"), { type: "button", className: "link", id: "storage-settings" });
  link.onclick = () => { /** @type {HTMLDialogElement} */ ($("#usage-dlg")).close(); $("#open-settings").click(); };
  redraw($("#storage-legend"), ...parts.map((p) => {
    const chip = p.name === "Settings" ? link : document.createElement("span");
    setHTML(chip, html`<i style="background: ${p.colour}"></i>${p.name}`);
    return chip;
  }));
}
// the menu's avatar lies over the header's: a click on it closes the menu, as one on the header's would
$("#who-avatar").onclick = () => { /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false; };
$("#manage-storage").onclick = () => { /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false; usage("storage"); };

// the settings kept on this device only, the shell's and the study on show's, each {key, label, size}; who is signed
// in is Sign out's to forget
/** @returns {{ key: string, label: string, size: string }[]} */
// each tip by its words, as Settings lists those closed
/** @type {{ [id: string]: string }} */
const TIP_WORDS = { "recent-files": "recent files", "sign-in": "signing in", "renewal-flicker": "why the flicker" };
// a tip of the empty viewer named by its title: the page's tip-<n>, a study's tip-<study>-<n> while that study is open
/** @param {string} id */
function tipTitle(id) {
  const m = /^tip-(?:([\w-]+)-)?(\d+)$/.exec(id);
  if (!m) return null;
  const list = m[1] ? (m[1] === manifest?.id ? manifest.tips ?? [] : []) : pageTips();
  return list.find((t) => t.n === Number(m[2]))?.title ?? null;
}
// whose settings these may be too: those joined to the account signed in with, and the others kept here
const settingsHere = () => (signIn.signedIn() ? [...signIn.settings.joined().map((p) => ({ p, on: true })), ...signIn.settings.others().map((p) => ({ p, on: false }))] : [])
  .map(({ p, on }) => ({ id: p.id, ...personWords(p), on }));
// the settings kept here of everyone but who the page shows, each to be forgotten
const OF = "settings-of:";
// the Model menu's toggles of the study on show, in its own words, where it has any for them (its study.json's keeps)
const TOGGLES_OF = "toggles-of:";
const togglesListed = () => {
  const words = manifest?.keeps?.toggles, id = manifest?.id ?? "", on = togglesKept()[id];
  return words && on ? [{ key: TOGGLES_OF + id, label: words, size: sizeText(2 * JSON.stringify(on).length) }] : [];
};
const othersKept = () => signIn.settings.others().filter((p) => p.accounts.length).map((p) => ({ key: OF + p.id, label: `Settings of ${personWords(p).name}`, size: "" }));
function deviceSettings() {
  /** @type {string[]} */
  let keys = [];
  try { keys = Object.keys(localStorage); } catch { /* no storage */ }
  return /** @type {{ key: string, label: string, size: string }[]} */ (keys.map((k) => {
    const label = OWN_SETTINGS[k] && !FOLLOWS.includes(k) && ![...companies.map((c) => c.key), TOGGLES, SETTINGS_FILES, AUTO_SAVE, WELCOME, APP_ASKED].includes(k) ? OWN_SETTINGS[k] : !OWN_SETTINGS[k] && study.stored?.(k)?.group === "settings" ? /** @type {NonNullable<ReturnType<NonNullable<AllHooks["stored"]>>>} */ (/** @type {NonNullable<AllHooks["stored"]>} */ (study.stored)(k)).what : null;
    return label && { key: k, label, size: sizeText(bytesOf(k)) };
  }).filter(Boolean).concat(log.bytes() ? [{ key: LOG_ENTRY, label: LOG_LABEL, size: sizeText(log.bytes()) }] : [], togglesListed(), othersKept())).sort((a, b) => a.label.localeCompare(b.label));
}
// Settings (req/shell/account/settings): the settings that follow the user, as the shell keeps them, and those kept on this device only
const sampled = sampleKeys(), sampleStage = el("div", { className: "keys-sample" });
sampleStage.append(sampled);
const settings = settingsDialog({
  dialog: /** @type {HTMLDialogElement} */ ($("#settings-dlg")),
  groups: () => [
    ...(settingsHere().length ? [{ id: "whose", title: "Your other accounts", fields: [
      { key: "whose-settings", label: "Your other accounts", kind: /** @type {const} */ ("people"), entries: settingsHere, put: (/** @type {string} */ id, /** @type {boolean} */ on) => signIn.settings[on ? "join" : "part"](id) },
    ] }] : []),
    { title: "Looks", fields: [
      { key: THEME, label: "Theme", kind: "choice", raw: true, fallback: "", options: [["", "Follow the system"], ["dark", "Dark"], ["light", "Light"]] },
      { key: RESOURCES, label: "Autohide the status bar's disk, memory, network and CPU", kind: "toggle", on: "auto", off: "open", fallback: "auto" },
      { key: TIPS_OFF, label: "Tips in the empty viewer", kind: "toggle", on: false, off: true, fallback: false },
    ] },
    { id: "keys", title: "Keys on the image", fields: [
      { key: KEYS_LOOK, label: "Look", kind: "choice", fallback: "keyboard", options: [["keyboard", "Old keyboard"], ["laptop", "Laptop keyboard"]] },
      { key: KEYS_SIZE, label: "Size", kind: "range", min: KEYS_SIZES.min, max: KEYS_SIZES.max, step: 5, fallback: KEYS_SIZES.first, words: (v) => `${v}%` },
      { key: KEYS_CLEAR, label: "Transparency", kind: "range", min: KEYS_CLEARS.min, max: KEYS_CLEARS.max, step: 5, fallback: KEYS_CLEARS.first, words: (v) => `${v}%` },
    ], sample: { node: sampleStage, draw: (value) => lookOfKeys(sampled, { look: value(KEYS_LOOK), size: value(KEYS_SIZE), clear: value(KEYS_CLEAR) }) } },
    { title: "A slow computer", fields: [
      { key: MOTION, label: "Animations", kind: "toggle", on: true, off: false, fallback: true },
      { key: UNLOAD_PYTHON, label: "Unload Python after each run", kind: "toggle", on: true, off: false, fallback: false },
    ] },
    { title: "Little disk space", fields: [
      { key: AUTO_SAVE, label: "Auto-save images, on this device", kind: "toggle", on: "on", off: "off", fallback: "on" },
    ], link: { id: "storage", label: "Manage storage…", open: () => usage("storage") } },
    { title: "Privacy", folds: [
      { id: "remembered", title: "Remembered from your work", action: "Clear", clears: "all", fields: [
        { key: REMOTE_LINK, label: `Last ${systems.names("label")} link`, kind: "remembered", value: (v) => (v ? `Last ${(systems.ofLink(String(v))?.system ?? remote).short} link: ${v}` : null) },
        { key: RECENT, label: `Recent images from ${systems.names("label")}`, kind: "list", name: (/** @type {{ study?: string, name?: unknown }} */ r) => (r.study ? `${r.study}: ` : "") + r.name },
      ] },
      { id: "device", title: "Kept on this device only", action: "Clear all", clears: "device", fields: [
        { key: "device-only", label: "Kept on this device only", kind: "device", entries: deviceSettings },
      ] },
    ] },
    { title: "Tips you missed", folds: [
      { id: "dismissed", title: "Popups and tips you dismissed", action: "Show all again", clears: "all", fields: [
        { key: TIPS, label: "Tips you closed", kind: "set", name: (id) => `Tip: ${TIP_WORDS[id] ?? tipTitle(id) ?? id.replace(/-/g, " ")}` },
        { key: MEMORY_TIP, label: "Low-memory popup", kind: "remembered", value: (v) => (v === true ? "The low-memory popup" : null) },
        { key: UPDATE_BUBBLE, label: "Popup after updates", kind: "remembered", value: (v) => (v === true ? "The popup after updates" : null) },
        { key: WELCOME, label: "The opening question", kind: "remembered", value: (v) => `The opening question: ${(/** @type {{ choice?: string }} */ (v)).choice === "anonymous" ? "go on anonymously" : "sign in"}` },
        { key: APP_ASKED, label: "Installing the site as an app", kind: "remembered", raw: true, value: () => "The offer to install the site as an app" },
        { key: SEEN_VERSION, label: "Version you saw last", kind: "remembered", value: (v) => `What's new, last shown for version ${v}` },
      ] },
    ] },
  ],
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => {
    // the log listed is the Study page's; Study Setup's goes with it
    if (k === LOG_ENTRY) { if (v === null) { log.clear(); try { indexedDB.deleteDatabase(dbName("setup")); } catch { /* none kept */ } } return; }
    if (k.startsWith(TOGGLES_OF)) { if (v === null) { const { [k.slice(TOGGLES_OF.length)]: _, ...left } = togglesKept(); writeJSON(TOGGLES, left); } return; }
    if (k.startsWith(OF)) { if (v === null) signIn.settings.forget(k.slice(OF.length)); return; }
    try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode: this page only */ }
    signIn.changed(k);
  },
  where: () => signIn.kept(),
  saved: () => { reapply(); status("Saved your settings."); },
  cleared: () => { reapply(); status("Cleared what this device alone kept."); },
});
// the settings that follow the user, drawn again once the account's or the Settings dialog's have replaced this device's
function reapply() {
  let t = null;
  try { t = localStorage.getItem(THEME); } catch { /* no storage */ }
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  drawMotion(); showUnloading(); showResources(); showRecent(); showAccess(); showKeysLook(); idle.redraw();
}
$("#open-settings").onclick = () => { /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false; settings.open(); };
$("#storage-reload").onclick = () => location.reload();
$("#usage-dlg").addEventListener("close", () => { $("#storage-msg").textContent = ""; });

// ---------- downloads and ground truth ----------
// a download (req/shell/image/download): where the browser can ask, it asks where to save and under which name, offering name;
// elsewhere, or where it refuses to ask, the browser saves it as its own settings say
/**
 * @param {string} name
 * @param {BlobPart} text
 * @param {string} [type]
 */
async function saveFile(name, text, type) {
  const blob = new Blob([text], type ? { type } : {});
  if (typeof window.showSaveFilePicker === "function") {
    const ext = /\.[^.]+$/.exec(name)?.[0];
    let handle = null;
    try { handle = await window.showSaveFilePicker({ suggestedName: name, ...(type && ext ? { types: [{ accept: { [type]: [ext] } }] } : {}) }); }
    catch (e) { if (/** @type {Error | null | undefined} */ (e)?.name === "AbortError") return; }
    if (handle) {
      try {
        await work.during((async () => { const w = await handle.createWritable(); await w.write(blob); await w.close(); })(), `saving ${handle.name}`);
      } catch (e) { return failed(ofFile(handle.name, "not saved"), e); }
      return calls.downloaded(handle.name);
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  after(1000, () => URL.revokeObjectURL(a.href));
  calls.downloaded(name);
}
$("#image-dl").onclick = () => { if (st.kept) saveFile(st.kept.name, st.kept.bytes); };
// the shell's icons, by name, each a new copy of the page's own: done, part, todo; cls its class
const icon = (/** @type {string} */ name, /** @type {string} */ cls = "") => {
  const svg = /** @type {SVGSVGElement} */ (nodeOf(html`<svg ${attrs({ class: cls || null })} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"></svg>`));
  svg.append(...$(`#icons .${name}`).cloneNode(true).childNodes);
  return svg;
};
// listedFor: what the store has said of the image open, by its SHA-256: found, what it holds of the image or null for none, once its
// opening asked; locked, whether its owner locked its model; a save, or another opening, lets it go
let listing = 0, /** @type {Listed | null} */ listedFor = null;
const { drawAnnotate, wantList, lookEarly, tasks, drawWaiting, algorithms, runsFirst, drawDownloads, saveTable, submitTruth, othersModel, startAnalysis, loadCommon, clearAnnotations } = analysisBox({ $, remote, icon, outline, status, failed, REPO, signIn: user, st, truth, stageAllows, showBoxes, log, restudyHeld, editing, page, makesTruth, drawSteps, notice, readJSON,
  writeJSON, noteSaved, savedHere, maySave, mayManage, readStage, step, working, saveFile, drawEdges, drawMode, analysisNow, calls,
  holdView: (on, text) => busy(on, text), held: (patch) => { if ("tagging" in patch) menus.framing(framing()); watched?.setByShell(patch); }, get manifest() { return manifest; }, get steps() { return steps; },
  get view() { return view; }, get memberIds() { return selector.memberIds; },
  get listedReady() { return selector.listedReady; }, get listing() { return listing; }, set listing(v) { listing = v; }, get listedFor() { return listedFor; },
  set listedFor(v) { listedFor = v; }, get storeList() { return storeList; }, set storeList(v) { storeList = v; },
  get annotating() { return annotating; }, set annotating(v) { annotating = v; }, get study() { return study; },
  get viewing() { return viewing; }, set viewing(v) { viewing = v; viewingChanged(); }, get route() { return route; }, set route(v) { route = v; },
  get resume() { return resume; }, set resume(v) { resume = v; }, get lifetime() { return lifetime; }, get gtSession() { return gtSession; },
  get editBase() { return editBase; }, set editBase(v) { editBase = v; }, get studyTables() { return studyTables; } });
// whether the open image shows an Analysis File of the store read-only (req/shell/annotate/choice), which takes the place of the
// Items view
// the tables a study offers beside the analysis (req/shell/extractions/save): [{key, label, suffix, head(), rows()}], read as one is saved
/** @type {readonly StudyTable[]} */
let studyTables = [];

// ---------- problems: a report of what went wrong (problem_report.js) ----------
// the page's state as a report quotes it: never the image's name
/** @returns {import("../shell/problem_report.js").StateLines} */
function pageNow() {
  const im = page.get("image"), from = (/** @type {ImageSource | null} */ s) => systems.ofSource(s)?.label ?? "this computer";
  return [
    ["Site version", VERSION],
    ["Study", manifest ? `${manifest.title} (${manifest.id}), stage ${manifest.stage ?? "none"}` : "none open"],
    ["Python", st.ready ? "ready" : st.worker ? "loading" : "not started"],
    ["Steps", steps.map((p) => p.name + (p.done ? " (done)" : "")).join(" → ") || "none"],
    ["Image", im ? `from ${from(im.source)}, ${im.W} × ${im.H} px, ${im.channels?.length ?? "?"} channel(s), ${im.Z} slice(s)` : page.get("opening") ? "opening" : "none open"],
    ["View", page.get("image") ? (page.get("flat") || !view?.can3d ? "2D" : "3D") : "no image"],
  ];
}
logView({ $, log, page: "Study page", store: systems.names("short") });
problemReport({ $, calls, log, repo: REPO, page: "Study page", state: pageNow });

// ---------- notices: a short message, at the top of the view ----------
/**
 * @param {string} text
 * @param {{ signOut?: boolean }} [opts]
 */
function notice(text, { signOut = false } = {}) {
  $("#notice-text").textContent = text; $("#notice").hidden = false;
  $("#notice-sign-out").hidden = !signOut;
  $("#notice-ok").focus();
}
$("#notice-ok").onclick = () => { $("#notice").hidden = true; };
$("#notice-sign-out").onclick = () => { $("#notice").hidden = true; $("#sign-out").click(); };

// ---------- the left bar's boxes ----------
// Load, Analysis and Summary (req/shell/left-bar/folding): a box waits, folded to its title and inert, until the stage before it
// is done, opens as that ends, and between those stays as the user left it; Load folds once an image is in.
const boxes = () => /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".box.foldable"));
const waits = (/** @type {HTMLElement} */ b) => (b.id === "analysis-box" ? !page.get("image") : b.id === "summary-box" ? !page.get("image") || !hasModel() : false);
function drawBoxes() {
  for (const b of boxes()) {
    const w = waits(b), was = b.classList.contains("waits");
    put(b, { classes: { ...(w ? { folded: true } : was ? { folded: false } : {}), waits: w } });
    put(/** @type {HTMLElement} */ (b.querySelector(":scope > .sec-head h2")), { tabIndex: w ? -1 : 0, attrs: { "aria-disabled": String(w), "aria-expanded": String(!b.classList.contains("folded")) } });
  }
  drawEdges();
}
// Each box's left edge says its state (req/shell/left-bar/edges): Image green for an image of the study's store, red for one
// from this computer; Analysis red in edit mode on a model another person saved last (req/shell/analysis/others-model), else
// green for a final model (req/shell/ground-truth/final), the one on view or being edited, orange for one that is not; Summary
// red where the area it counts is not the study's, else as Analysis's, with no mark of its own; none where there is nothing to say
addTips([
  { n: 23, title: "Coloured edges", text: "A box's coloured left edge says how its work stands; point at it to read why.", demo: "edges" },
]);
const COUNTED = "The summary counts the study's area.";
function drawEdges() {
  if (!manifest) return;
  const im = page.get("image"), model = !!im && hasModel(), final = gtSession.final(viewing?.doc) ? "green" : "orange";
  /** @type {{ [box: string]: string | null }} */
  const edge = { "image-box": !im ? null : remote.owns(st.source) ? "green" : "red",
    "analysis-box": !model ? null : annotating && othersModel() ? "red" : final,
    "summary-box": !model || $("#summary-box").hidden || !watched?.get().result ? null : !$("#mask-warning").hidden ? "red" : final };
  // why each edge has its colour, and what changes it: a warning's on a round mark at the box's corner, in the tip box
  // while it is hovered; green's on the box's title (a tooltip)
  /** @type {{ [box: string]: { [colour: string]: string } }} */
  const why = {
    "image-box": { green: `An image of the study's ${remote.label}.`, red: `Opened from this computer, not from the study's ${remote.label}: work on it cannot be uploaded to the study. Open the image from ${remote.label} to save to the study.` },
    "analysis-box": { green: "The model is final: every task the study asks for is done.", orange: !viewing && nothingYet() && runs() ? "Nothing is analyzed yet: press Run algorithm to start."
      : !stageAllows("annotate") ? `The algorithm's own result: nobody has checked it. The study is ${manifest.stage === "Public" ? "published" : "submitted"}, so it can't be edited.`
      : annotating ? "The model is not final yet: finish the Analysis Tasks to make it final."
      : "The model is not final yet: finish its tasks (Enter Edit Mode, then the Analysis Tasks) to make it final.",
      red: "Another person saved this model last: you are editing over their work. Upload yours to make it your own, or leave edit mode." },
    "summary-box": { green: COUNTED, orange: COUNTED, red: `The summary counts an area you drew, not the study's area: ${$("#mask-clear").textContent || "Clear mask"} counts it again.` } };
  for (const b of boxes()) {
    const e = edge[b.id], h = /** @type {HTMLElement} */ (b.querySelector(":scope > .sec-head h2"));
    put(b, { attrs: { "data-edge": e } });
    const text = e && why[b.id]?.[e], warns = !!text && e !== "green" && text !== COUNTED;
    let dot = /** @type {HTMLElement | null} */ (h.querySelector(":scope > .edge-why"));
    if (warns && !dot) {
      dot = Object.assign(document.createElement("span"), { className: "edge-why", tabIndex: 0 });
      dot.setAttribute("role", "img"); dot.setAttribute("aria-label", "Warning");
      h.prepend(dot);
    }
    if (warns) put(/** @type {HTMLElement} */ (dot), { attrs: { "data-help": text } }); else dot?.remove();
    put(h, { attrs: { "data-help": text && !warns ? text : null } });
  }
}
function unfoldFirst() { boxes().forEach((b) => b.classList.toggle("folded", waits(b))); drawBoxes(); }
/** @param {HTMLElement} box @param {boolean} folded */
function fold(box, folded) {
  box.classList.toggle("folded", folded);
  /** @type {HTMLElement} */ (box.querySelector(":scope > .sec-head h2")).setAttribute("aria-expanded", String(!folded));
}
// an image just in: the Load box folds, but for a preview, Load Original being what comes next, and a study with no step after it
function foldLoad() {
  if (st.source?.kind !== "preview" && steps.length > 1) fold($("#image-box"), true);
}
// a Markdown outline drawn as HTML: paragraphs split by blank lines, "- " or "1. " items nested by their indent; a file
// may give it as its lines, so that a word changed in it changes one short line
/** @param {string | string[]} text */
function outline(text) {
  const out = document.createDocumentFragment();
  for (const para of [text].flat().join("\n").split(/\n\s*\n/)) {
    /** @type {{ indent: number, el: HTMLElement }[]} */
    const lists = []; // the open lists, outermost first: {indent, el}
    for (const line of para.split("\n").filter((l) => l.trim())) {

      const m = line.match(/^(\s*)(-|\d+\.)\s+(.*)$/);
      if (!m) { const p = document.createElement("p"); p.textContent = line.trim(); out.append(p); lists.length = 0; continue; }
      const indent = m[1].length, tag = m[2] === "-" ? "UL" : "OL";
      while (lists.length && /** @type {{ indent: number, el: HTMLElement }} */ (lists.at(-1)).indent > indent) lists.pop();
      if (lists.length && /** @type {{ indent: number, el: HTMLElement }} */ (lists.at(-1)).indent === indent && /** @type {{ indent: number, el: HTMLElement }} */ (lists.at(-1)).el.tagName !== tag) lists.pop();
      if (!lists.length || /** @type {{ indent: number, el: HTMLElement }} */ (lists.at(-1)).indent < indent) {
        const el = document.createElement(tag);
        (lists.length ? /** @type {Element} */ (/** @type {{ indent: number, el: HTMLElement }} */ (lists.at(-1)).el.lastElementChild) : out).append(el);
        lists.push({ indent, el });
      }
      const li = document.createElement("li"); li.textContent = m[3]; /** @type {{ indent: number, el: HTMLElement }} */ (lists.at(-1)).el.append(li);
    }
  }
  return out;
}
// A drawer opening or folding slides, and those below it slide to their new places: the stylesheet's motion, each
// drawer a shape of its own, clipped to the left bar, so a browser that cannot clip one changes them at once
/** @param {() => void} change */
function slide(change) {
  if (still() || !document.startViewTransition || !CSS.supports("view-transition-group", "contain")) return change();
  const root = document.documentElement, all = [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("#left > .box"))];
  all.forEach((b, k) => { b.style.viewTransitionName = "drawer-" + k; });
  root.dataset.drawers = "";
  const t = document.startViewTransition(change);
  t.ready.catch(() => {}); // cut short, the drawers have still moved: only the motion is lost
  t.finished.finally(() => { all.forEach((b) => { b.style.viewTransitionName = ""; }); delete root.dataset.drawers; });
}
function foldable() {
  /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".box.foldable > .sec-head h2")).forEach((h) => {
    h.tabIndex = 0; h.setAttribute("role", "button");
    const box = /** @type {HTMLElement} */ (h.closest(".box")), flip = () => { if (!box.classList.contains("waits")) slide(() => fold(box, !box.classList.contains("folded"))); };
    // folded, the whole drawer opens it; open, its header row folds it, but for the controls in that row
    const head = /** @type {HTMLElement} */ (h.closest(".sec-head")), control = (/** @type {Element} */ t) => head.contains(t.closest("button, a, input, select, summary, .pop"));
    // the edge's mark only says why, and folds nothing
    const why = (/** @type {Element} */ t) => !!t.closest(".edge-why");
    box.onclick = (e) => { if (!why(/** @type {Element} */ (e.target)) && (box.classList.contains("folded") || (head.contains(/** @type {Element} */ (e.target)) && !control(/** @type {Element} */ (e.target))))) flip(); };
    h.onkeydown = (e) => { if (!why(/** @type {Element} */ (e.target)) && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); flip(); } };
  });
  unfoldFirst();
}
// who a study is shared with, and the words for the project, among the empty viewer's tips (req/shell/image/idle)
addTips([
  { n: 29, for: "owners", title: "Who is in a study", text: `Who sees a study, updates its images' common models or manages it is decided by sharing its {store} folder, shown in Study Setup under People & sharing; there is no other list.`, link: { words: "Study Setup", opens: "#open-setup" }, demo: "sharing" },
  { n: 30, text: "You can help other labs find RaunTruth by starring it on GitHub.", link: { words: "starring it on GitHub", href: `https://github.com/${REPO}` }, demo: "star" },
  { n: 37, title: "Where a study is kept", text: "Study data can be on {stores} (Microsoft OneDrive and Box: soon). If you need a different hosting service, talk to us.", link: { words: "talk to us", href: "mailto:ariel@rauntruth.com" }, demo: "stores" },
  { n: 31, text: "Found RaunTruth useful? Tell your colleagues and your supervisor about it.", copy: "https://rauntruth.com/" },
]);
// a menu a study puts in the toolbar is greyed out whole while no image is open (req/shell/image/idle),
// and one a study moves out of it is its own again
function toolbarMenus() {
  for (const m of /** @type {NodeListOf<HTMLDetailsElement>} */ (document.querySelectorAll("#view .toolbar details.menu, details.menu[aria-disabled]"))) {
    const off = !page.get("image") && !!m.closest("#view .toolbar");
    m.inert = off; if (off) { m.setAttribute("aria-disabled", "true"); m.open = false; } else m.removeAttribute("aria-disabled");
  }
}
page.watch("image", toolbarMenus);
// the image back in view
function showImage() { /** @type {StudyViewer} */ (view).minimapView(); }

// ---------- the left bar and theme ----------
// what is brought into view in the bar, by a scroll to it or a Tab onto it, stops above Update Common Model's row resting
// at its foot
{
  const foot = $('#gt-tasks > li[data-task="submit"]');
  if (foot) new ResizeObserver(() => $("#left").style.setProperty("--foot", `${foot.offsetHeight}px`)).observe(foot);
}
addTips([
  { n: 22, title: "Room for the left bar", text: "Drag the left bar's edge to widen it; double-click the edge to put it back.", demo: "leftbar" },
]);
// the left bar takes the width it is dragged to, never narrower than its narrowest; a double click puts it back.
// It stays open (req/shell/left-bar/static).
{
  const lay = $("#layout"), saved = /** @type {{ left?: number }} */ (readJSON(BARS)), g = $("#gutter-left"), bar = $("#left");
  const MIN = 200;
  const set = (/** @type {number | null | undefined} */ w) => {

    if (w == null) { lay.style.removeProperty("--lw"); return; }
    lay.style.setProperty("--lw", Math.round(Math.max(MIN, Math.min(w, innerWidth * 0.4))) + "px");
  };
  set(saved.left);
  g.addEventListener("pointerdown", (e) => {
    const was = saved.left, over = () => document.body.classList.remove("resizing");
    document.body.classList.add("resizing");
    drag(g, e, {
      move: (ev) => { saved.left = Math.max(MIN, ev.clientX - bar.getBoundingClientRect().left); set(saved.left); view?.minimapView(); },
      drop: () => { over(); writeJSON(BARS, saved); },
      cancel: () => { over(); if (was == null) delete saved.left; else saved.left = was; set(saved.left); view?.minimapView(); },
    });
  });
  g.addEventListener("dblclick", () => { delete saved.left; set(null); writeJSON(BARS, saved); view?.minimapView(); });
}

header({ $, signIn });

// ---------- the version (site_version.js) ----------
// asked before the version seen is noted: a device that has seen none is on its first visit
const newcomer = readJSON(SEEN_VERSION, null) === null;
const VERSION = siteVersion({ $, calls, readJSON, writeJSON, noteJSON, tips: tipPopup({ $, study: () => manifest?.id ?? "", store: () => remote.label, stores: () => systems.names("label") }) });

const inView = pauseOffscreen();

// ---------- the study ----------
// The page's own folder: a study's address is its id there, the default study's the folder itself. An
// address from before paths, ?study=<id>, names the same study.
const HOME = new URL("../", import.meta.url).pathname;
/** @param {Location} loc */
function studyOf(loc) {
  const rest = decodeURIComponent(loc.pathname.startsWith(HOME) ? loc.pathname.slice(HOME.length) : "").replace(/\.html$/, "");
  return (rest && rest !== "index" ? rest : new URLSearchParams(loc.search).get("study")) || DEFAULT_STUDY;
}
const studyAddress = (/** @type {string} */ id) => (id === DEFAULT_STUDY ? HOME : HOME + encodeURIComponent(id));
// where a study is switched to
const addressOf = studyAddress;

const selector = studyMenu({ $, calls, signIn, systems, HOME, addressOf, goTo, current: () => manifest, storeUnasked: () => false, stageTag, stageHover: stages.hover,
  showStage, stagePop: stages.pop, offlineCopy: () => offlineCopy, markOffline, markOf });
const requests = studyRequest({ $, systems, signIn });

// One study at a time: the one the address names. Switching pushes the new address and swaps the study in
// place; Back and Forward swap too. Swaps run one after another, each to wherever the address is by then.
/** @type {Promise<unknown>} */
let swapping = Promise.resolve();
/** @param {string} id */
function goTo(id) {
  /** @type {HTMLDetailsElement} */ ($("#study-menu")).open = false;
  if (studyOf(location) === id || !gtSession.leaving()) return;
  history.pushState(null, "", addressOf(id));
  swap();
}
addEventListener("popstate", () => {
  swap();
  // after the study the address names is in; not one of the swaps, as what it loads asks for swaps of its own
  work.during(swapping.then(openAddress), "the address's image").catch((e) => status("Error: " + (/** @type {Error} */ (e).message || e), true));
});
// the network back: a study whose Python could not load loads again, on a Python of its own, since a worker
// keeps a module it failed to download failed; and the storage it then kept shows
addEventListener(CONNECTION, (e) => {
  // the page's offline class follows this event, so what is asked of the store waits for it
  // the network gone: a file of Python's that failed before the page was told so failed for that, and the study says it
  if (!e.detail.online) { if (st.unkept && !st.worker) notHere(); return; }
  offlineCopy.keepSite().then(diskBar, () => {});
  if (!st.worker) keepPython();
  if (!st.failed || st.ready || !st.worker || !manifest) return;
  status("Loading Python in the background…");
  pythonWorker();
});
function swap() {
  swapping = swapping.then(async () => {
    const id = studyOf(location), was = manifest?.id;
    if (id === was) return;
    // a study whose file cannot be read does not come in, and the one on show stays, at its own address
    /** @type {Response | undefined} */
    let read;
    if (was) {
      try { if (!/^[\w-]+$/.test(id) || !(read = await calls.during("site", "the study", () => fetch(`../studies/${id}/study.json`))).ok) throw new Error(`no study "${id}"`); } catch (e) {
        history.replaceState(null, "", addressOf(was) + location.hash);
        return status("Error: " + (/** @type {Error} */ (e).message || e), true);
      }
      // a page serves the studies of one storage system: one of another comes in on a page of its own (req/shell/drive/systems)
      if (!remote.opens(await work.during(read.clone().json().catch(() => null), "the study's own description read"))) return location.reload();
    }
    annotating = false; route = null; resume = null; editBase = null;
    dropImage();
    leaveStudy();
    // a study's Python is its own: the one coming in may find nothing of the one leaving
    endPython();
    try {
      await mountStudy(id, read);
    } catch (e) { return status("Error: " + (/** @type {Error} */ (e).message || e), true); }
    status(READY);
    // its Python starts at its first Run; its files are kept meanwhile
    return keepPython();
  });
}

// the study's panels, put into the shell's slots, its templates, by name, and its stylesheet: what leaves with it
let lifetime = new AbortController(), /** @type {ChildNode[]} */ mounted = [], /** @type {Map<string, HTMLTemplateElement>} */ templates = new Map(),
  /** @type {HTMLLinkElement[] | null} */ css = null;
// its panels go into the shell's slots, its stylesheet beside the shell's, then its module mounts
// counted as the page's work until the study is in, its steps drawn
let studyIn = Promise.resolve();
// read: its study.json's answer, where the caller has it already; address: whether the address's image is opened once it is in
/**
 * @param {string} id
 * @param {Response} [read]
 * @param {boolean} [address]
 */
const mountStudy = (id, read, address = false) => (studyIn = work.during(mountNow(id, read, address), `study ${id} coming in`));
/**
 * @param {string} id
 * @param {Response} [read]
 * @param {boolean} [address]
 * @returns {Promise<void>}
 */
async function mountNow(id, read, address = false) {
  if (!/^[\w-]+$/.test(id)) throw new Error(`no study "${id}"`);
  base = `../studies/${id}/`;
  const r = read ?? await calls.during("site", "the study", () => fetch(base + "study.json"));
  if (!r.ok) throw new Error(`no study "${id}"`);
  manifest = /** @type {StudyManifest} */ (complete(/** @type {StudyJson} */ (await r.json()), id));
  // what the study's file sets in the shell's own controls, drawn before the store is asked anything (req/shell/load/from)
  /** @type {HTMLInputElement} */ ($("#file")).accept = manifest.files.accept; placeLoad();
  // a study with a root reads its store as it comes in; one with none reads nothing until an image is asked for
  if (!read && remote.study(manifest).root) storeUser.neededAtStart();
  // the root read while the visitor's leave to open the study is asked, by the reads below that would read it then
  // (req/shell/study/early-reads): they take what it read, and draw nothing of it before the leave is given
  // the reads below meet whatever it met themselves
  if (readsRoot()) work.during(readFolders(place.reader, /** @type {string} */ (place.root())).settle("study.earlyRoot", { ok: () => {}, missing: () => {}, denied: () => {}, unknown: () => {} }), "the study's root read");
  // beside it, the study's files and the address's model by the ids this device keeps for the account, which the reads below
  // take only where the root's listing, the settings file or the model's lookup names the same (req/shell/study/remembered-reads)
  if (readsRoot() && user.signedIn()) {
    const at = address ? imageAddress.parse(location.hash) : null;
    work.during(readKept({ signIn: user, study: id, root: /** @type {string} */ (place.root()), model: at?.model ? at.sha : null, read: (f) => /** @type {(id: string) => Promise<void>} */ (place.reader.guess)(f) }), "the study's kept files read");
  }
  const no = await selector.refusal(manifest);
  if (no) {
    const atSignIn = user.signedIn();
    manifest = null;
    history.replaceState(null, "", addressOf(DEFAULT_STUDY));
    await mountNow(DEFAULT_STUDY);
    return notice(no, { signOut: atSignIn });
  }
  const own = studyFiles(manifest, base);
  const staged = readStage();
  if (address) work.during(staged.then(addressEarly, () => {}), "the address's image begun");
  [storeRoles, manifest.stage] = await Promise.all([readRoles(), staged]); imageData?.draw();
  selector.draw();
  document.title = manifest.title; $("#title").textContent = manifest.title; selector.showIcon($("#title-icon"), id, manifest.icon); selector.markCurrent();
  // the study's article (req/shell/study/article)
  showArticle($, manifest);
  log.study(manifest.id, manifest.logCodes); log.add("study.open", manifest.id);
  /** @type {HTMLLinkElement} */ ($("#favicon")).href = manifest.icon ? base + manifest.icon : new URL("../icon.svg", import.meta.url).href;
  // the study's page module and its parts (req/shell/study/parts), each module naming the panels and stylesheet it adds,
  // files beside it: the page module's first, then each part's, in the parts' order
  // a study's page module declares its view state (req/shell/study/watched); one that declares none is refused, as a part
  // with no slot is, and the study opens with no page code of its own
  /** @type {StudyPageModule<{}, object, GtAction, ModelDoc>} */
  let pageModule = await own.page;
  const unsaid = !("viewState" in pageModule);
  if (unsaid) {
    console.warn(`the study's page module declares no viewState: ${manifest.page}`);
    pageModule = { viewState: {} };
  }
  const parts = pageModule.parts || {};
  for (const part of Object.keys(parts)) if (!PARTS[/** @type {PartName} */ (part)]) console.warn(`the study names a part the shell has no slot for: ${part}`);
  css = webOf(pageModule).filter((w) => w.style).map((w) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + w.dir + w.style; document.head.append(l); return l;
  });
  const panelsOf = await Promise.all((await own.panels).map(async (r) => parseDocument(trusted(await r.text()))));
  for (const panels of panelsOf) {
    for (const t of /** @type {NodeListOf<HTMLTemplateElement>} */ (panels.querySelectorAll("template[data-slot]"))) {
      const nodes = [...document.importNode(t.content, true).childNodes];
      for (const n of nodes) if (n.nodeType === 1) /** @type {HTMLElement} */ (n).dataset.studyPanel = "";
      // a docked panel goes to the corner it names (req/shell/image/screen-layers)
      if (t.dataset.slot === "docked") for (const n of nodes) { if (n.nodeType === 1) screen.dock(/** @type {HTMLElement} */ (n), /** @type {string} */ (/** @type {HTMLElement} */ (n).dataset.dock)); }
      else $(`slot-here[data-slot-for="${t.dataset.slot}"]`).before(...nodes);
      mounted.push(...nodes);
    }
    for (const t of /** @type {NodeListOf<HTMLTemplateElement>} */ (panels.querySelectorAll("template[data-template]"))) {
      if (templates.has(/** @type {string} */ (t.dataset.template))) console.warn(`the study names two templates "${t.dataset.template}"; the first is kept`);
      else templates.set(/** @type {string} */ (t.dataset.template), t);

    }
  }
  if (panelsOf.length) menusIn(document);
  // the toolbar's Model menu, what the study declares (req/shell/image/toolbar)
  menus.draw({ study: id, model: manifest.modelMenu, annotating: makesTruth(), picture: own.picture ?? undefined });
  menus.framing(framing());
  drawViews();
  studyBoxes();
  unfoldFirst(); // before the first paint with them, so they do not fold in view
  // one viewer for every study, the 2D viewer with the 3D view over it for a stack (req/shell/study/viewer-choice)
  view ||= viewer3d(shell, viewer2d(shell, { zoomed: (zoom) => watched?.setByShell({ zoom }) }));
  view.active?.(true);
  // a stack opens in 3D where one of the study's layers draws there, or the study has none
  const layers = /** @type {PartName[]} */ (["model-view-layer", "model-edit-layer"]).map((p) => parts[p]).filter(Boolean);
  draws3d = !layers.length || layers.some((l) => /** @type {NonNullable<typeof l>} */ (l).on3d);

  // a study whose settings name no channels has those each image's file names (req/shell/study/settings)
  view.channels(manifest.channels ?? []);
  algorithms.mount(manifest, base, lifetime.signal, own.algorithms);
  keys.mount(manifest.actions, lifetime.signal);
  idle.study(manifest);
  studyCursor.mount(manifest.cursors, lifetime.signal);
  const keeps = manifest.keeps ?? {};
  forgetOld(manifest.id, keeps.old ?? []);
  const asked = sandboxed = own.sandbox ? sandboxState() : null;
  const panels = framed = studyPanels({ $, has: /** @type {("tasks" | "summary" | "browser")[]} */ (asked && !unsaid ? Object.keys(manifest.panels ?? {}) : []), keys, cursor: studyCursor, tasks, area, view: () => view, page, picture: () => st.plain, summary: summaryCsv.api, tables: shell.tables.set, saveTable, views, browser: ownBrowser,
    submitTruth: ({ fromStore, ...checks }) => submitTruth(fromStore ? { ...checks, items: [...checks.items, { level: "warn", ok: !!st.source && remote.owns(st.source), text: `Only images from ${remote.label} can be uploaded` }] } : checks),
    kept: { read: () => /** @type {object} */ (keeps.settings ? readJSON(keeps.settings.key) : {}), write: (v) => { if (keeps.settings) writeJSON(keeps.settings.key, v); } },
    algorithm: algorithms.api, looks: looksStyle, tell: (role, kind, p) => asked?.at?.tell(role, kind, p), ask: async (role, kind, p) => asked?.at?.ask(role, kind, p), signal: lifetime.signal });
  gtSession.mount(asked ? (manifest.groundTruth?.actions ? asked.truth : null) : own.actions ? await own.actions : null);
  // the study is drawn from the watched state, told of each change to the log before any other listener hears it
  watched = watchedState({ model: gtSession.api.model, blank: nothingYet, read: () => (viewing ? /** @type {null} */ (gtSession.modelOf(viewing.doc)) : null), page: page.values, declared: pageModule.viewState, signal: lifetime.signal });
  watched.setByShell({ zoom: st.zoom, tagging: tasks.tagging(), areas: tasks.areas.count() });
  gtSession.api.on((m, why, action) => /** @type {NonNullable<typeof watched>} */ (watched).logged(why, action), lifetime.signal);
  if (asked) algorithms.api.on(watched.touch);
  // the Summary box follows whether the image carries a model
  gtSession.api.on(() => { showBoxes(); tasks.stepped(); }, lifetime.signal); showBoxes();
  tasks.mount(manifest.groundTruth?.areas);
  // the colour of Edit History's ring, where the study's image or marks carry the shell's
  if (manifest.groundTruth?.ring) $("#view").style.setProperty("--gt-ring", manifest.groundTruth.ring);
  // the study's colours and widths over the image, each the owner's where they set it (req/setup/settings/looks)
  looksStyle.textContent = looksSheet(looksOf(manifest.looks, manifest.looksSet));
  if (looksStyle.textContent) document.head.append(looksStyle);
  study = (await pageModule.mount?.(narrowed("page"))) || {};
  await mountParts(parts);
  if (own.sandbox && asked) {
    const m = manifest, files = await own.sandbox;
    // which file the image is, which a study in the sandbox is not told: said in what it makes of one, a run's output or its
    // document with nothing marked, where that says what the image is; and where it is kept, for one that leaves room for it
    const kept = () => ({ location: st.source && remote.owns(st.source) ? remote.locate(/** @type {StoreSource} */ (st.source)) : { source: "local" } });
    /** @template T @param {T} made @returns {T} */
    const named = (made) => {
      const { image, model } = /** @type {{ image?: unknown, model?: unknown }} */ (made ?? {});
      if (model && typeof model === "object") return { ...made, model: named(model) };
      return image && typeof image === "object" ? { ...made, image: { ...image, name: st.fileName, sha256: st.sha, ...("location" in image ? kept() : {}) } } : made;
    };
    // the study's part in a run of its algorithm is its logic's
    let landed = Promise.resolve();
    Object.assign(study, { starting: asked.starting, memory: asked.memory, settled: () => landed, blank: async () => named(await asked.blank()),
      result: (/** @type {string} */ action, /** @type {unknown} */ meta, /** @type {Uint8Array | null} */ bytes) => {
        const key = algorithms.api.key;
        landed = work.during(asked.result(action, meta, bytes).then((run) => run && gtSession.api.ran({ algorithm: { key, params: run.params }, output: named(run.output) })), "the study's answer").then(() => {});
      } });
    // what the study's own page code does not answer of the image, its logic does
    const { three, levels } = /** @type {NonNullable<typeof view>} */ (view), tell = (/** @type {string} */ kind, /** @type {object} */ p) => realm?.tell("runtime", kind, p);
    const drawn = asked.view = sandboxedView({ view: () => view, page, zoom: () => st.zoom, looks: looksOf(m.looks, m.looksSet), watched, ask: asked.asked, tell, signal: lifetime.signal,
      stage: three.stage, over3d: () => stack.seer, annotating: () => makesTruth() && tasks.tagging(), offered: asked.offered, changed: keys.refreshSoon,
      act: (action) => asked.takes["gt.act"]({ action }, "runtime").then((r) => r.took, (e) => { asked.at?.failed(e, "gesture.end"); return false; }) });
    study = Object.assign({ ...drawn.hooks }, study);
    const stack = stack3d = sandboxedStack({ view: three, page, levels, signal: lifetime.signal, tell, zoomed: asked.zoomed3d, hovered: (hover) => watched?.setByShell({ hover }), failed: (e) => status("Error: " + e.message, true) });
    watched.watch("stack/selected", (s) => s.ui.selected, stack.selected);
    let stopped = false;
    realm = asked.at = studyRealm({ files, manifest: m, places: { runtime: document.body, ...panels.places }, takes: { ...asked.takes, ...drawn.takes, ...stack.takes, ...panels.takes }, begins: panels.begins, mounted: asked.mounted,
      said: (what, wrong) => { if ("failed" in wrong) log.add("study.fault", wrong.failed); else log.add("study.ignored", wrong.ignored); log.aside(`${m.id}: ${what}`); },
      changed: (state) => {
        asked.turned(state); drawn.turned(state); stack.turned(state);
        if (state !== "ready") panels.gone(state === "stopped");
        else {
          panels.ready();
          // the Open Image dialog, open as a study that stopped comes in again, is told anew
          if (stopped) reopenRemote();
        }
        if (state === "stopped") { stopped = true; status(STOPPED, true, { fix: "restart" }); }
      } });
    if (keeps.settings) { const { key, label } = keeps.settings; study.stored = (k) => (k === key ? { group: "settings", what: label } : null); }
    if (m.panels?.browser) Object.assign(study, panels.browserHooks);
    if (m.panels?.tasks) study = { ...panels.taskHooks, ...study };
  }
  watched.flush();
  toolbarMenus();
  view.use(selecting(study));
  showStage();
  truth.draw();
  makeSteps();
  foldable();
  showRecent();
  showAccess();
}
// The study's UI parts (req/shell/study/parts): each a module in its own folder of the study's web/, named by its part,
// which the study's page module lists; the shell mounts each into that part's slot, in this order, after the page module,
// handing each what the page module shares (its hooks' shared). A slot's hooks are taken from its part alone, never from
// the page module, frozen, and the shell narrowed (narrowed()).
/** @type {Record<PartName, (keyof AllHooks)[]>} */
const PARTS = {
  "model-view-layer": ["pickAt", "pick", "open", "zoomed", "showTruth", "dropTruth"],
  "model-edit-layer": ["capturesPointer"],
  "ground-truth-tasks": ["blank", "step"],
  "context-menu": ["menuAt"],
  "summary-box": [],
};
// the folders of the study's web/ that name panels and a stylesheet: the page module's, then each of its parts' in the
// parts' order
/**
 * @param {StudyPageModule<{}, object, GtAction, ModelDoc>} pageModule
 * @returns {{ dir: string, style?: string, panels?: string }[]}
 */
function webOf(pageModule) {
  const parts = pageModule.parts || {};
  return [{ dir: "web/", ...pageModule }, .../** @type {PartName[]} */ (Object.keys(PARTS)).filter((p) => parts[p]).map((p) => ({ dir: `web/${p}/`, ...parts[p] }))];
}
// the study's own files, each asked for at once, once the study may be opened and before the reads of its storage answer
// (req/shell/study/files-early): its page module and the panels it and its parts name (none where it declares no viewState),
// its ground truth's actions and its algorithms' files; the study is put together from them in its own order
/**
 * @param {StudyManifest} m
 * @param {string} at  the study's folder
 */
function studyFiles(m, at) {
  const url = (/** @type {string} */ rel) => new URL(at + rel, location.href).href;
  const whole = !m.page || SANDBOXED.has(m.id), logic = m.logic ?? (whole ? m.page : null), sandbox = logic ? sandboxFiles(url(logic), Object.fromEntries(Object.entries(m.panels ?? {}).map(([role, at]) => [role, { module: url(at.module), markup: url(at.markup), ...(at.style ? { style: url(at.style) } : {}) }]))) : null;
  /** @type {Promise<StudyPageModule<{}, object, GtAction, ModelDoc>>} */
  const page = whole ? /** @type {Promise<unknown>} */ (sandbox).then(() => ({ viewState: {} })) : import(url(m.page));
  const panels = page.then((p) => Promise.all(("viewState" in p ? webOf(p) : []).filter((w) => w.panels)
    .map((w) => calls.during("site", "the study's panels", () => fetch(at + w.dir + w.panels)))));
  const actions = !sandbox && m.groundTruth?.actions ? import(url(m.groundTruth.actions)) : null;
  /** @type {Record<string, Promise<Response>>} */
  const algorithms = Object.fromEntries((m.algorithms ? [m.algorithms.list, m.algorithms.metrics] : []).filter(Boolean).map((rel) => [rel, fetch(at + rel)]));
  // the picture of its model the Model menu shows (req/shell/image/model-preview)
  const picture = m.modelMenu?.length
    ? calls.during("site", "the study's picture of its model", () => fetch(at + layout.looks.replace("{part}", "view"))).then((r) => (r.ok ? r.text() : null))
    : null;
  for (const p of [page, sandbox, panels, actions, picture, ...Object.values(algorithms)]) if (p) work.during(p.catch(() => {}), "the study's files");
  return { page, sandbox, panels, actions, algorithms, picture };
}
/** @param {StudyParts<PartShell<{}, object, GtAction, ModelDoc>, {}, unknown, ModelDoc>} named */
async function mountParts(named) {
  for (const hooks of Object.values(PARTS)) for (const h of hooks) delete study[h];
  const shared = deepFrozen(study.shared || {});
  for (const [part, hooks] of /** @type {[PartName, (keyof AllHooks)[]][]} */ (Object.entries(PARTS))) {
    if (!named[part]) continue;
    const own = /** @type {AllHooks} */ ((await named[part].mount(narrowed(part), shared)) || {});
    for (const h of hooks) if (h in own) /** @type {{ [hook: string]: unknown }} */ (study)[h] = own[h];
  }
}
// plain objects and arrays frozen through, a function frozen as an object and not entered
/**
 * @template T
 * @param {T} v
 * @returns {Frozen<T>}
 */
function deepFrozen(v) {
  if (typeof v === "function") return /** @type {Frozen<T>} */ (Object.freeze(v));
  if (!v || typeof v !== "object" || Object.isFrozen(v)) return /** @type {Frozen<T>} */ (v);
  if (!Array.isArray(v) && ![Object.prototype, null].includes(Object.getPrototypeOf(v))) return /** @type {Frozen<T>} */ (v);
  Object.freeze(v);
  for (const x of Object.values(v)) deepFrozen(x);
  return /** @type {Frozen<T>} */ (v);
}
// the shell's own fields of st, read alone: a study keeps its state in its view state
const stateRead = new Proxy(st, {
  get: (t, k) => (SHELL_STATE.has(/** @type {keyof ShellFields} */ (k)) ? t[/** @type {keyof ShellFields} */ (k)] : undefined),
  set() { throw new Error("shell.state is read-only: keep study state in viewState"); },
  defineProperty() { throw new Error("shell.state is read-only: keep study state in viewState"); },
  deleteProperty() { throw new Error("shell.state is read-only: keep study state in viewState"); },
});
// the shell as a study's page module ("page") or one of its parts (its slot) receives it: st read alone, the
// watched state's watches named under who registers them; a part's log only acted on and read, never listened to, and
// the page's state only read and watched
/**
 * @overload
 * @param {"page"} who
 * @returns {StudyShell<{}, object, GtAction, ModelDoc>}
 */
/**
 * @overload
 * @param {PartName} who
 * @returns {PartShell<{}, object, GtAction, ModelDoc>}
 */
/** @param {PartName | "page"} who */
function narrowed(who) {
  const w = /** @type {NonNullable<typeof watched>} */ (watched).forStudies, named = (/** @type {string} */ n) => `${who}/${n}`;
  const set = (/** @type {ViewPatch<{}, object>} */ patch) => {
    for (const k of Object.keys(patch)) if (!mayWrite(who, k)) throw new Error(`view state "${k}" is not written by ${who}`);
    w.set(patch);
  };
  const members = /** @type {PropertyDescriptorMap} */ (Object.getOwnPropertyDescriptors(shell));
  members.state = { value: stateRead, enumerable: true };
  members.watched = { value: Object.freeze({ ...w, set,
    watch: /** @type {typeof w.watch} */ ((n, ...a) => w.watch(named(n), ...a)), watchEach: /** @type {typeof w.watchEach} */ ((n, ...a) => w.watchEach(named(n), ...a)) }), enumerable: true };
  if (who !== "page") {
    const { act, model, document, count, blank } = shell.gt;
    members.gt = { value: Object.freeze({ act, model, document, count, blank }), enumerable: true };
    members.page = { value: Object.freeze({ get: page.get, watch: page.watch }), enumerable: true };
  }
  return /** @type {StudyShell<{}, object, GtAction, ModelDoc>} */ (Object.freeze(Object.defineProperties({}, members)));
}

// the study's hooks to the viewer, a pick on the image while the user annotates opening the thing's task at it, and a pick on
// nothing changing nothing; a double-click picks before the study acts on it (req/shell/ground-truth/selection)
/** @param {AllHooks} s */
function selecting(s) {
  return Object.assign(Object.create(s), {
    pickAt: (/** @type {MouseEvent} */ e) => stack3d?.at(e) ?? s.pickAt?.(e),
    pick: (/** @type {unknown} */ it) => { if (!tasks.tagging()) s.pick?.(it); else tasks.picked(it); },
    open: (/** @type {unknown} */ it) => { if (tasks.tagging()) tasks.picked(it); s.open?.(it); },
  });
}
// What the study fills of the left bar's boxes (req/shell/left-bar/shells): in the Analysis box its processing, from Start on, and
// its Analysis Tasks, while the user annotates; the Summary box, which waits until the image carries a model. A box the study
// puts nothing in is not shown.
const STUDY_BOXES = { tasks: "#tasks-box", summary: "#summary-box" };
// whether the image open carries a model: the log's, or one a store's Analysis File shows; a study keeping no GT actions has none
// an analysis begun with nothing counted or marked in it yet
const nothingYet = () => gtSession.api.blank() && !gtSession.api.count();
const hasModel = () => !!viewing || (gtSession.on() && !!gtSession.api.model());
function showBoxes() {
  if (!manifest) return;
  const filled = (/** @type {string} */ sel) => !!$(sel).querySelector("[data-study-panel]");

  // the runner from Start New on, while the image carries no model or one standing on the study's empty model: before a
  // run, and while a run is under way; the tasks only where the runner is not (req/shell/processing/runner)
  const runner = runs() && !!page.get("image") && !viewing && route === "scratch" && !(gtSession.on() && !gtSession.api.runnable());
  $("#processing-box").hidden = !runner;
  drawRun();
  $("#tasks-box").hidden = runner || !filled("#tasks-box") || !makesTruth();
  $("#summary-box").hidden = !filled("#summary-box");
  $("#analysis-box").hidden = !(runs() || filled("#tasks-box") || runsFirst() || stageAllows("annotate"));
  drawDownloads();
  drawBoxes(); drawSteps(); drawMode(); drawViews();
  summaryFollows();
}
function studyBoxes() { showBoxes(); summaryRedrawn(); gtSession.paint(); }
let draws3d = true;
// a study's logic says whether it draws over a stack in 3D, an image it opened with shown as it says
/** @param {boolean} on */
function logicDraws3d(on) {
  if (draws3d === on) return;
  draws3d = on;
  if ((page.get("image")?.Z || 1) > 1) views.set({ flat: !on });
}
// what floats over the image area: the hint line and the docks (req/shell/image/screen-layers)
const screen = screenLayers($, () => keys.refresh());
const { summaryCsv, summaryMasks, summaryFollows, summaryRedrawn } = summaryBox({ $, st, page, waits, saveFile, drag, readJSON, writeJSON, drawEdges, hint: screen.hint,
  get manifest() { return manifest; }, get view() { return view; } });
// the summary's mask told to the study as a revision of it
summaryMasks.api.on(() => watched?.setByShell({ mask: watched.get().ui.mask + 1 }));
// the image's tags and Annotations in the Image box (req/shell/data/annotations)
imageData = imageStudyData({ $, st, page, remote, place, account: user, owner: mayManage, tagger: maySave, areasBy: () => manifest?.areasBy ?? "owner",
  editable: () => stageAllows("setup-data"),
  offline: () => offlineCopy.offline(), keep: keepAreas, mask: summaryMasks, calls, work, status, log });
// the keyboard's actions, the study's and the viewers', and their legend at the image's bottom left (req/shell/image/keys)
const legend = Object.assign(document.createElement("div"), { id: "keys-legend", className: "keys-legend" });
screen.dock(legend, "bottom-left");
function showKeysLook() { lookOfKeys(legend, { look: readJSON(KEYS_LOOK, null), size: readJSON(KEYS_SIZE, null), clear: readJSON(KEYS_CLEAR, null) }); }
showKeysLook();
const keys = actions(legend, (id) => { log.add("key", id); idle.used(id); });
// Esc, over the others while something under way can be given up (req/shell/drag/hint, req/shell/image/screen-layers): what
// is under way hears the key itself, and a click here gives a gesture up
keys.add({ id: "esc-key", label: "Cancel", keys: ["Escape"], kind: "press", legend: true, wired: false, cap: { row: "cancel", at: 0 },
  active: () => !!screen.giveUp() || cancellable() || !!framed?.cancellable() || !!following(), handler: () => (screen.giveUp() ?? following()?.giveUp)?.() });
// the study's gesture that follows the pointer from click to click, which Esc gives up, null for none
function following() { const g = sandboxed?.view?.gestures; return g?.following() ? g : null; }
whenCancellable(keys.refreshSoon);
// the empty viewer's tips (req/shell/image/tips): what each tip may need of the study on show and the device
const idle = idleTips({ $, readJSON, writeJSON, noteJSON, newcomer, store: () => remote.label, stores: () => systems.names("label"), has: {
  model: () => !!manifest?.python,
  areas: () => !!manifest?.groundTruth?.areas,
  annotating: () => !!manifest?.groundTruth?.actions,
  store: () => !!manifest && remote.study(manifest).opens,
  recents: () => !!manifest && remote.study(manifest).opens && recentAll().length > 0,
  keyboard: () => matchMedia("(any-pointer: fine)").matches,
  "signed-out": () => !signIn.signedIn(),
} });
idle.study(null);
// tips only while no image is open, never while one opens
page.watch("opening", (o) => { $("#empty").classList.toggle("opening", !!o); });
// the image's cursor the study declares, on the states it reports to its actions (req/shell/image/cursor)
const studyCursor = imageCursor(/** @type {HTMLElement} */ ($("#scroller")));
keys.states((holds) => studyCursor.paint(holds));
// the service worker's errors, which it hands to the pages it serves
navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "log-error") log.error(e.data.error, { src: "sw" }); });
// the views a viewer offers while the image open carries a model, hidden until it does
const imageOpen = () => !!manifest && !!page.get("image");
// key W, the shell's in every study with a model: Markings, on while what is drawn over the image shows
// (req/shell/image/markings-key); held it flips the markings until let go, and a click on its row keeps them flipped
keys.add({ id: "markings-key", label: "Markings", title: "Hold W to see the image without the markings while held; click to turn them off or on", keys: ["KeyW"], cap: { row: "views", at: 1 },
  kind: "hold", legend: true, active: () => imageOpen() && hasModel(), on: () => !!page.get("modelShown"),
  handler: () => page.set({ modelShown: !page.get("modelShown") }) });
page.watch("modelShown", () => keys.refresh());
// key Q, the shell's in either viewer with a model: the model alone (req/shell/image/views-2d),
// and on any stack, with a model or without, key E, the stack in 3D or in the 2D viewer; each image opens with
// neither. The page's imageView and flat are the view on show, which the viewers
// draw.
const views = viewToggles(({ content, flat }) => page.set({ imageView: content, flat }));
const withModel = () => imageOpen() && hasModel();
const in3d = () => imageOpen() && !!view?.can3d;
keys.add({ id: "alone-key", label: "Model", title: "Hold Q to see the model alone while held; click to keep it", keys: ["KeyQ"], cap: { row: "views", at: 0 },
  kind: "hold", legend: true, active: withModel, on: () => page.get("imageView") === "alone", handler: (phase) => views.act("alone", /** @type {"down" | "up" | "click"} */ (phase)) });
// key E's cap names and shows the view a click turns to, 2D while the stack is in 3D and 3D while it is flat, and so is
// never filled as on (req/shell/image/keys)
keys.add({ id: "swap-key", label: "2D", title: "Hold E to flip 3D | 2D while held: the stack in colour in 3D, or flat in the 2D viewer; click to keep it",
  keys: ["KeyE"], cap: { row: "views", at: 2 }, kind: "hold", legend: true, active: in3d,
  on: () => false, handler: (phase) => views.act("swap", /** @type {"down" | "up" | "click"} */ (phase)) });
function drawViews() {
  const swap = $("#swap-key .key-label");
  if (swap) swap.textContent = page.get("flat") ? "3D" : "2D";
  drawViewIcon("swap-key", { flat: !!page.get("flat") });
}
page.watch(["imageView", "flat"], () => { drawViews(); keys.refresh(); });
page.watch("image", (im) => views.reset({ flat: (im?.Z || 1) > 1 && !draws3d }));
// key T, the shell's in edit mode: the walk's current area framed, or the whole image (req/shell/analysis/area-key). The study
// hands over how to frame its current area, frame(on), each new area opening framed; the mode never changes by it
const area = (() => {
  let /** @type {((on: boolean) => void) | null} */ frame = null, framed = true;
  const told = () => page.set({ framed: framed && !!frame });
  keys.add({ id: "area-key", label: "Tile", title: "Hold T to see the whole image while held; click to keep it", keys: ["KeyT"], cap: { row: "views", at: 4 },
    kind: "hold", legend: true, active: () => page.get("analysis") === "edit" && !!frame, on: () => framed,
    handler: () => { if (!frame) return; framed = !framed; frame(framed); told(); } });
  return {
    current(/** @type {((on: boolean) => void) | null} */ fn) { frame = fn || null; framed = true; keys.refresh(); told(); },
    get framed() { return framed; },
  };
})();
// the view keys' tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 1, title: "The model alone", text: "Hold [Q] to see the model alone; let go and the image is back. A click on its key keeps it.", needs: ["model", "keyboard"], retires: { keys: ["alone-key"] }, demo: "alone" },
  { n: 2, title: "The image bare", text: "Hold [W] to see the image without what is drawn over it; let go and it is back.", needs: ["model", "keyboard"], retires: { keys: ["markings-key"] }, demo: "markings" },
  { n: 3, title: "A stack in 3D", text: "On a stack, hold [E] to switch between the 3D view and the flat one. A click keeps it.", needs: ["keyboard"], retires: { keys: ["swap-key"] }, demo: "stack" },
  { n: 4, for: "taggers", title: "The whole image", text: "While you work a tile, hold [T] to see the whole image; let go to come back to your tile.", needs: ["areas", "keyboard"], retires: { keys: ["area-key"] }, demo: "whole" },
  { n: 7, title: "Keys on show", text: "The keys that act right now are listed at the viewer's bottom left, and each can be clicked too.", needs: ["model"], demo: "keys" },
  { n: 8, title: "Blink the markings", text: "Tap [W] quickly, again and again: the markings blink, and what the model missed stands out.", needs: ["model", "keyboard"], demo: "blink" },
  { n: 9, for: "taggers", title: "Where am I?", text: "Lost inside a tile? Tap [T] for the whole image, and tap it again to come back.", needs: ["areas", "keyboard"], demo: "whole" },
  { n: 35, title: "One channel at a time", text: "Hold [1], [2], [3]... to show or hide that channel; let go and it is back. A click on its key keeps it.", needs: ["keyboard"],
    retires: { keys: ["channel-key-1", "channel-key-2", "channel-key-3", "channel-key-4", "channel-key-5", "channel-key-6", "channel-key-7", "channel-key-8", "channel-key-9"] }, demo: "channel" },
]);
for (const id of ["alone-key", "markings-key", "area-key", "swap-key"]) drawViewIcon(id);
// the tagger's GT actions on the image open, their Undo, Redo, Save Draft and Load draft (req/shell/ground-truth/history)
const gtDrafts = truthDrafts();
const gtSession = truthHistory({ $, drafts: gtDrafts, keys, dragging, status, notice, makesTruth, viewer: () => view, readJSON, writeJSON,
  image: () => (st.img ? { name: st.fileName, sha256: st.sha, width: st.W, height: st.H } : null), studyId: () => /** @type {string} */ (manifest?.id),
  version: () => ({ site: VERSION || null, code: studyCode }), author: () => signIn.email(), read: () => watched?.touch(), drawn: () => { drawAnnotate(); drawEdges(); },
  // where the work on show now comes from, which the Analysis box says
  took: (from) => { if (annotating && (route === "local" || route === "stored")) { route = from; drawAnnotate(); } } });
// each edit of the ground truth, by its kind, never what it holds
/** @type {{ [why: string]: string }} */
const GT_CODES = { undo: "gt.undo", redo: "gt.redo", run: "gt.run", load: "gt.load", clear: "gt.clear", goto: "gt.goto" };
gtSession.api.on((_model, why, action) => {
  if (why === "act") log.add("gt.act", /** @type {{ type?: string }} */ (action)?.type || "edit");
  else if (why in GT_CODES) log.add(GT_CODES[why]);
});
// The study on show leaves: its panels, stylesheet, drawing, listeners and state go, and its Python's late
// answers are dropped.
function leaveStudy() {
  // the study's code goes once the work in hand, which it says as a document, is written
  const going = realm;
  realm = stack3d = framed = null;
  if (going) gtSession.leftOver.finally(() => going.leave());
  for (const asked of pyCalls) asked.left = true;
  // tagging ends while the study's panels are still there for it to put away
  tasks.tagging(false);
  lifetime.abort(); lifetime = new AbortController();
  menus.clear();
  truth.leave(); algorithms.leave(); summaryCsv.clear(); summaryMasks.left(); /** @type {NonNullable<typeof imageData>} */ (imageData).left();
  for (const n of mounted.splice(0)) n.remove();
  templates.clear();
  screen.hint(null);
  for (const sel of Object.values(STUDY_BOXES)) $(sel).hidden = true;
  studyTables = []; drawDownloads();
  for (const l of css || []) l.remove(); css = null;
  looksStyle.remove(); looksStyle.textContent = "";
  $("#view").style.removeProperty("--gt-ring"); if (!$("#view").getAttribute("style")) $("#view").removeAttribute("style");
  // the dialog's own browser goes while the study's hooks are still there to say so
  remoteLeft();
  study = {}; manifest = null; watched = null; view?.use({}); view?.leave();
  for (const k of SHELL_STATE) if (!PYTHON_STATE.includes(k)) /** @type {Record<keyof ShellFields, unknown>} */ (st)[k] = ST_LOADED[k];
  for (const w of Object.values(waiting)) w.splice(0).forEach((x) => x.bad(Object.assign(new Error("the study left"), { cancelled: true })));
  busy(false); $("#notice").hidden = true; $("#tip").hidden = true;
  tasks.leave(); gtSession.leave(); area.current(null); batch?.leave();
  idle.study(null);
  restoreLoaded();
}

// the study's looks as CSS properties, in the page while the study is on show
const looksStyle = Object.assign(document.createElement("style"), { id: "study-looks" });

/** @satisfies {Omit<StudyShell<{}, object, GtAction, ModelDoc>, "watched">} */
const shell = {
  $, state: st,
 page, drag, still, status, failed, busy: studyBusy, statusBar, step, notice, slow, until, call, readJSON, writeJSON, saveFile, submitTruth, icon, remote,
  showImage, outline, svg: svgEl, el, html, attrs, setHTML, nodeOf, timing,
  // the Ring colour, the item being judged's, as the page draws it now (req/setup/settings/tagging)
  ring() {
    return getComputedStyle($("#view")).getPropertyValue("--gt-ring").trim() || getComputedStyle(document.documentElement).getPropertyValue("--mark").trim();
  },
  // a look's colour and width as the page draws it now, in the theme on show, for what the study draws on a canvas
  look: lookNow,
  // a list's children kept from one redraw to the next, kept(parent, make, {refresh, anchor}): set(items), first()
  kept: keptChildren, redraw, redrawHTML, replaceChanged, replaceChangedHTML, put,
  // a fresh copy of the content of the <template data-template="name"> a part's panels file holds, kept while the study is on show
  template(name) {
    const t = templates.get(name);
    if (!t) throw new Error(`the study has no template "${name}"`);
    return document.importNode(t.content, true);
  },
  // what a study's own image browser draws its rows and opens an image through (req/shell/study/parts)
  // the image area's hint line (req/shell/image/screen-layers): hint(text, giveUp), Esc's key in the keys legend where
  // giveUp is given; hint(null) clears it
  hint: screen.hint,
  // a popup of the study's placed by the shell (req/shell/popups/placement): popup(el, {anchor, side, align, gap}) or, of one
  // placed already, popup(el), each a handle whose at(anchor) places it there now
  popup,
  // the study's own work that nothing awaits, counted as the page's: work.during(promise, what), work.counting(what, fn)
  work: { during: work.during, counting: work.counting },
  // fn once ms after the last of a run of calls, counted as the page's work while it waits: settle(ms, fn), .cancel()
  settle: settling,
  tasks, algorithm: algorithms.api,
  // the views over the image, the shell's (req/shell/image/views-2d): get() what is kept, {content, flat}; set(v) what a study's
  // step opens with, the keys held still applying over it; the view on show is the page's imageView and flat
  views: { get: () => views.get(), set: (v) => views.set(v) },
  // the walk's current area, which key T frames or leaves for the whole image (req/shell/analysis/area-key): current(frame(on)) for a
  // new current area, framed, or current(null) for none; framed, whether it is framed now
  area: { current: (fn) => area.current(fn), get framed() { return area.framed; } },
  // the study's GT actions (req/shell/ground-truth/history): act(action), ran({algorithm, output}), model(), document(), count(), on(fn(model, why), signal)
  gt: /** @type {GtLog<object, GtAction, ModelDoc>} */ (/** @type {unknown} */ (gtSession.api)), // types: a study in the sandbox is promised what the others are given at once
  // the study's own log (req/shell/report/action-log): log(code, value) for a code its study.json declares, count(code) to count it alone
  log: studyLog,
  // the study's summary for Download Summary (req/shell/summary/download): set({over, rows}), or set(null)
  summary: summaryCsv.api,
  // the study's own tables offered by Download Analysis (req/shell/extractions/save): set([{key, label, suffix, head(), rows()}]), or set(null)
  tables: { set(list) { studyTables = Array.isArray(list) ? list : []; drawDownloads(); } },
  // the summary's mask (req/shell/summary/mask): polygons(), inside(x, y), on(fn, signal)
  mask: summaryMasks.api,
  // the study's declared actions (req/shell/image/keys): handle({id: fn(phase, {event, control})}), report({state: value});
  // add(spec), a viewer's own
  actions: { ...keys.api, add: keys.add, refresh: keys.refresh },
  get viewer() { return /** @type {StudyViewer} */ (view); }, get study() { return /** @type {StudyManifest} */ (manifest); }, get signal() { return lifetime.signal; }, get makesTruth() { return makesTruth(); },
};
const offlineCopy = offline({ $, sizeText, storeOf: (m) => remote.keeping({ kind: systems.ofStudy(m)?.kind }), calls, stored: () => diskBar(),
  kept: work.counting("whether an image is kept looked up", async (/** @type {string} */ id) => !!(await caches.open(IMAGES).then((c) => c.match(imageUrl(id)), () => null))), keep: saveImage,
  // the studies at least one kept image was kept in
  keptIn: async () => {
    const c = await caches.open(IMAGES).catch(() => null), out = new Set();
    for (const q of c ? await c.keys() : []) { const s = (await /** @type {Cache} */ (c).match(q))?.headers
.get(IMAGE_STUDY); if (s) out.add(s); }
    return out;
  } });
// what the storage layer keeps on this device, and when it answers from it (req/shell/drive/storage)
remote.device({ offline: () => offlineCopy.offline(), keeps: () => autoSave(), study: () => manifest?.id || "", spacing: () => manifest?.spacing?.um || null, channels: () => manifest?.channels || null,
  stored: () => diskBar(), throttle: () => throttle() });
// What a batch run asks of the page (req/shell/batch): the study's first step run on one image as the main app runs it, and the
// document that makes, as a person's extraction would be, with no person's name on it. The rest of a batch is batch_run.js's.
const batchRunner = {
  // whether the study can be run over its images: it keeps GT actions and has a first step to press
  get able() { return !!manifest && gtSession.on() && runs(); },
  // the study's algorithms, once listed
  list: async () => { await algorithms.api.ready; return algorithms.api.list; },
  // Python started, and the study's code version as a run records it, null where Python did not tell
  async version() { await pythonReady(); return studyCode; },
  // the document of the study's first step run on the image `source` names, with algorithm chosen; signal ends the wait
  async run(/** @type {StoreSource} */ source, /** @type {string | null} */ algorithm, /** @type {AbortSignal} */ signal) {
    const step = /** @type {StudyPhase} */ (/** @type {StudyManifest} */ (manifest).phases.find((p) => p.action)), button = /** @type {HTMLButtonElement} */ ($("#run"));
    const { name, bytes } = await remote.image(source.id, source.name, { trusted: true }).settle("study.batchImage", {
      ok: ({ value }) => /** @type {StoreFile} */ (value),
      missing: ({ error }) => { throw error; },
      denied: ({ error }) => { throw error; },
      unknown: ({ error }) => { throw error; },
    });
    algorithms.api.choose(algorithm);
    batching = true;
    try { await openBytes(name, bytes, source); } finally { batching = false; }
    if (page.get("image")?.source !== source) throw new Error(`${name} was not opened, so ${step.name} did not run on it.`);
    if (button.disabled) throw new Error(`${step.name} is not available on ${name}.`);
    const stop = new AbortController();
    const ended = /** @type {Promise<void>} */ (new Promise((ok, bad) => {
      gtSession.api.on((_, why) => { if (why === "run") ok(); }, stop.signal);
      runFailed = bad;
      signal?.addEventListener("abort", () => bad(new Error("The batch was stopped.")), { once: true });
    }));
    button.click();
    try { await ended; } finally { stop.abort(); runFailed = null; }
    return { ...(await gtSession.fileDoc({ named: false })), image: { name, sha256: st.sha, ...remote.cite(source) } };
  },
};
// Batch run (req/shell/batch), on the study's own page
batch = batchRun({ $, runner: batchRunner, remote, account: user, place, calls, status,
  may: () => !!manifest && maySave() && stageAllows("batch") && batchRunner.able, manager: () => !!storeRoles.manager });

// the sign-in popup on opening the page (req/shell/account/welcome); the menu's Sign out has it asked again
const welcomed = welcome({ dialog: /** @type {HTMLDialogElement} */ ($("#welcome-dlg")), account: signIn, avatar: $("#user-menu summary"), tip });
signInDialog({ dialog: /** @type {HTMLDialogElement} */ ($("#sign-in-dlg")), menu: /** @type {HTMLDetailsElement} */ ($("#user-menu")), account: signIn });
$("#sign-out").addEventListener("click", () => welcomed.forgot());
$("#user-menu").addEventListener("toggle", () => { if (/** @type {HTMLDetailsElement} */ ($("#user-menu")).open) closeTip("sign-in"); });
// for the page's tests, which drive it from outside
window.st = st; window.$ = $; window.shellForTests = { saveThumb, page, work, calls, tasks, mask: summaryMasks.api, get viewer() { return view; }, get watched() { return watched?.forStudies ?? null; }, get steps() { return steps.map(({ key, name, done }) => ({ key, name, done })); } };

// ---------- the address (req/shell/image/address) ----------
// the opening's own look for the image's common model, which an address naming it waits on
let looked = Promise.resolve();
// the image an address asked for, {id, model}, from the moment it is asked until its model is loaded or given up on: what it
// loads pushes no entry of its own
/** @type {{ id: string | undefined, model: boolean } | null} */
let applying = null;
// the request that last named the open image in the address, the older ones' answers dropped
let naming = 0;
// an image the batch run opens is not the user's to name: the address stays as the user had it (req/shell/batch)
let batching = false;
// a stored model is open on view, or taken into edit mode
const modelOpen = () => (viewing?.from === "stored" && !!viewing.id) || (route === "stored" && !!editBase);
const hashAt = (/** @type {string} */ hash) => location.pathname + location.search + hash;
const keptIndex = () => /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))[/** @type {string} */ (place.root())]?.index ?? null;
// an image's SHA-256 in the study index, or null for one the index does not hold or from this computer; the index kept on this
// device answers when the store's cannot be read
/** @param {ImageSource | null} source */
async function shaOf(source) {
  if (!source || !remote.owns(source)) return null;
  const ix = await place.index().catch(keptIndex);
  return ix?.images?.find((i) => i.id === source.id)?.sha ?? null;
}
// an entry pushed for what the user has just loaded, naming it
async function nameWhatIsOpen() {
  const mine = ++naming, source = st.source;
  const sha = st.img ? await shaOf(source) : null;
  if (mine !== naming || st.source !== source) return;
  const want = imageAddress.format({ sha, model: !!sha && modelOpen() });
  if (want !== location.hash) history.pushState(null, "", hashAt(want));
}
// an image has just opened: one an address asked for gets its model as Load Common Model does, any other is named in the address
function addressOfOpened() {
  if (batching) return;
  if (applying && applying.id === st.source?.id) return void work.during(addressModel(), "the address's model");
  applying = null;
  work.during(nameWhatIsOpen(), "the address naming the image");
}
async function addressModel() {
  const asked = /** @type {NonNullable<typeof applying>} */ (applying);
  try {
    if (asked.model) {
      await looked.catch(() => {});
      await loadCommon();
    }
  } finally {
    applying = null;
    // a model the store does not hold leaves the image alone, and the address saying so
    if (asked.model && !modelOpen()) history.replaceState(null, "", hashAt(imageAddress.format({ sha: imageAddress.parse(location.hash)?.sha })));
  }
}
// the model leaving, by the page's own Unload analysis, takes +model out of the address, in the same entry
function viewingChanged() {
  watched?.touch();
  if (applying) return;
  if (modelOpen()) return void nameWhatIsOpen();
  const at = imageAddress.parse(location.hash);
  if (at?.model) history.replaceState(null, "", hashAt(imageAddress.format({ sha: at.sha })));
}
// Unload image: the study again with no image, and the address naming none
/** @param {boolean} [again] */
function unloadImageHeld(again) {
  return restudyHeld(again).then((r) => {
    if (again === false && imageAddress.parse(location.hash)) history.replaceState(null, "", hashAt(""));
    return r;
  });
}
// The image the address names, and the look for its model, begun as soon as the study index names it, while the study
// still comes in (req/shell/study/early-reads): its open from the address takes them over. stage: the study's, as read.
/** @param {import("../shell/stages.js").Stage | null} stage */
async function addressEarly(stage) {
  const want = imageAddress.parse(location.hash);
  if (!want || !manifest || st.img || throttled() || offlineCopy.offline()) return;
  const entry = (await place.index().catch(() => null))?.images?.find((i) => imageAddress.names(want, i));
  if (!entry || !manifest) return;
  // the open from the address takes it over, and meets whatever it met itself
  const opening = remote.begin(entry.id, entry.name, entry.path || []).settle("study.addressImage", { ok: () => {}, missing: () => {}, denied: () => {}, unknown: () => {} });
  const looking = entry.sha && user.signedIn() && allows(stage, "annotate") ? lookEarly({ name: entry.name, sha256: entry.sha, source: remote.source(entry.id) }) : null;
  await Promise.all([opening, looking].map((p) => p?.catch(() => {})));
}
// the page made to be what the address names, at the start and after Back or Forward
async function openAddress() {
  applying = null;
  if (!manifest) return;
  const want = imageAddress.parse(location.hash), now = st.img ? await shaOf(st.source) : null;
  if (!want) {
    if (now != null && gtSession.leaving()) await restudyHeld(false);
    return;
  }
  // the image open is the one asked for: by its SHA-256 with no index read, or by its number as the index says
  let entry = null;
  if (!imageAddress.names(want, { sha: now })) {
    let unread = false;
    const ix = await place.index().catch(() => { unread = true; return null; });
    entry = (unread ? keptIndex() : ix)?.images?.find((i) => imageAddress.names(want, i)) ?? null;
    if (!entry) {
      putBackAddress(now);
      return status(unread ? `Could not read the study's images to find image ${imageAddress.label(want)}.` : `This study has no image ${imageAddress.label(want)}.`, true);
    }
  }
  // an address of before, or a longer start of the SHA-256, is replaced by the image's own, with no entry added
  const own = imageAddress.format({ sha: entry ? entry.sha : now, model: want.model });
  if (own && own !== location.hash) history.replaceState(null, "", hashAt(own));
  if (!entry || (now && entry.sha === now)) {
    if (modelOpen() && !want.model) clearAnnotations();
    else if (want.model && !modelOpen()) { applying = { id: /** @type {StoreSource} */ (st.source).id, model: true }; await addressModel(); }
    return;
  }
  applying = { id: entry.id, model: want.model };
  try { await openStored(entry.id, entry.path, entry.name); } catch (e) { applying = null; putBackAddress(await openSha()); throw e; }
  if (st.source?.id !== entry.id) { applying = null; putBackAddress(await openSha()); }
}
// the address naming what is open, over one that named what could not be opened (req/shell/image/address)
const openSha = () => (st.img ? shaOf(st.source) : Promise.resolve(null));
/** @param {string | null} sha */
function putBackAddress(sha) {
  const want = imageAddress.format({ sha, model: !!sha && modelOpen() });
  if (want !== location.hash) history.replaceState(null, "", hashAt(want));
}
// an old address, ?study=<id> or index.html, becomes the study's own
if ((new URLSearchParams(location.search).has("study") || location.pathname.endsWith("/index.html"))) history.replaceState(null, "", addressOf(studyOf(location)) + location.hash);
selector.load();
remoteDialog();
// the study the address names comes in as the first of the swaps: one asked for meanwhile waits until it is in
const first = mountStudy(studyOf(location), undefined, true);
swapping = first.catch(() => {});
first.then(start).then(openAddress).finally(() => remote.unbegin()).catch((e) => status("Error: " + (e.message || e), true));
