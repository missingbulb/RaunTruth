// The study's stage on both pages (req/shell/study/stage): read from the study file, its tag in the switcher, and the stages popping up
// beside the switcher while a tag is hovered (shell/study/stage-popup). What it measures and the actions it lists are the stage table's
// (stages.js); the page hands it the study on show and what this user may do there.
"use strict";
import { STAGES, NAME, LIGHT, WHAT, NEXT, stageOf, gates, lines } from "./stages.js";
import { hiddenImage } from "../formats/tags.js";
import { marksOf } from "../models/truth_folders.js";
import { lockedFile } from "../models/lock.js";
import { popup, closesOnLeave } from "../base/placement.js";
import { redraw } from "../base/redrawn.js";
import { html, setHTML } from "../base/dom.js";
import { keepFiles } from "./remembered_files.js";
import { answersAnyone } from "../storage/store_facts.js";
import { lookSetOf } from "../formats/looks.js";
/** @import { Stage, GateFacts } from "./stages.js" */
/** @import { Query } from "./page.js" */
/** @import { StoreUser } from "./account.js" */
/** @import { Store } from "../storage/storage.js" */
/** @import { studyPlace, Truth, AreasBy } from "../storage/study_root.js" */
/** @import { StudyChannel } from "../formats/channels.js" */
/** @import { DeclaredLook, LookSet } from "../formats/looks.js" */

// what of the study on show (its study.json) this module reads, and the settings its study file puts on it
/** @typedef {{ id: string, root?: string, stage?: Stage | null, title?: string, description?: string, article?: string, showArticle?: boolean, channels?: StudyChannel[], groundTruth?: Partial<Truth>, results?: { measures?: { key?: string, title?: string }[] }, spacing?: unknown, areasBy?: AreasBy | null, looks?: readonly DeclaredLook[], looksSet?: LookSet }} ShownStudy */
// the settings a study file holds, as the account keeps them while the store is out of reach; null where it holds none
/** @typedef {{ title: string | null, description: string | null, article: string | null, showArticle?: boolean, channels: StudyChannel[] | null, truth: Truth, looks?: LookSet, stage?: string | null }} KeptSettings */
/** @typedef {ReturnType<typeof studyPlace>} StudyPlace */

// what study.json says of the settings the study file holds (req/shell/study/settings): where the file names none of them, the
// page selects these, and the next ordinary write of the file carries them
/** @typedef {KeptSettings & { measures: Record<string, string>, areas_by: AreasBy }} StartedSettings */
/** @type {WeakMap<ShownStudy, StartedSettings>} */
const asStarted = new WeakMap();
/** @param {ShownStudy} m */
const settingsOf = (m) => {
  if (!asStarted.has(m)) {
    asStarted.set(m, { title: m.title ?? null, stage: m.stage ?? null, description: m.description ?? null, article: m.article ?? null, channels: m.channels ?? null,
      truth: { areas: m.groundTruth?.areas ?? null, ring: m.groundTruth?.ring ?? null },
      measures: Object.fromEntries((m.results?.measures ?? []).filter((x) => x?.key && x?.title).map((x) => [x.key, x.title])),
      // every study's owners alone marked its areas before the setting was there
      areas_by: "owner" });
  }
  return /** @type {StartedSettings} */ (asStarted.get(m));
};

// The study on show drawn by what its study file says (req/shell/study/settings): its name, description, article, channels and
// the ground truth's areas and ring colour overlay what its study.json holds; a key the file lacks leaves the study.json's. A
// description or an article the file holds as empty is one the owner took out, so it is none; a name is never empty.
/**
 * @param {ShownStudy} manifest
 * @param {Partial<KeptSettings> | null | undefined} file
 */
export function applySettings(manifest, file) {
  if (!file) return;
  if (typeof file.title === "string" && file.title) manifest.title = file.title;
  for (const k of /** @type {const} */ (["description", "article"])) if (typeof file[k] === "string") manifest[k] = file[k];
  if (typeof file.showArticle === "boolean") manifest.showArticle = file.showArticle;
  if (Array.isArray(file.channels) && file.channels.length) manifest.channels = file.channels;
  const truth = /** @type {Partial<Truth>} */ (file.truth ?? {});
  // what the owner changed of the study's looks (req/setup/settings/looks); a file saying none of them leaves every look its default
  manifest.looksSet = lookSetOf(file.looks);
  if (truth.areas != null || truth.ring != null) {
    manifest.groundTruth = { ...manifest.groundTruth, ...(truth.areas != null ? { areas: truth.areas } : {}), ...(truth.ring != null ? { ring: truth.ring } : {}) };
  }
}
/**
 * @param {Partial<KeptSettings>} file
 * @returns {KeptSettings}
 */
const kept = (file) => ({ title: file.title ?? null, description: file.description ?? null, article: file.article ?? null, showArticle: file.showArticle ?? false,
  channels: file.channels ?? null, truth: { areas: file.truth?.areas ?? null, ring: file.truth?.ring ?? null }, looks: lookSetOf(file.looks) });

// the study's stage from what its study file says, {stage}, as readStage gives it; a study with no root, outside the stages,
// keeps what its study.json names, none
/**
 * @param {Pick<ShownStudy, "root" | "stage"> | null} manifest
 * @param {{ stage?: unknown } | null} file
 * @returns {Stage | null}
 */
export const stageFrom = (manifest, file) => (!manifest?.root ? manifest?.stage ?? null : stageOf(file, manifest));

// the stage read from the study file: from the minute's copy, or fresh; the one the account last read stands in while the store
// does not answer. A visitor who never signs in reads
// it too, by the site's key, since the file is shared by link. A study with no root keeps the stage its study.json names. offline(): whether the store is out of
// reach, so not asked. onSettings(id, doc): told of what the file itself says as it is read, null where the root holds none. The settings the file holds are put on the manifest too, as the account last read them while the store is out
// of reach.
/**
 * @param {{ manifest: ShownStudy | null, remote: Pick<Store, "ready" | "facts">, signIn: StoreUser, place: StudyPlace, offline: () => boolean, fresh?: boolean, onSettings?: (id: string, doc: unknown) => void }} reading
 * @returns {Promise<Stage | null>}
 */
export async function readStage({ manifest, remote, signIn, place, offline, fresh = false, onSettings = () => {} }) {
  if (!manifest?.root) return stageFrom(manifest, null);
  const name = "stage:" + manifest.id, settings = "settings:" + manifest.id;
  let file = null;
  if (remote.ready && (signIn.signedIn() ? signIn.token() : answersAnyone(remote)) && place.root() && !offline()) {
    try {
      file = await place.settings({ fresh, fallback: settingsOf(manifest) });
      if (file) onSettings(manifest.id, file.doc);
      if (file && STAGES.includes(file.stage) && signIn.signedIn()) signIn.learn(name, file.stage);
      if (file && signIn.signedIn()) signIn.learn(settings, kept(file));
      // the ids it was read from, for the next visit to read at once (req/shell/study/remembered-reads)
      if (file && signIn.signedIn()) keepFiles(signIn, manifest.id, file);
      // the z-step the study states (req/setup/z-step), for a stack whose file does not record it
      if (file) manifest.spacing = file.spacing;
      // who marks an image's areas (req/shell/data/annotations)
      if (file) manifest.areasBy = file.areasBy;
    } catch (e) { if (!/** @type {{ noAccess?: boolean } | undefined} */ (e)?.noAccess) console.warn("the study's stage was not read:", e); }
  }
  applySettings(manifest, file ?? /** @type {KeptSettings | null} */ (signIn.learned(settings)));
  const last = signIn.learned(name);
  return stageOf(file || (STAGES.includes(last) ? { stage: last } : null), manifest);
}

// a study's stage in the switcher: a small label bordered in the stage's colour; a study with none leaves it empty
/**
 * @param {HTMLElement} tag
 * @param {string | null | undefined} stage
 */
export function stageTag(tag, stage) {
  const name = NAME[/** @type {Stage} */ (stage)] || "";
  if (tag.textContent !== name) tag.textContent = name;
  tag.dataset.stage = stage || ""; tag.dataset.light = LIGHT[/** @type {Stage} */ (stage)] || "";
}

// the page's stage drawn: on the page's root, on the study's tag in the switcher, and in whether the header shows the article
/**
 * @param {Query} $
 * @param {Pick<ShownStudy, "id" | "stage" | "article" | "showArticle">} manifest
 */
export function showStage($, manifest) {
  if (manifest.stage) document.documentElement.dataset.stage = manifest.stage; else delete document.documentElement.dataset.stage;
  const tag = $(`#study-list a[data-id="${CSS.escape(manifest.id)}"] .stage-tag`);
  if (tag) stageTag(tag, manifest.stage);
  showArticle($, manifest);
}

// the header's Article link (req/shell/study/article): shown from Public, or before it where the owner asked for it
/**
 * @param {Query} $
 * @param {Pick<ShownStudy, "stage" | "article" | "showArticle">} manifest
 */
export function showArticle($, manifest) {
  const link = /** @type {HTMLAnchorElement} */ ($("#article-link")), safe = /^https:\/\//i.test(manifest.article ?? "");
  const shown = safe && (manifest.stage === "Public" || manifest.showArticle === true);
  link.hidden = !shown;
  if (shown) link.href = /** @type {string} */ (manifest.article); else link.removeAttribute("href");
}

// The stages, the given one highlighted and those before it crossed out, with what moves a study on from it; for the study on show also
// what the page measures of the gate and a line for each action open to this user. current(): the study on show; may(): {manager, save,
// manage}, what the store lets this user do in it.
/**
 * @param {{ $: Query, place: Pick<StudyPlace, "settings">, current: () => Pick<ShownStudy, "id" | "stage"> | null, may: () => { manager: boolean, save: boolean, manage: boolean } }} deps
 */
export function stagePopup({ $, place, current, may }) {
  const pop = $("#stage-pop"), close = closesOnLeave(pop, () => pop.matches(":hover"));
  const at = popup(pop, { side: "right", gap: 8 });
  /**
   * @param {Stage} stage
   * @param {string} id
   */
  function fill(stage, id) {
    const now = STAGES.indexOf(stage);
    redraw($("#stage-list"), ...STAGES.map((name, k) => {
      const li = document.createElement("li"); li.className = k < now ? "past" : k === now ? "now" : "";
      setHTML(li, html`<span class="dot" data-light="${LIGHT[name]}"></span><span class="name">${NAME[name]}</span><span class="what">${WHAT[name]}</span>`);
      return li;
    }));
    $("#stage-next").textContent = NEXT[stage] || "";
    $("#stage-gates").replaceChildren(); $("#stage-actions").replaceChildren();
    if (current()?.id === id) fillLines(stage, id);
  }
  // what the page measures of the study's gate: how many images its index lists for this user, and how many of them have a locked
  // model; null where the study file or its index cannot be read
  /** @returns {Promise<GateFacts | null>} */
  async function facts() {
    try {
      const s = await place.settings();
      if (!s?.index) return null;
      const images = s.index.images.filter((im) => may().manager || !hiddenImage(im, s.hide));
      return { images: images.length, locked: images.filter((im) => !!lockedFile(marksOf(s.marks, im.sha))).length };
    } catch (e) { console.warn("the study's gate was not measured:", e); return null; }
  }
  /**
   * @param {Stage} stage
   * @param {string} id
   */
  async function fillLines(stage, id) {
    const f = await facts();
    if (current()?.id !== id || /** @type {Pick<ShownStudy, "id" | "stage">} */ (current()).stage !== stage) return;
    /**
     * @param {string} text
     * @param {string} [action]
     */
    const item = (text, action) => {
      const li = Object.assign(document.createElement("li"), { textContent: text });
      if (action) li.dataset.action = action;
      return li;
    };
    const { save, manage } = may();
    redraw($("#stage-gates"), ...gates(stage, f).map((t) => item(t)));
    redraw($("#stage-actions"), ...lines(stage, { save, manage }, f).map(([action, text]) => item(text, action)));
  }
  // the stages pop up beside the switcher while a study's stage label is hovered, about that study
  /** @param {HTMLElement} tag */
  function hover(tag) {
    tag.addEventListener("mouseenter", () => {
      if (!tag.dataset.stage) return;
      close.stay();
      fill(/** @type {Stage} */ (tag.dataset.stage), /** @type {string} */ (/** @type {HTMLAnchorElement} */ (tag.closest("a")).dataset.id));
      const menu = $("#study-menu .pop").getBoundingClientRect(), row = /** @type {HTMLAnchorElement} */ (tag.closest("a")).getBoundingClientRect();
      if (!pop.matches(":popover-open")) pop.showPopover();
      at.at({ left: menu.left, right: menu.right, top: row.top - 12, bottom: row.bottom });
    });
    tag.addEventListener("mouseleave", close.leave);
  }
  pop.addEventListener("mouseenter", close.stay);
  pop.addEventListener("mouseleave", close.leave);
  return { hover, pop };
}
