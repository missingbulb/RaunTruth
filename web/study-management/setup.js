// Study Setup (req/setup/page, req/setup/aspects, req/setup/data): the page /setup?study=<id>, for those the store lets write the study's
// root, online only. Its header (the switcher, the avatar's menu, the theme) and status bar (the status line, the calls in flight, the
// online icon, Report a problem, the version) are the site's own, built here from what the pages share; under them the stages across
// the top and a rail of four tabs, Study Settings (with six sub-tabs nested under it), Images & Models, Literature and Results, each
// showing one panel (panels/). Images & Models holds Data Management (data_mode.js) with the study's folders, their access, previews,
// tags and descriptions, hide rules and the grouping tag, and what is done to the images selected; Permissions holds the sharing, the
// stage and the results their own boxes, and the study's papers the Literature tab.
"use strict";
import { work } from "../shared/pending.js";
import { after } from "../shared/pacing.js";
import { complete } from "../shared/study_layout.js";
import { menusIn } from "../shared/placement.js";
import { account } from "../shared/account.js";
import { remote } from "../shared/drive.js";
import { networkCalls } from "../shared/network_calls.js";
import { studyMenu } from "../shared/study_menu.js";
import { stageAllows as allows, STAGES } from "../shared/stages.js";
import { readStage as readStageOf, stageTag, showStage, stagePopup } from "../shared/study_stage.js";
import { welcome } from "../shared/welcome.js";
import { guide } from "../shared/guide.js";
import { actionLog } from "../shared/action_log.js";
import { problemReport } from "../shared/problem_report.js";
import { dialogMotion } from "../shared/dialog_motion.js";
import { foldMotion } from "../shared/fold_motion.js";
import { focusReturn } from "../shared/focus_return.js";
import { studyPlace } from "../shared/study_root.js";
import { connection, CONNECTION } from "../shared/connection.js";
import { FOLLOWS, THEME } from "../shared/follows.js";
import { showMotion, still, pauseOffscreen } from "../shared/motion.js";
import { tips } from "../shared/tips.js";
import { siteVersion } from "../shared/site_version.js";
import { header, headerPopups } from "../shared/header.js";
import { helps } from "../shared/help.js";
import { esc, sizeText } from "../shared/text.js";
import { savedImage, folderPreviews } from "../shared/kept_images.js";
import { throttle } from "../shared/drive_throttle.js";
import { dataMode } from "./data_mode.js";
import { setupBatch } from "./setup_batch.js";
import { setupStage } from "./setup_stage.js";
import { setupResults } from "./setup_results.js";
import { sharingPanel } from "./setup_sharing.js";
import { setupLiterature } from "./setup_literature.js";
import { label as githubLabel, logo as githubLogo, REPO } from "../shared/github.js";
import { panel as studyPanel } from "./panels/study.js";
import { panel as viewDefaultsPanel } from "./panels/view_defaults.js";
import { panel as modelsPanel } from "./panels/models.js";
import { panel as algorithmPanel } from "./panels/algorithm.js";
import { panel as sourcesPanel } from "./panels/sources.js";
import { panel as permissionsPanel } from "./panels/permissions.js";
import { panel as imagesPanel } from "./panels/images.js";
import { imageAddress } from "../shared/image_address.js";

const $ = (s) => document.querySelector(s);
const DEFAULT_STUDY = "viewer";
// the issue form a proposal for a new study is written on
const STUDY_REQUEST = "new-study.yml";
// the status line with nothing under way: the page has no Load to ask for
const READY = "Ready.";
// what the user does here, kept on this device for a problem report (req/shell/report/action-log)
const log = actionLog();
log.watch();

// ---------- the status line and the calls in flight ----------
function status(text, err) {
  const s = $("#status");
  s.textContent = text; s.classList.toggle("err", !!err);
  if (err) log.add(text, "error");
}
const calls = networkCalls({ bar: $("#sb-calls"), servers: {
  store: { name: remote.label, logo: `<svg viewBox="0 0 24 21"><use href="#${remote.logo.id}"/></svg>` },
  github: { name: githubLabel, logo: `<svg viewBox="0 0 16 16"><use href="#${githubLogo.id}"/></svg>` },
  site: { name: "rauntruth.com", logo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c2.3 2.2 2.3 10.2 0 12.4M8 1.8c-2.3 2.2-2.3 10.2 0 12.4"/></svg>' },
}, say: (text, err) => status(text, err) });
$("#logos").insertAdjacentHTML("afterbegin", remote.logo.symbol + githubLogo.symbol);

// ---------- settings: the user's, as the account keeps them ----------
function readJSON(key, fallback = {}) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function writeJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: lasts for this page only */ }
  signIn.changed(key);
}
// the settings that follow the user, drawn again once the account's have replaced this device's
function reapply() {
  let t = null;
  try { t = localStorage.getItem(THEME); } catch { /* no storage */ }
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  showMotion(); showAccess();
}

// ---------- signing in (req/shell/account/sign-in) ----------
const signIn = account({
  keys: FOLLOWS,
  watched: (sending) => calls.begin("store", "your settings", { sending }),
  owed: (what) => work.begin(what),
  guide: guide($("#guide-dlg")),
  menu: $("#user-menu"),
  applied: () => reapply(),
  // after the page's own start, which this may run during
  changed: () => queueMicrotask(async () => {
    data.signedIn(); if (manifest) { storeRoles = await readRoles(); setStage(await readStage()); }
    showAccess(); selector.readMembers().then(selector.draw);
  }),
});
remote.use(signIn);
remote.watched((sending, what = "") => calls.begin("store", what, { sending }));

// ---------- the page's own ways ----------
headerPopups($);
menusIn(document);
showMotion();
dialogMotion(still);
foldMotion();
focusReturn();
helps($);
pauseOffscreen();
header({ $, signIn });
const { tip, closeTip } = tips({ readJSON, writeJSON });
const VERSION = siteVersion({ $, calls, readJSON, writeJSON });
const net = connection({ online: $("#sb-online"), says: { online: "Online.", offline: "Offline: no internet. Study Setup needs the internet." } });

// ---------- notices: a short message, at the top of the page ----------
function notice(text, { signOut = false } = {}) {
  $("#notice-text").textContent = text; $("#notice").hidden = false;
  $("#notice-sign-out").hidden = !signOut;
  $("#notice-ok").focus();
}
$("#notice-ok").onclick = () => { $("#notice").hidden = true; };
$("#notice-sign-out").onclick = () => { $("#notice").hidden = true; $("#sign-out").click(); };

// ---------- the study, and what the store lets this user do in it ----------
let manifest = null;
const place = studyPlace(remote, () => manifest);
// what the store lets the signed-in user write in the study (req/shell/data/roles), read as the study comes in; while the sign-in's
// token has run out, or the store does not answer, the ones it last gave this user here, marked stale or failed
let storeRoles = { manager: false, tagger: false };
// Study Setup works online only: opened offline it says so and asks the store nothing; once its folders were on show, the network
// going leaves them as they are, their controls waiting for it as the page's do everywhere
let live = false;
const offlineNow = () => !live && net.isOffline();
const maySave = () => signIn.signedIn() && storeRoles.tagger;
const mayManage = () => signIn.signedIn() && storeRoles.manager && remote.ready;
async function readRoles() {
  if (offlineNow()) return { manager: false, tagger: false };
  const name = "roles:" + manifest.id, last = () => signIn.learned(name) || { manager: false, tagger: false };
  if (signIn.signedIn() && !signIn.token()) return { ...last(), stale: true };
  // while the store is asked, the note is the page's waiting control, saying what is checked
  const slot = !live && signIn.signedIn()
    ? calls.fill($("#setup-note"), "store", "", { says: `Checking with ${remote.label} whether this account may write this study's folder…` }) : null;
  if (slot) $("#setup-note").hidden = false;
  try {
    const got = await place.roles();
    signIn.learn(name, got);
    slot?.done();
    return got;
  } catch (e) {
    console.warn("roles not read:", e);
    slot?.failed(e);
    return { ...last(), failed: true };
  }
}
// a sign-in run out, renewed in the person's click, the roles then read again (signIn's changed)
function renewSignIn(e) {
  const b = e.currentTarget; b.disabled = true; b.classList.add("working");
  signIn.forRead().catch(() => null).then((t) => { if (!t) { b.disabled = false; b.classList.remove("working"); } });
}
const stageAllows = (action) => !!manifest && allows(manifest.stage, action);
const readStage = ({ fresh = false } = {}) => readStageOf({ manifest, remote, signIn, place, fresh, offline: () => net.isOffline() });
// the study's stage changed, by a promotion here or a read: what follows from it is drawn again
function setStage(stage) {
  if (!manifest || manifest.stage == null || manifest.stage === stage || !STAGES.includes(stage)) return;
  manifest.stage = stage;
  showStage($, manifest); data.stageChanged();
}
// the user's access, or the study, changed: the page shows to those the store lets write the root, on the store's answer alone, never
// on one kept from before the sign-in ran out
function showAccess() {
  if (!manifest) return;
  const manage = mayManage() && !offlineNow() && (live || !storeRoles.stale);
  const link = $("#open-setup");
  link.hidden = !manage;
  link.setAttribute("href", studyAddress(manifest.id));
  live ||= manage; data.open(manage); note(manage);
}
// what the page says in place of its folders, to whom it is not for or while it cannot reach the store
function note(manage) {
  const n = $("#setup-note");
  // no verdict on the account but the store's: with the sign-in run out it is asked once the person renews it, in their click
  if (!manage && !offlineNow() && signIn.signedIn() && storeRoles.stale) {
    n.hidden = false;
    return calls.awaiting(n, `Checking whether this account may write this study's folder in ${remote.short} waits for your sign-in, which has run out, to be renewed.`,
      { label: "Renew sign-in", run: renewSignIn });
  }
  const says = offlineNow() ? "Study Setup needs the internet: you are offline."
    : manage ? "" : !signIn.signedIn() ? `Study Setup is for those who may write this study's folder in ${remote.short}: sign in with an account that may.`
    : storeRoles.failed ? `${remote.label} did not answer whether this account may write this study's folder. Reload the page to ask again.`
    : `Study Setup is for those who may write this study's folder in ${remote.short}, and this account may not.`;
  n.textContent = says; n.hidden = !says;
}
// Leave Study Setup… goes back to the study's own page once the sign-in has answered: a click may open one window, so a sign-in run out
// is renewed there
$("#open-setup").onclick = (e) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  $("#user-menu").open = false;
  e.preventDefault();
  const go = () => location.assign($("#open-setup").href);
  signIn.forRead().then(go, go);
};

// ---------- problems: a report of what went wrong (problem_report.js) ----------
problemReport({ $, calls, log, repo: REPO, page: "Study Setup", state: () => [
  ["Site version", VERSION],
  ["Study", manifest ? `${manifest.title} (${manifest.id}), stage ${manifest.stage ?? "none"}` : "none open"],
] });

// ---------- the study's address, and the switcher ----------
// the site's own folder: the study page's address is a study's id there, the default study's the folder itself
const HOME = new URL("../", import.meta.url).pathname;
const studyOf = (loc) => new URLSearchParams(loc.search).get("study") || DEFAULT_STUDY;
const studyAddress = (id) => (id === DEFAULT_STUDY ? HOME : HOME + encodeURIComponent(id));
// where the switcher takes this page: the other study's setup
const addressOf = (id) => `${HOME}setup?study=${encodeURIComponent(id)}`;
const stages = stagePopup({ $, esc, place, current: () => manifest, may: () => ({ manager: !!storeRoles.manager, save: maySave(), manage: mayManage() }) });
const selector = studyMenu({ $, calls, signIn, remote, HOME, addressOf, goTo, current: () => manifest, storeUnasked: offlineNow, stageTag,
  stageHover: stages.hover, showStage: () => showStage($, manifest), stagePop: stages.pop, REPO, STUDY_REQUEST });
// One study at a time: the one the address names. Switching pushes the new address and swaps the study in place; Back and Forward swap
// too. Swaps run one after another, each to wherever the address is by then.
let swapping = Promise.resolve();
function goTo(id) {
  $("#study-menu").open = false;
  if (studyOf(location) === id) return;
  history.pushState(null, "", addressOf(id));
  swap();
}
addEventListener("popstate", () => swap());
function swap() {
  swapping = swapping.then(async () => {
    const id = studyOf(location), was = manifest?.id;
    if (id === was) return;
    // a study whose file cannot be read does not come in, and the one on show stays, at its own address
    let read;
    if (was) {
      try { if (!/^[\w-]+$/.test(id) || !(read = await calls.during("site", "the study", () => fetch(`../studies/${id}/study.json`))).ok) throw new Error(`no study "${id}"`); } catch (e) {
        history.replaceState(null, "", addressOf(was));
        return status("Error: " + (e.message || e), true);
      }
    }
    manifest = null; $("#notice").hidden = true; $("#tip").hidden = true;
    try { await mountStudy(id, read); } catch (e) { return status("Error: " + (e.message || e), true); }
    status(READY);
  });
}
// the network back: what is asked of the store, asked again
addEventListener(CONNECTION, (e) => {
  if (e.detail.online && manifest) queueMicrotask(() => { readRoles().then((r) => { storeRoles = r; showAccess(); }); selector.readMembers().then(selector.draw); });
});
// the study comes in, counted as the page's work until it is in
const mountStudy = (id, read) => work.during(mountNow(id, read), `study ${id} coming in`);
async function mountNow(id, read) {
  if (!/^[\w-]+$/.test(id)) throw new Error(`no study "${id}"`);
  const base = `../studies/${id}/`;
  const r = read ?? await calls.during("site", "the study", () => fetch(base + "study.json"));
  if (!r.ok) throw new Error(`no study "${id}"`);
  manifest = complete(await r.json(), id);
  const no = await selector.refusal(manifest);
  if (no) {
    manifest = null;
    history.replaceState(null, "", addressOf(DEFAULT_STUDY));
    await mountNow(DEFAULT_STUDY);
    return notice(no, { signOut: signIn.signedIn() });
  }
  data.mount(manifest);
  [storeRoles, manifest.stage] = await Promise.all([readRoles(), readStage()]); data.stageChanged();
  selector.draw();
  document.title = `Study Setup · ${manifest.title}`; $("#title").textContent = manifest.title; $("#title-icon").replaceChildren(...selector.studyIcon(id, manifest.icon)); selector.markCurrent();
  // the study's article (req/shell/study/article)
  $("#article-link").hidden = !manifest.article; if (manifest.article) $("#article-link").href = manifest.article; else $("#article-link").removeAttribute("href");
  log.add(`Opened the study “${manifest.title}”`);
  $("#favicon").href = manifest.icon ? base + manifest.icon : new URL("../icon.svg", import.meta.url).href;
  showStage($, manifest);
  showAccess();
}

// ---------- what the page holds: the study's data, its sharing, stage, results and papers ----------
// what each part is told, in the order they were made: the user signed in or out, the page shown or not, a study in, its stage changed
const parts = [];
const data = {
  signedIn: () => parts.forEach((d) => d.signedIn?.()), open: (on) => parts.forEach((d) => d.open?.(on)),
  mount: (m) => parts.forEach((d) => d.mount?.(m)), stageChanged: () => parts.forEach((d) => d.stageChanged?.()),
};
const attach = (d) => { parts.push(d); };
// a button's action, counted as the page's work from the press until it is done, the button held meanwhile
function working(btn, action) {
  if (btn.classList.contains("working")) return;
  return work.during(holding(btn, action), `${btn.id ? "#" + btn.id : "." + btn.className.split(" ")[0]} at work`);
}
async function holding(btn, action) {
  btn.classList.add("working"); btn.disabled = true;
  // whatever the page redraws meanwhile, the button stays held until the action is done
  const hold = new MutationObserver(() => { if (!btn.disabled) btn.disabled = true; });
  hold.observe(btn, { attributes: true, attributeFilter: ["disabled"] });
  try {
    await new Promise((ok) => requestAnimationFrame(() => after(0, ok)));
    await action();
  } catch (e) { console.warn(e); } finally {
    hold.disconnect(); btn.classList.remove("working"); btn.disabled = false;
  }
}
async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const numbers = new Map();
const addressOfImage = (id, model = false) => studyAddress(manifest.id) + imageAddress.format({ n: numbers.get(id), model });
function learnNumbers() {
  const study = manifest?.id;
  return place.index().catch(() => null).then((ix) => {
    if (manifest?.id !== study) return;
    let learned = false;
    for (const i of ix?.images ?? []) if (Number.isInteger(i.n) && numbers.get(i.id) !== i.n) { numbers.set(i.id, i.n); learned = true; }
    if (!learned) return;
    for (const a of document.querySelectorAll("a[data-image]")) a.href = addressOfImage(a.dataset.image, "model" in a.dataset);
  });
}
const lent = { $, esc, sizeText, still, status, remote, account: signIn, place, calls, working, sha256, savedImage, stageAllows, throttle,
  // a folder's previews file, read as the study page reads it
  folderPreviews: (folder, f) => folderPreviews(folder, f, { spacing: manifest?.spacing?.um || null, study: manifest?.id, throttle }),
  // the study's folders were changed on Sources: Images & Models lists them again; names the folders' names already read, by id
  foldersChanged: (names) => dm.foldersChanged(names),
  // the study page's address opening an image of the study's store, by its number in the study index, with its common model
  // where model is set (req/setup/image); an image not numbered yet is the study's own address, and the links on show are made
  // again once the index says its number
  imageAddress: ({ id }, { model = false } = {}) => {
    learnNumbers();
    return addressOfImage(id, model);
  } };

// the selection's actions (req/setup/batch), told what Data Management has chosen
const sd = remote.writer(signIn), reader = place.reader;
let stage = null;
const batch = setupBatch({ $, data: { hide: (images) => dm.hideImages(images), request: (images) => dm.requestModels(images) }, allows: stageAllows });
const setup = {
  // the images listed now: those of the folders and the chip chosen
  listed: (info) => batch.chose("folder", info),
  // a folder chosen in the rail shows the Images & Models panel
  folderChosen: () => showPanel("images"),
  // the study file's index or marks were written: what the stage box lists of them is read again
  indexed: () => stage?.stageChanged(),
  leave() { batch.leave(); },
};
const dm = dataMode({ ...lent, setup, modeChanged() { $("#tip").hidden = true; }, relabel() {} });
attach(dm);

// Study Setup's sharing (req/setup/sharing-check, req/setup/permissions): what the study's stage needs of its sharing in the store, and who holds
// which of the three shares
const sharing = sharingPanel(lent);
attach(sharing);

// the stage (req/setup/promote): promoted and moved back here, and once it is written the page's own stage follows, so that the data and
// the marks open or close at once and the sharing is checked against what the new stage needs
stage = setupStage({ $, reader, writer: sd, place, changed: (to) => setStage(to), calls });
attach(stage);
// the results (req/setup/results): the locked models' numbers, read on a press
const saveFile = (name, text, type) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  after(1000, () => URL.revokeObjectURL(a.href));
  calls.downloaded(name);
};
attach(setupResults({ $, reader, place, saveFile, calls }));
attach({ stageChanged() { batch.stageChanged(); sharing.recheck(); } });

// the study's papers (req/setup/literature), listed when their aspect is chosen
const literature = setupLiterature({ $, reader, place, calls, study: () => manifest?.id ?? null,
  summariesAt: new URL("../literature.json", import.meta.url), linkOf: (id) => remote.sharing.link("file", id) });

// the tabs (req/setup/aspects): one panel on show at a time, Images & Models as the page opens. Study Settings' sub-tabs are nested in
// the rail under it, and choosing Study Settings chooses its first
const SUBS = ["study", "view_defaults", "models", "algorithm", "permissions", "sources"];
const shown = (name) => { const el = $(`#setup-aspect > [data-panel="${name}"]`); return { show(on) { el.hidden = !on; } }; };
const panels = { study: studyPanel(lent), view_defaults: viewDefaultsPanel(lent), models: modelsPanel(lent), algorithm: algorithmPanel(lent),
  sources: sourcesPanel(lent), permissions: permissionsPanel(lent), images: imagesPanel(lent), literature: shown("literature"), results: shown("results") };
for (const p of Object.values(panels)) attach(p);
const showPanel = (word) => {
  const tab = SUBS.includes(word) ? "settings" : word;
  $("#setup-aspect").dataset.aspect = tab;
  for (const [name, p] of Object.entries(panels)) p.show(name === word);
  for (const b of $("#setup-rail").querySelectorAll("button:not([data-folder])")) {
    b.setAttribute("aria-pressed", String(b.dataset.sub ? b.dataset.sub === word : b.dataset.aspect === tab && !(tab === "images" && dm.folder)));
  }
  if (word === "literature") literature.show();
};
$("#setup-rail").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b || b.dataset.folder !== undefined) return;
  const word = b.dataset.sub || (b.dataset.aspect === "settings" ? SUBS[0] : b.dataset.aspect);
  // the Images & Models tab lists every folder's images
  if (word === "images") dm.choose(null);
  showPanel(word);
};
// the page's own layout shows to those the store lets write the root
attach({ open(on) { $("#setup").hidden = !on; } });

// ---------- the sign-in popup on opening the page (req/shell/account/welcome); the menu's Sign in and Sign out answer it too ----------
const welcomed = welcome({ dialog: $("#welcome-dlg"), account: signIn, avatar: $("#user-menu summary"), tip });
$("#sign-in").addEventListener("click", () => { welcomed.chose(); closeTip("sign-in"); });
$("#sign-out").addEventListener("click", () => welcomed.forgot());
$("#user-menu").addEventListener("toggle", () => { if ($("#user-menu").open) closeTip("sign-in"); });
// for the page's tests, which drive it from outside
window.$ = $; window.shellForTests = { work, calls };

selector.load();
mountStudy(studyOf(location)).then(() => status(READY)).catch((e) => status("Error: " + (e.message || e), true));
