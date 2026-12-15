// Study Setup's Models panel (req/setup/settings/models): how many images have a model and how many a locked one, and the areas per
// image, the ring colour and each measure's label, the last three kept in the settings file.
"use strict";
import { COUNTS, countLabel } from "../../models/area_counts.js";
import { lockedFile } from "../../models/lock.js";
import { work } from "../../base/pending.js";
import { row, refusal, settingsWriter } from "../settings_rows.js";
import { entriesOf } from "../model_summary.js";
import { redraw } from "../../base/redrawn.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */
/** @import { SettingsDoc, Truth, Measures } from "../../storage/study_root.js" */
/** @import { StudyMeasure } from "../../study/study_contract.js" */
/** @import { SummaryFile } from "../model_summary.js" */

const NO_LABEL = "A measure needs a label.";
const UNKNOWN = "—";

/**
 * @param {Lent} lent
 * @returns {Panel}
 */
export function panel(lent) {
  const { $, stageAllows, place, calls } = lent;
  const el = $('#setup-aspect > [data-panel="models"]');
  const write = settingsWriter(lent);
  el.replaceChildren(/** @type {HTMLTemplateElement} */ ($('template[data-panel-template="models"]')).content.cloneNode(true));
  const [modelled, locked] = el.querySelectorAll(".set-value");
  modelled.textContent = locked.textContent = UNKNOWN;
  const areas = /** @type {HTMLSelectElement} */ (el.querySelector("#set-areas")), ring = /** @type {HTMLInputElement} */ (el.querySelector("#set-ring")), measures = /** @type {HTMLElement} */ (el.querySelector(".set-measures"));
  areas.append(...COUNTS.map((n) => Object.assign(document.createElement("option"), { value: String(n), textContent: countLabel(n) })));
  const say = refusal(/** @type {HTMLElement} */ (el.querySelector("#models-msg")));
  let /** @type {SetupStudy | null} */ manifest = null, /** @type {Partial<Truth>} */ truth = {}, /** @type {Measures} */ labels = {}, drawn = 0, counting = 0, uncounted = false, asked = 0, saving = 0;

  const editable = () => stageAllows("setup-data");
  // the settings the study holds now, as the file says them where it does; a change asked for since the file was read, or still being
  // saved, is drawn as made, the file read then not yet holding it
  async function draw() {
    const mine = ++drawn, seen = asked, s = await place.settings().catch(() => null);
    if (mine !== drawn) return;
    if (seen === asked && !saving) {
      truth = Object.fromEntries(Object.entries({ areas: s?.truth?.areas ?? manifest?.groundTruth?.areas ?? null, ring: s?.truth?.ring ?? manifest?.groundTruth?.ring ?? null }).filter(([, v]) => v != null));
      labels = s?.measures ?? {};
    }
    if (truth.areas != null) areas.value = String(truth.areas); else areas.selectedIndex = -1;
    if (truth.ring) ring.value = truth.ring;
    const list = (manifest?.results?.measures || []).filter((x) => x?.key);
    redraw(measures, ...list.map((x) => {
      const input = Object.assign(document.createElement("input"), { id: `set-measure-${x.key}`, type: "text", value: labels[x.key] ?? x.title ?? "", autocomplete: "off", spellcheck: false });
      input.dataset.needsNetwork = ""; input.dataset.logAs = `the label of ${x.key}`;
      // the field on the page, which a later draw may keep in place of this one
      input.onchange = (e) => relabel(x, /** @type {HTMLInputElement} */ (e.currentTarget));
      return row(`Label of ${x.title ?? x.key}`, input);
    }));
    for (const i of [areas, ring, ...measures.querySelectorAll("input")]) i.disabled = !editable();
    say.clear();
  }
  // a change is held as made from the moment it is asked for, so that the next one, asked for before it is saved, is made over it; one
  // that is not saved is drawn again as the file has it
  /** @param {SettingsDoc} changes @param {string} said */
  async function change(changes, said) {
    truth = changes.truth ?? truth; labels = changes.measures ?? labels;
    asked++; saving++;
    const saved = await write(changes, said).finally(() => { saving--; });
    if (!saved) draw();
    return saved;
  }
  areas.onchange = async () => {
    const n = +areas.value;
    if (await change({ truth: { ...truth, areas: n } }, "Saved the areas per image to the study.")) /** @type {SetupStudy} */ (manifest).groundTruth = { .../** @type {SetupStudy} */ (manifest).groundTruth, areas: n };
  };
  ring.onchange = async () => {
    const colour = ring.value;
    if (await change({ truth: { ...truth, ring: colour } }, "Saved the ring colour to the study.")) /** @type {SetupStudy} */ (manifest).groundTruth = { .../** @type {SetupStudy} */ (manifest).groundTruth, ring: colour };
  };
  /** @param {StudyMeasure} measure @param {HTMLInputElement} input */
  function relabel(measure, input) {
    const label = input.value.trim(), was = labels[measure.key] ?? measure.title ?? "";
    if (label === was) { input.value = was; return say.clear(input); }
    if (!label) { input.value = was; return say.refuse(input, NO_LABEL); }
    say.clear(input);
    return change({ measures: { ...labels, [measure.key]: label } }, `Saved the label of ${measure.title ?? measure.key} to the study.`);
  }

  // the two counts: images with a model, among the study's, and those whose model is locked
  const counted = work.counting("the models counted", async () => {
    const mine = ++counting;
    uncounted = false;
    try {
      const [index, s] = await calls.during("store", "the models", () => Promise.all([place.index(), place.settings({ summaries: true })]));
      if (!index || mine !== counting) return;
      const images = index.images ?? [];
      // an image has a model where its folder's model summary holds an entry for it
      const entries = new Map(Object.entries(s?.summaryData ?? {}).map(([folder, doc]) => [folder, entriesOf(/** @type {SummaryFile | null | undefined} */ (doc))]));
      modelled.textContent = `${images.filter((i) => entries.get(i.folder)?.[i.id]).length} of ${images.length}`;
      locked.textContent = String(images.filter((i) => i.sha && lockedFile(s?.marks?.[i.sha])).length);
    } catch (e) { console.warn("the models were not counted:", e); }
  });
  return {
    el,
    mount(m) { manifest = m; uncounted = true; modelled.textContent = locked.textContent = UNKNOWN; },
    open() {},
    // read only once chosen: a sign-in run out is renewed in a person's click, never by a read the page makes unasked
    stageChanged() { if (manifest && !el.hidden) { draw(); if (uncounted) counted(); } },
    show(on) { el.hidden = !on; if (on && manifest) { draw(); counted(); } },
  };
}
