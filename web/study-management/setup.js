// Study Setup (req/setup/page, req/setup/aspects, req/setup/settings-page, req/setup/data): the page /setup?study=<id>, for those the store
// lets write the study's root, online only. Its header (the switcher, the avatar's menu, the theme) and status bar (the status line, the
// calls in flight, the online icon, Report a problem, the version) are the site's own, built here from what the pages share; under them
// the stages across the top and a rail beside two views: Images & Models, Data Management (data_mode.js) with the study's folders,
// their images, tags and what is done to the images selected, and the settings page, one scroll of sections grouped by stage, each
// section drawn by its part (panels/, the sharing, the papers, the results).
"use strict";
import { work } from "../base/pending.js";
import { after } from "../base/pacing.js";
import { menusIn } from "../base/placement.js";
import { account } from "../shell/account.js";
import { storeSignIn } from "../shell/store_sign_in.js";
import { identities } from "../shell/identity/list.js";
import { settingsQuestion } from "../shell/settings_question.js";
import { systems } from "../storage/systems.js";
import { studyStore } from "../storage/study_store.js";
import { storeCodes } from "../base/log_codes.js";
import { statusLine, failure } from "../shell/status_line.js";
import { networkCalls } from "../shell/network_calls.js";
import { studyMenu } from "../shell/study_menu.js";
import { studyRequest } from "../shell/study_request.js";
import { studyFinder } from "../shell/study_at.js";
import { notOpened } from "../shell/study_refused.js";
import { refusedAddress } from "../shell/refused_address.js";
import { studyAt, addressOf as addressAt, setupAddressOf } from "../shell/study_key.js";
import { stageAllows as allows, STAGES, NAME } from "../shell/stages.js";
import { readStage as readStageOf, stageTag, showStage, showArticle, stagePopup } from "../shell/study_stage.js";
import { welcome } from "../shell/welcome.js";
import { signInDialog } from "../shell/sign_in_dialog.js";
import { guide } from "../shell/guide.js";
import { actionLog } from "../base/action_log.js";
import { problemReport, studyLine } from "../shell/problem_report.js";
import { logView } from "../shell/log_view.js";
import { logPill } from "../shell/log_pill.js";
import { dialogMotion } from "../base/dialog_motion.js";
import { foldMotion } from "../base/fold_motion.js";
import { focusReturn, keyboardAfterReload } from "../base/focus_return.js";
import { dialogStart } from "../base/dialog_start.js";
import { studyPlace } from "../storage/study_root.js";
import { readKept, keepsFiles } from "../shell/remembered_files.js";
import { connection, CONNECTION } from "../base/connection.js";
import { FOLLOWS, THEME } from "../base/follows.js";
import { showMotion, still, pauseOffscreen } from "../base/motion.js";
import { tips } from "../base/tips.js";
import { siteVersion } from "../shell/site_version.js";
import { flicker } from "../shell/flicker.js";
import { header, headerPopups } from "../shell/header.js";
import { helps } from "../base/help.js";
import { sizeText } from "../base/text.js";
import { html, fragment } from "../base/dom.js";
import { dataMode } from "./data_mode.js";
import { membersView } from "./members_view.js";
import { setupStage } from "./setup_stage.js";
import { setupResults } from "./setup_results.js";
import { sharingPanel } from "./setup_sharing.js";
import { setupLiterature } from "./setup_literature.js";
import { label as githubLabel, logo as githubLogo, REPO } from "../storage/github.js";
import { panel as studyPanel } from "./panels/study.js";
import { panel as viewDefaultsPanel } from "./panels/view_defaults.js";
import { panel as taggingPanel } from "./panels/tagging.js";
import { panel as looksPanel } from "./panels/looks.js";
import { panel as articlePanel } from "./panels/article.js";
import { sectionRail } from "./section_rail.js";
import { panel as algorithmPanel } from "./panels/algorithm.js";
import { panel as sourcesPanel } from "./panels/sources.js";
import { panel as permissionsPanel } from "./panels/permissions.js";
import { panel as imagesPanel } from "./panels/images.js";
import { imageAddress } from "../shell/image_address.js";
/** @import { Query } from "../shell/page.js" */
/** @import { Stage, Action } from "../shell/stages.js" */
/** @import { Json } from "../study/study_contract.js" */
/** @import { FoundStudy } from "../shell/study_at.js" */
/** @import { SetupStudy, Lent, Part, Panel } from "./setup_parts.js" */
/** @import { DataContext } from "./data_mode.js" */
/**
 * @typedef {{ manager: boolean, tagger: boolean, stale?: boolean, failed?: boolean }} StoreRoles
 * @typedef {{ work: typeof work, calls: typeof calls }} SetupForTests
 */

const $ = /** @type {Query} */ ((s) => document.querySelector(s));
const DEFAULT_STUDY = "viewer";
// the status line with nothing under way: the page has no Load to ask for
const READY = "Ready.";
/** @type {SetupStudy | null} */
let manifest = null;
// the study found at the address, until it comes in: of one the site does not ship, no more than its root is known before it may be opened
/** @type {FoundStudy | null} */
let coming = null;
// the store of the study on show, whichever system it is in
const remote = studyStore(systems, () => manifest ?? coming);
// what the user does here, kept on this device for a problem report (req/shell/report/action-log)
const { of: SYSTEM_CODES, codes } = storeCodes(systems.all);
const log = actionLog({ codes, page: "setup", store: remote.short, version: document.getElementById("site-version")?.title.replace(/^version /, "") });
remote.tells((kind, v, system) => log.add(SYSTEM_CODES[system.kind][kind], v));
log.watch();

// ---------- the status line and the calls in flight ----------
/**
 * @param {string} text
 * @param {boolean} [err]
 * @param {import("../shell/status_line.js").More} [more]
 */
function status(text, err, more) {
  line(text, !!err, more); counted(text, !!err);
  if (err) log.toldRed(more?.full ?? text);
}
const calls = networkCalls({ bar: $("#sb-calls"), store: () => remote.kind, servers: {
  ...Object.fromEntries(systems.all.map((s) => [s.kind, { name: s.label, words: s.words, logo: html`<svg viewBox="0 0 24 21"><use href="#${s.logo.id}"/></svg>`, own: true }])),
  github: { name: githubLabel, logo: html`<svg viewBox="0 0 16 16"><use href="#${githubLogo.id}"/></svg>` },
  site: { name: "rauntruth.com", logo: html`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c2.3 2.2 2.3 10.2 0 12.4M8 1.8c-2.3 2.2-2.3 10.2 0 12.4"/></svg>` },
}, setup: true, say: (text, err, more) => status(text, err, more) });
const line = statusLine({ $, fixes: { "sign-in": () => storeUser.restore(), allow: () => signIn.allow() }, fixed: () => status(READY) });
const counted = logPill({ $ });
// what failed, with why (req/shell/status-bar/short)
/** @param {string} lead @param {unknown} e */
function failed(lead, e) { const { text, ...more } = failure(lead, e, { label: remote.label, words: remote.words, setup: true }); status(text, true, more); }
$("#logos").prepend(fragment(html`${systems.all.map((s) => s.logo.symbol)}${githubLogo.symbol}`, "svg"));

// ---------- settings: the user's, as the account keeps them ----------
/**
 * @template [T=Json]
 * @param {string} key
 * @param {T} [fallback]
 * @returns {Json | T}
 */
function readJSON(key, fallback = /** @type {T} */ ({})) {
  try { return JSON.parse(/** @type {string} */ (localStorage.getItem(key))) || fallback; } catch { return fallback; }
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
// the settings that follow the user, drawn again once the account's have replaced this device's
function reapply() {
  let t = null;
  try { t = localStorage.getItem(THEME); } catch { /* no storage */ }
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  showMotion(); showAccess();
}

// ---------- signing in (req/shell/account/sign-in) ----------
const companies = identities((store) => /** @type {(typeof systems.all)[number]} */ (systems.all.find((s) => s.kind === store)).access);
const flickers = flicker({ $, why: () => signIn.with()?.access.why ?? [], readJSON, writeJSON });
const signIn = account({
  with: companies,
  whose: settingsQuestion({ dialog: /** @type {HTMLDialogElement} */ ($("#whose-dlg")) }),
  tells: (kind, v, server) => log.add(SYSTEM_CODES[server][kind], v),
  renewed: () => flickers.renewed(),
  keys: FOLLOWS,
  watched: (server, sending) => calls.begin(server, "your settings", { sending }),
  owed: (what) => work.begin(what),
  waits: (server, what) => calls.begin(server, `${what}, waiting for you to sign back in`),
  guide: guide(/** @type {HTMLDialogElement} */ ($("#guide-dlg"))),
  menu: /** @type {HTMLDetailsElement} */ ($("#user-menu")),
  applied: () => { reapply(); selector.relisted(); },
  // after the page's own start, which this may run during
  changed: () => queueMicrotask(async () => {
    if (storeUser.turned() && manifest) return requests.closed(() => { keyboardAfterReload("#user-menu > summary"); location.reload(); });
    data.signedIn(); await readAccess();
    // an address refused before, let in once its store knows who asks
    requests.closed(() => { if (refused.back()) swap(); });
  }),
});
// what the store lets the person do in the study, and which studies they may open, read again as who they are changed
async function readAccess() {
  if (manifest) { storeRoles = await readRoles(); setStage(await readStage()); if (recoded) swap(true); }
  showAccess(); selector.readMembers().then(selector.draw);
}
remote.useAs((store) => signIn.of(store));
// who the study's store is read as, and the sign-in it needs: a study in one that answers nobody unknown comes in anew as someone signs in with
// it, or out
const storeUser = storeSignIn({ $, remote, signIn }), user = storeUser.user;

remote.watched((sending, what = "", system) => calls.begin(system.kind, what, { sending }));

// ---------- the page's own ways ----------
headerPopups($);
menusIn(document);
showMotion();
dialogMotion(still);
foldMotion();
focusReturn();
dialogStart();
helps($);
pauseOffscreen();
header({ $, signIn });
const { tip, closeTip } = tips({ readJSON, writeJSON });
const VERSION = siteVersion({ $, calls, readJSON, writeJSON, noteJSON });
const net = connection({ online: $("#sb-online"), says: { online: "Online.", offline: "Offline: no internet. Study Setup needs the internet." } });

// ---------- notices: a short message, at the top of the page ----------
/**
 * @param {string} text
 * @param {{ signOut?: boolean }} [options]
 */
function notice(text, { signOut = false } = {}) {
  $("#notice-text").textContent = text; $("#notice").hidden = false;
  $("#notice-sign-out").hidden = !signOut;
  $("#notice-ok").focus();
}
$("#notice-ok").onclick = () => { $("#notice").hidden = true; };
$("#notice-sign-out").onclick = () => { $("#notice").hidden = true; $("#sign-out").click(); };

// ---------- the study, and what the store lets this user do in it ----------
const place = studyPlace(remote, () => manifest, { hiddenTags: true });
// what the store lets the signed-in user write in the study (req/shell/data/roles), read as the study comes in; while the sign-in's
// token has run out, or the store does not answer, the ones it last gave this user here, marked stale or failed; null while unknown
/** @type {StoreRoles | null} */
let storeRoles = null;
// Study Setup works online only: opened offline it says so and asks the store nothing; once its folders were on show, the network
// going leaves them as they are, their controls waiting for it as the page's do everywhere
let live = false;
const offlineNow = () => !live && net.isOffline();
const maySave = () => user.signedIn() && !!storeRoles?.tagger;
const mayManage = () => user.signedIn() && !!storeRoles?.manager && remote.ready;
/** @returns {Promise<StoreRoles>} */
async function readRoles() {
  if (offlineNow()) return { manager: false, tagger: false };
  const name = "roles:" + /** @type {SetupStudy} */ (manifest).id, last = () => /** @type {StoreRoles} */ (user.learned(name) || { manager: false, tagger: false });
  if (storeUser.lacking()) return { manager: false, tagger: false, stale: true };
  if (user.signedIn() && !user.token()) return { ...last(), stale: true };
  // while the store is asked, the note is the page's waiting control, saying what is checked
  const slot = !live && user.signedIn()
    ? calls.fill($("#setup-note"), "store", "", { says: `Checking with ${remote.label} whether this account may write this study's folder…` }) : null;
  if (slot) $("#setup-note").hidden = false;
  return place.roles().settle("setup.roles", {
    ok: ({ value }) => { user.learn(name, value); slot?.done(); if (value.tagger) work.during(place.finishCutShort(sd), "saves cut short"); return value; },
    unknown: ({ error }) => { console.warn("roles not read:", error); slot?.failed(error); return { ...last(), failed: true }; },
  });
}
const stageAllows = (/** @type {Action} */ action) => !!manifest && allows(manifest.stage, action);
// whether the settings file of the study on show names other code than it came in with (req/shell/study/code-entry): it is to come in
// again, on that code
let recoded = false;
/** @param {string} id @param {unknown} doc */
function settingsRead(id, doc) {
  selector.settingsRead(id, doc);
  if (manifest?.id === id && studiesAt.moved(manifest, doc)) recoded = true;
}
const readStage = ({ fresh = false } = {}) => readStageOf({ manifest, remote, signIn: user, place, fresh, offline: () => net.isOffline(), onSettings: settingsRead });
// the study's stage changed, by a promotion here or a read: what follows from it is drawn again
/** @param {Stage | null} stage */
function setStage(stage) {
  if (!manifest || manifest.stage == null || manifest.stage === stage || !STAGES.includes(stage)) return;
  manifest.stage = stage;
  showStage($, manifest); data.stageChanged();
}
// the user's access, or the study, changed: the page shows to those the store lets write the root, on the store's answer alone, never
// on one kept from before the sign-in ran out, and on none while the store has not yet answered for this study
function showAccess() {
  if (!manifest || (!storeRoles && user.signedIn() && !offlineNow())) return;
  const manage = mayManage() && !offlineNow() && (live || !storeRoles?.stale);
  const link = $("#open-setup");
  link.hidden = !manage;
  link.setAttribute("href", studyAddress(manifest.id));
  live ||= manage; data.open(manage); note(manage);
}
// what the page says in place of its folders, to whom it is not for or while it cannot reach the store
/** @param {boolean} manage */
function note(manage) {
  const n = $("#setup-note");
  // no verdict on the account but the store's: with the sign-in run out it is asked once the person signs back in
  // (req/shell/account/sign-in-again)
  const says = offlineNow() ? "Study Setup needs the internet: you are offline."
    : manage ? "" : user.signedIn() && storeRoles?.stale ? `Checking with ${remote.label} whether this account may write this study's folder…` : !user.signedIn() ? `Study Setup is for those who may write this study's folder in ${remote.short}: sign in with an account that may.`
    : storeRoles?.failed ? `${remote.label} did not answer whether this account may write this study's folder. Reload the page to ask again.`
    : `Study Setup is for those who may write this study's folder in ${remote.short}, and this account may not.`;
  n.textContent = says; n.hidden = !says;
}
// Leave Study Setup… goes back to the study's own page once the sign-in has answered: a click may open one window, so a sign-in run out
// is renewed there
$("#open-setup").onclick = (e) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false;
  e.preventDefault();
  const go = () => location.assign(/** @type {HTMLAnchorElement} */ ($("#open-setup")).href);
  user.forRead().then(go, go);
};

// ---------- problems: a report of what went wrong (problem_report.js) ----------
logView({ $, log, page: "Study Setup", store: systems.names("short") });
problemReport({ $, calls, log, repo: REPO, page: "Study Setup", state: () => [
  ["Site version", VERSION],
  ["Study", studyLine(manifest, systems)],
] });

// ---------- the study's address, and the switcher ----------
// the site's own folder, which is the default study's address on the study page (req/shell/study/key-and-address)
const HOME = new URL("../", import.meta.url).pathname;
// the study the address names, null where it names none (req/setup/page)
const studyOf = (/** @type {Location} */ loc) => studyAt(loc, HOME);
const studyAddress = (/** @type {string} */ id) => (id === DEFAULT_STUDY ? HOME : addressAt(HOME, id));
// where the switcher takes this page: the other study's setup
const addressOf = (/** @type {string} */ id) => setupAddressOf(HOME, id);
const stages = stagePopup({ $, place, current: () => manifest, may: () => ({ manager: !!storeRoles?.manager, save: maySave(), manage: mayManage() }) });
const selector = studyMenu({ $, calls, signIn, systems, HOME, addressOf, goTo, current: () => manifest, storeUnasked: offlineNow, stageTag,
  stageHover: stages.hover, showStage: () => showStage($, /** @type {SetupStudy} */ (manifest)), stagePop: stages.pop, manages: true });
const requests = studyRequest({ $, systems, signIn });
const refused = refusedAddress({ systems, signIn });
const studiesAt = studyFinder({ systems, listed: () => selector.shipped(), signIn, calls });
// the study an address gives, the address naming it by its key from here on
/** @param {string} given @returns {Promise<FoundStudy>} */
async function find(given) {
  const found = await studiesAt.find(given);
  if (found.kind === "none") throw new Error(`no study "${given}"`);
  if (found.kind !== "ok") throw found.error;
  if (found.value.id !== given) history.replaceState(null, "", addressOf(found.value.id) + location.hash);
  return found.value;
}
// One study at a time: the one the address names. Switching pushes the new address and swaps the study in place; Back and Forward swap
// too. Swaps run one after another, each to wherever the address is by then.
let swapping = Promise.resolve();
/** @param {string} id */
function goTo(id) {
  /** @type {HTMLDetailsElement} */ ($("#study-menu")).open = false;
  if (studyOf(location) === id) return;
  history.pushState(null, "", addressOf(id));
  swap();
}
addEventListener("popstate", () => swap());
// again: the study on show too, come in anew
function swap(again = false) {
  swapping = swapping.then(async () => {
    const given = studyOf(location), was = manifest?.id;
    if (!given) return chooseStudy();
    if (given === was && !again) return;
    // a study that cannot be found does not come in, and the one on show stays, at its own address
    /** @type {string | FoundStudy} */
    let next = given;
    if (was) {
      try { next = await work.during(find(given), "the study found"); } catch (e) {
        history.replaceState(null, "", addressOf(was));
        return status("Error: " + (/** @type {Error} */ (e).message || e), true);
      }
      if (next.id === was && !again) return;
      // a page serves the studies of one storage system: one of another comes in on a page of its own (req/shell/drive/systems)
      if (!remote.opens(next)) return location.reload();
    }
    manifest = null; members.left(); $("#notice").hidden = true; $("#tip").hidden = true;
    try { await mountStudy(next, { asks: !was }); } catch (e) { return status("Error: " + (/** @type {Error} */ (e).message || e), true); }
    status(READY);
  });
}
// the network back: what is asked of the store, asked again
addEventListener(CONNECTION, (e) => {
  if (e.detail.online && manifest) queueMicrotask(() => { readRoles().then((r) => { storeRoles = r; showAccess(); }); selector.readMembers().then(selector.draw); });
});
// the study comes in, counted as the page's work until it is in
// What the open reads, asked at once on a device where this account opened the study before: the root's listing and the
// settings file beside the check whether it may open the study, and once it may, what that file names and the account's roles
// in the root; the walk of the data folders and the sharing check, which open only for a manager, ahead of the roles' answer
// only where the account managed the study last time. The open's own reads then take these answers (req/setup/open-reads)
/** @param {string} id @param {Promise<boolean>} allowed */
async function readAhead(id, allowed) {
  const manager = /** @type {StoreRoles | null} */ (user.learned("roles:" + id))?.manager === true;
  await Promise.all([place.settings({ summaries: true }).catch(() => null),
    allowed.then((yes) => (yes ? place.roles().settle("setup.roles-ahead", { ok: () => null, unknown: () => null }) : null)),
    ...(manager ? [dm.ahead(allowed), sharing.ahead(allowed)] : [])]);
}
// next: the study, or what an address gives for one; asks: whether the sign-in its store needs is asked for
/** @typedef {{ asks?: boolean }} Mounting */
/** @param {string | FoundStudy} next @param {Mounting} [how] */
const mountStudy = (next, how) => work.during((async () => mountNow(typeof next === "string" ? await find(next) : next, how))(), `study ${typeof next === "string" ? next : next.id} coming in`);
/**
 * @param {FoundStudy} found
 * @param {Mounting} [how]
 * @returns {Promise<void>}
 */
async function mountNow(found, { asks = true } = {}) {
  const { id } = found;
  coming = found; recoded = false;
  // whether a sign-in may open it where it is refused: not where its root holds no study to run
  const stranger = refused.unknownTo(found.root);
  let mayLater = !!stranger;
  // the study opened, or why it was not
  const opens = async () => {
    const o = await studiesAt.open(found);
    if (o.kind !== "ok") { mayLater &&= o.kind !== "unrunnable"; return notOpened(o); }
    manifest = /** @type {SetupStudy} */ (o.value);
    return null;
  };
  // one the site ships is whole without its root, so what its opening reads starts beside the question whether it may be opened
  if (found.shipped) await opens();
  storeRoles = null;
  // a study with a root reads its store as it comes in; one with none reads nothing until an image is asked for
  if (asks && found.root) storeUser.neededAtStart();
  // the study's settings and index files by the ids this device keeps for the account, beside the check whether it may open the
  // study; the reads below take them only where the root's listing and the settings file name the same
  // (req/shell/study/remembered-reads)
  const known = !!manifest && !!place.root() && user.signedIn() && !!user.token() && !offlineNow();
  if (known) {
    work.during(readKept({ signIn: user, study: id, root: /** @type {string} */ (place.root()), read: (f) => /** @type {(id: string) => Promise<void>} */ (place.reader.guess)(f) }), "the study's kept files read");
  }
  const refusal = selector.refusal(found);
  if (known && keepsFiles(user, id, /** @type {string} */ (place.root()))) work.during(readAhead(id, refusal.then((no) => !no)), "the study's open read ahead");
  const no = await refusal ?? (found.shipped ? null : await opens());
  if (no || !manifest) {
    const atSignIn = user.signedIn();
    manifest = null;
    if (stranger && mayLater) {
      // signed in while it was asked
      if (refused.signedIn(stranger)) return mountNow(found, { asks: false });
      refused.keep(stranger, addressOf(DEFAULT_STUDY));
    } else history.replaceState(null, "", addressOf(DEFAULT_STUDY));
    await mountNow(await find(DEFAULT_STUDY));
    return notice(no ?? "", { signOut: atSignIn });
  }
  data.mount(manifest);
  [storeRoles, manifest.stage] = await Promise.all([readRoles(), readStage()]);
  if (recoded) { manifest = null; return mountNow(found, { asks: false }); }
  data.stageChanged();
  selector.opened();
  document.title = `Study Setup · ${manifest.title}`; $("#title").textContent = manifest.title; selector.showIcon($("#title-icon"), manifest.code, manifest.icon); selector.markCurrent();
  // the study's article (req/shell/study/article)
  showArticle($, manifest);
  log.add("study.open", manifest.code);
  /** @type {HTMLLinkElement} */ ($("#favicon")).href = manifest.icon ? `../studies/${manifest.code}/${manifest.icon}` : new URL("../icon.svg", import.meta.url).href;
  showStage($, manifest);
  showAccess();
}

// ---------- what the page holds: the study's data, its sharing, stage, results and papers ----------
// what each part is told, in the order they were made: the user signed in or out, the page shown or not, a study in, its stage changed
/** @type {Part[]} */
const parts = [];
const data = {
  signedIn: () => parts.forEach((d) => d.signedIn?.()), open: (/** @type {boolean} */ on) => parts.forEach((d) => d.open?.(on)),
  mount: (/** @type {SetupStudy} */ m) => parts.forEach((d) => d.mount?.(m)), stageChanged: () => parts.forEach((d) => d.stageChanged?.()),
};
const attach = (/** @type {Part} */ d) => { parts.push(d); };
// a button's action, counted as the page's work from the press until it is done, the button held meanwhile
/** @type {Lent["working"]} */
function working(btn, action) {
  if (btn.classList.contains("working")) return;
  return work.during(holding(btn, action), `${btn.id ? "#" + btn.id : "." + btn.className.split(" ")[0]} at work`);
}
/**
 * @param {HTMLButtonElement} btn
 * @param {() => Promise<unknown>} action
 */
async function holding(btn, action) {
  // the keyboard on the button waits on its section's heading, never sent to a control elsewhere on the page
  const head = document.activeElement === btn ? /** @type {HTMLElement | null} */ (btn.closest(".set-card")?.querySelector(":scope > h3") ?? null) : null;
  head?.focus({ preventScroll: true });
  btn.classList.add("working"); btn.disabled = true;
  // whatever the page redraws meanwhile, the button stays held until the action is done
  const hold = new MutationObserver(() => { if (!btn.disabled) btn.disabled = true; });
  hold.observe(btn, { attributes: true, attributeFilter: ["disabled"] });
  try {
    await /** @type {Promise<void>} */ (new Promise((ok) => requestAnimationFrame(() => after(0, ok))));
    await action();
  } catch (e) { console.warn(e); } finally {
    hold.disconnect(); btn.classList.remove("working"); btn.disabled = false;
    if (head && document.activeElement === head) btn.focus({ preventScroll: true });
  }
}
/** @param {BufferSource} bytes */
async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// what the storage layer keeps on this device, as the study page has it (req/shell/drive/storage)
remote.device({ study: () => manifest?.id || "", spacing: () => manifest?.spacing?.um || null, channels: () => manifest?.channels || null, throttle: () => remote.wait.begin() });
/** @type {Lent} */
const lent = { $, systems, sizeText, still, status, failed, remote, account: user, place, calls, working, sha256, savedImage: (id) => remote.kept(id), stageAllows, throttle: () => remote.wait.begin(),
  // a folder's previews file, read as the study page reads it
  folderPreviews: (folder, f) => remote.previews(folder, f),
  settingsMoved: () => settingsMoved(),
  // the study's folders were changed on Sources: Images & Models lists them again; names the folders' names already read, by id
  foldersChanged: (names) => dm.foldersChanged(names),
  images: { tiffs: () => dm.tiffs(), stacks: () => dm.stacks(), onlyBy: (id) => dm.onlyBy(id), pick: (ids) => dm.pick(ids) },
  // the study page's address opening the study index's image of that SHA-256, with its common model where model is set
  // (req/setup/image); null for an image the index does not hold
  imageAddress: ({ sha }, { model = false } = {}) => (sha ? studyAddress(/** @type {SetupStudy} */ (manifest).id) + imageAddress.format({ sha, model }) : null) };

// the stage box, and what Study Setup does when Data Management has written the index or a folder of the rail was chosen
const sd = remote.writer(user), reader = place.reader;
/** @type {ReturnType<typeof setupStage> | null} */
let stage = null;
const setup = {
  // a folder chosen in the rail shows the Images & Models view
  viewChosen: () => rail.images(),
  // the study file's index or marks were written: what the stage box lists of them is read again
  indexed: () => stage?.stageChanged(),
  // the folders' previews were read, or made anew: what they know of the images is the settings' to use
  imagesRead: () => panels.view_defaults.imagesRead(),
  leave() {},
};
const dm = dataMode({ ...lent, setup, menus: menusIn, modeChanged() { $("#tip").hidden = true; }, relabel() {} });
// As members see it: the study page's Open Image dialog, over Setup (req/setup/images-models/as-members)
const members = membersView({ $, remote, readJSON, writeJSON, storeUser, manifest: () => manifest, offline: () => net.isOffline() });
// what was typed just before is saved first, so the dialog lists the study as the person left it
$("#images-members").onclick = async () => {
  const saving = dm.saving(), of = manifest;
  if (saving) await work.during(saving, "the images' saves before the members' list");
  if (of === manifest) members.open();
};
attach(dm);

// Study Setup's sharing (req/setup/sharing-check, req/setup/permissions): what the study's stage needs of its sharing in the store, and who holds
// which of the three shares
const sharing = sharingPanel(lent);
attach(sharing);

// the stage (req/setup/promote): promoted and moved back here, and once it is written the page's own stage follows, so that the data and
// the marks open or close at once and the sharing is checked against what the new stage needs
stage = setupStage({ $, reader, writer: sd, place, changed: (to) => setStage(to), moved: () => settingsMoved(), calls });
attach(stage);
// the results (req/setup/results): the locked models' numbers, read on a press
/**
 * @param {string} name
 * @param {string} text
 * @param {string} type
 */
const saveFile = (name, text, type) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  after(1000, () => URL.revokeObjectURL(a.href));
  calls.downloaded(name);
};
attach(setupResults({ $, reader, place, saveFile, calls }));
attach({ stageChanged() { sharing.recheck(); } });

// the study's papers (req/setup/literature), listed when their section is first seen
const literature = setupLiterature({ $, reader, place, calls, study: () => manifest?.code ?? null,
  summariesAt: new URL("../literature.json", import.meta.url), linkOf: (id) => remote.sharing.link("file", id) });

// the settings page's sections, by their data-panel, each drawn by its part
const panels = { study: studyPanel(lent), view_defaults: viewDefaultsPanel(lent), tagging: taggingPanel(lent), algorithm: algorithmPanel(lent),
  sources: sourcesPanel(lent), permissions: permissionsPanel(lent), article: articlePanel(lent), images: imagesPanel(lent),
  looks_view: looksPanel(lent, { section: "#model-view", part: "view", rows: "[data-looks=view]" }),
  looks_view2d: looksPanel(lent, { section: "#model-view-2d", part: "view2d", rows: "[data-looks=view2d]" }),
  looks_edit: looksPanel(lent, { section: "#model-edit", part: "edit", rows: "[data-looks=edit]" }),
  looks_areas: looksPanel(lent, { section: "#areas-looks", part: "areas", rows: "[data-looks=areas]" }),
  looks_cards: looksPanel(lent, { section: "#tagging", part: "cards", rows: "[data-looks=cards]" }) };
for (const p of Object.values(panels)) attach(p);
// the settings changed elsewhere since the page read them (req/shell/study/one-file): read afresh, and shown wherever the page shows them
async function settingsMoved() {
  const m = manifest;
  if (!m) return;
  const now = await readStage({ fresh: true });
  if (manifest !== m) return;
  if (recoded) return swap(true);
  const { study, view_defaults, tagging, article, looks_view, looks_view2d, looks_edit, looks_areas, looks_cards } = panels;
  for (const p of [study, view_defaults, tagging, article, looks_view, looks_view2d, looks_edit, looks_areas, looks_cards]) p.mount(m);
  document.title = `Study Setup · ${m.title}`; $("#title").textContent = m.title;
  showArticle($, m);
  setStage(now);
}

// the settings page's groups, named as the stages are; the last holds the two stages after Finalize & Analyze
/** @type {Record<string, string>} */
const GROUPS = { setup: NAME.Setup, develop: NAME.Develop, analyze: NAME.Analyze, review: `${NAME.Review} & ${NAME.Public}` };
for (const g of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("#setup-page .set-group"))) {
  /** @type {HTMLElement} */ (g.querySelector(".set-group-name")).textContent = GROUPS[/** @type {string} */ (g.dataset.stage)];
}
// the two views beside the rail, one shown at a time, each back where it was left, as is the page hidden and shown again
const views = { images: $("#images-view"), page: $("#setup-page") };
/** @type {Map<Element, number>} */
const scrolled = new Map();
const scrollers = (/** @type {HTMLElement} */ v) => [v, ...v.querySelectorAll("#images-rows")];
const keepScroll = (/** @type {HTMLElement} */ v) => { for (const e of scrollers(v)) scrolled.set(e, e.scrollTop); };
const backScroll = (/** @type {HTMLElement} */ v) => { for (const e of scrollers(v)) e.scrollTop = scrolled.get(e) ?? 0; };
/** @param {"images" | "page"} view */
function showView(view) {
  for (const [name, v] of Object.entries(views)) {
    if (name === view || v.hidden) continue;
    keepScroll(v);
    v.hidden = true;
  }
  const on = views[view];
  if (!on.hidden) return;
  on.hidden = false;
  backScroll(on);
  if (view === "page") rail.spy(); else dm.shown();
}

// What a section reads (the folders and sources, the papers, the algorithm, the tagging settings), read once per study in a visit, when
// the section first comes into view or is asked for: the one place that decides when a section reads.
/** @param {HTMLElement} scroller @param {(name: string) => void} read */
function sectionReads(scroller, read) {
  /** @type {Set<string>} */
  let done = new Set();
  const once = (/** @type {string | undefined} */ name) => { if (name && !done.has(name)) { done.add(name); read(name); } };
  // the sections the page shows now, any part of them
  function look() {
    if (scroller.hidden || scroller.closest("[hidden]")) return;
    const box = scroller.getBoundingClientRect();
    for (const c of /** @type {NodeListOf<HTMLElement>} */ (scroller.querySelectorAll(".set-card"))) {
      const r = c.getBoundingClientRect();
      if (r.bottom > box.top && r.top < box.bottom) once(c.dataset.panel);
    }
  }
  return {
    look,
    // a section asked for by the rail or an address
    asked: once,
    // a study in: every section reads again, once
    rearm() { done = new Set(); look(); },
  };
}
const reads = sectionReads(views.page, (name) => {
  if (name === "literature") work.during(literature.show(), "the study's papers");
  else panels[/** @type {keyof typeof panels} */ (name)]?.show(true);
});

// the rail (req/setup/aspects): Images & Models as the page opens, then the settings page's sections; Images & Models chosen lists
// every folder's images
const rail = sectionRail({ rail: $("#setup-rail"), scroller: views.page, still, onView: showView,
  onSection: (id) => reads.asked(/** @type {HTMLElement} */ ($(`#${id}`)).dataset.panel), onSeen: () => reads.look(), onLeft: () => status(READY) });
// an address naming a section opens the page there; one it does not know, Images & Models
let addressed = false;
const goToAddress = () => rail.go(decodeURIComponent(location.hash.slice(1)) || "images", { focus: false });
addEventListener("hashchange", goToAddress);
attach({ mount() { reads.rearm(); } });
// the page's own layout shows to those the store lets write the root
attach({ open(on) {
  const was = $("#setup").hidden;
  if (!on && !was) for (const v of Object.values(views)) if (!v.hidden) keepScroll(v);
  $("#setup").hidden = !on;
  if (on && was) for (const v of Object.values(views)) if (!v.hidden) backScroll(v);
  if (on && !addressed) { addressed = true; goToAddress(); }
} });

// ---------- the sign-in popup on opening the page (req/shell/account/welcome); the menu's Sign out has it asked again ----------
const welcomed = welcome({ dialog: /** @type {HTMLDialogElement} */ ($("#welcome-dlg")), account: signIn, avatar: $("#user-menu summary"), tip });
signInDialog({ dialog: /** @type {HTMLDialogElement} */ ($("#sign-in-dlg")), menu: /** @type {HTMLDetailsElement} */ ($("#user-menu")), account: signIn });
$("#sign-out").addEventListener("click", () => welcomed.forgot());
$("#user-menu").addEventListener("toggle", () => { if (/** @type {HTMLDetailsElement} */ ($("#user-menu")).open) closeTip("sign-in"); });
// for the page's tests, which drive it from outside
window.$ = $; window.shellForTests = { work, calls };

refused.back();
selector.load();
// with no study in the address, the switcher's list is open and nothing more (req/setup/page)
function chooseStudy() { $("#title").textContent = "Select Study"; /** @type {HTMLDetailsElement} */ ($("#study-menu")).open = true; status(READY); }
const named = studyOf(location);
if (named) mountStudy(named).then(() => status(READY)).catch((e) => status("Error: " + (/** @type {Error} */ (e).message || e), true));
else chooseStudy();
