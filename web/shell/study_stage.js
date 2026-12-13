// The study's stage on both pages (req/shell/study/stage): read from the study file, its tag in the switcher, and the stages popping up
// beside the switcher while a tag is hovered (shell/study/stage-popup). What it measures and the actions it lists are the stage table's
// (stages.js); the page hands it the study on show and what this user may do there.
"use strict";
import { STAGES, NAME, LIGHT, WHAT, NEXT, stageOf, gates, lines } from "./stages.js";
import { isHidden } from "../formats/tags.js";
import { marksOf } from "../models/truth_folders.js";
import { lockedFile } from "../models/lock.js";
import { popup, closesOnLeave } from "../base/placement.js";

// what study.json says of the settings the study file holds (req/shell/study/settings): where the file names none of them, the
// page selects these, and the next ordinary write of the file carries them
const asStarted = new WeakMap();
const settingsOf = (m) => {
  if (!asStarted.has(m)) {
    asStarted.set(m, { title: m.title ?? null, stage: m.stage ?? null, description: m.description ?? null, article: m.article ?? null, channels: m.channels ?? null,
      truth: { areas: m.groundTruth?.areas ?? null, ring: m.groundTruth?.ring ?? null },
      measures: Object.fromEntries((m.results?.measures ?? []).filter((x) => x?.key && x?.title).map((x) => [x.key, x.title])) });
  }
  return asStarted.get(m);
};

// The study on show drawn by what its study file says (req/shell/study/settings): its name, description, article, channels and
// the ground truth's areas and ring colour overlay what its study.json holds; a key the file lacks leaves the study.json's. A
// description or an article the file holds as empty is one the owner took out, so it is none; a name is never empty.
export function applySettings(manifest, file) {
  if (!file) return;
  if (typeof file.title === "string" && file.title) manifest.title = file.title;
  for (const k of ["description", "article"]) if (typeof file[k] === "string") manifest[k] = file[k];
  if (Array.isArray(file.channels) && file.channels.length) manifest.channels = file.channels;
  const truth = file.truth ?? {};
  if (truth.areas != null || truth.ring != null) {
    manifest.groundTruth = { ...manifest.groundTruth, ...(truth.areas != null ? { areas: truth.areas } : {}), ...(truth.ring != null ? { ring: truth.ring } : {}) };
  }
}
const kept = (file) => ({ title: file.title ?? null, description: file.description ?? null, article: file.article ?? null,
  channels: file.channels ?? null, truth: { areas: file.truth?.areas ?? null, ring: file.truth?.ring ?? null } });

// the stage read from the study file, which the study.json's stage stands in for where the file names none or cannot be read: from the
// minute's copy, or fresh; the one the account last read stands in while the store does not answer. A visitor who never signs in reads
// it too, by the site's key, since the file is shared by link. A study with no stage keeps none. offline(): whether the store is out of
// reach, so not asked. onSettings(id, doc): told of what the file itself says as it is read, null where the root holds none. The settings the file holds are put on the manifest too, as the account last read them while the store is out
// of reach.
export async function readStage({ manifest, remote, signIn, place, offline, fresh = false, onSettings = () => {} }) {
  if (!manifest || manifest.stage == null) return manifest?.stage ?? null;
  const name = "stage:" + manifest.id, settings = "settings:" + manifest.id;
  let file = null;
  if (remote.ready && (!signIn.signedIn() || signIn.token()) && place.root() && !offline()) {
    try {
      file = await place.settings({ fresh, fallback: settingsOf(manifest) });
      if (file) onSettings(manifest.id, file.doc);
      if (file && STAGES.includes(file.stage) && signIn.signedIn()) signIn.learn(name, file.stage);
      if (file && signIn.signedIn()) signIn.learn(settings, kept(file));
      // the z-step the study states (req/setup/z-step), for a stack whose file does not record it
      if (file) manifest.spacing = file.spacing;
    } catch (e) { if (!e?.noAccess) console.warn("the study's stage was not read:", e); }
  }
  applySettings(manifest, file ?? signIn.learned(settings));
  const last = signIn.learned(name);
  return stageOf(file || (STAGES.includes(last) ? { stage: last } : null), manifest);
}

// a study's stage in the switcher: a small label bordered in the stage's colour; a study with none leaves it empty
export function stageTag(tag, stage) {
  tag.textContent = NAME[stage] || ""; tag.dataset.stage = stage || ""; tag.dataset.light = LIGHT[stage] || "";
}

// the page's stage drawn: on the page's root, and on the study's tag in the switcher
export function showStage($, manifest) {
  if (manifest.stage) document.documentElement.dataset.stage = manifest.stage; else delete document.documentElement.dataset.stage;
  const tag = $(`#study-list a[data-id="${manifest.id}"] .stage-tag`);
  if (tag) stageTag(tag, manifest.stage);
}

// The stages, the given one highlighted and those before it crossed out, with what moves a study on from it; for the study on show also
// what the page measures of the gate and a line for each action open to this user. current(): the study on show; may(): {manager, save,
// manage}, what the store lets this user do in it.
export function stagePopup({ $, esc, place, current, may }) {
  const pop = $("#stage-pop"), close = closesOnLeave(pop, () => pop.matches(":hover"));
  const at = popup(pop, { side: "right", gap: 8 });
  function fill(stage, id) {
    const now = STAGES.indexOf(stage);
    $("#stage-list").replaceChildren(...STAGES.map((name, k) => {
      const li = document.createElement("li"); li.className = k < now ? "past" : k === now ? "now" : "";
      li.innerHTML = `<span class="dot" data-light="${LIGHT[name]}"></span><span class="name">${esc(NAME[name])}</span><span class="what">${esc(WHAT[name])}</span>`;
      return li;
    }));
    $("#stage-next").textContent = NEXT[stage] || "";
    $("#stage-gates").replaceChildren(); $("#stage-actions").replaceChildren();
    if (current()?.id === id) fillLines(stage, id);
  }
  // what the page measures of the study's gate: how many images its index lists for this user, and how many of them have a locked
  // model; null where the study file or its index cannot be read
  async function facts() {
    try {
      const s = await place.settings();
      if (!s?.index) return null;
      const images = s.index.images.filter((im) => may().manager || !isHidden(im.tags || [], s.hide));
      return { images: images.length, locked: images.filter((im) => !!lockedFile(marksOf(s.marks, im.sha))).length };
    } catch (e) { console.warn("the study's gate was not measured:", e); return null; }
  }
  async function fillLines(stage, id) {
    const f = await facts();
    if (current()?.id !== id || current().stage !== stage) return;
    const item = (text, action) => {
      const li = Object.assign(document.createElement("li"), { textContent: text });
      if (action) li.dataset.action = action;
      return li;
    };
    const { save, manage } = may();
    $("#stage-gates").replaceChildren(...gates(stage, f).map((t) => item(t)));
    $("#stage-actions").replaceChildren(...lines(stage, { save, manage }, f).map(([action, text]) => item(text, action)));
  }
  // the stages pop up beside the switcher while a study's stage label is hovered, about that study
  function hover(tag) {
    tag.addEventListener("mouseenter", () => {
      if (!tag.dataset.stage) return;
      close.stay();
      fill(tag.dataset.stage, tag.closest("a").dataset.id);
      const menu = $("#study-menu .pop").getBoundingClientRect(), row = tag.closest("a").getBoundingClientRect();
      if (!pop.matches(":popover-open")) pop.showPopover();
      at.at({ left: menu.left, right: menu.right, top: row.top - 12, bottom: row.bottom });
    });
    tag.addEventListener("mouseleave", close.leave);
  }
  pop.addEventListener("mouseenter", close.stay);
  pop.addEventListener("mouseleave", close.leave);
  return { hover, pop };
}
