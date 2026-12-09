// Study Setup's Models panel (req/setup/settings/models): how many images have a model and how many a locked one, and the areas per
// image, the ring colour and each measure's label, the last three kept in the settings file.
"use strict";
import { COUNTS, countLabel } from "../../shared/area_counts.js";
import { modelName } from "../../shared/image_names.js";
import { lockedFile } from "../../shared/lock.js";
import { work } from "../../shared/pending.js";
import { row, refusal, settingsWriter } from "../settings_rows.js";

const NO_LABEL = "A measure needs a label.";
const UNKNOWN = "—";

export function panel(lent) {
  const { $, stageAllows, place, calls } = lent;
  const el = $('#setup-aspect > [data-panel="models"]');
  const write = settingsWriter(lent);
  const section = Object.assign(document.createElement("section"), { className: "set-section" });
  const value = () => Object.assign(document.createElement("span"), { className: "set-value", textContent: UNKNOWN });
  const modelled = value(), locked = value();
  const areas = Object.assign(document.createElement("select"), { id: "set-areas" });
  areas.append(...COUNTS.map((n) => Object.assign(document.createElement("option"), { value: String(n), textContent: countLabel(n) })));
  const ring = Object.assign(document.createElement("input"), { id: "set-ring", type: "color" });
  const measures = Object.assign(document.createElement("div"), { className: "set-measures" });
  const msg = Object.assign(document.createElement("p"), { className: "set-msg err", hidden: true, id: "models-msg" });
  msg.setAttribute("role", "alert");
  const say = refusal(msg);
  for (const i of [areas, ring]) i.dataset.needsNetwork = "";
  areas.dataset.logAs = "the areas per image"; ring.dataset.logAs = "the ring colour";
  section.append(row("Images with a model", modelled), row("Locked", locked), row("Areas per image", areas), row("Ring colour", ring), measures, msg);
  el.replaceChildren(section);
  let manifest = null, truth = {}, labels = {}, drawn = 0, counting = 0, uncounted = false;

  const editable = () => stageAllows("setup-data");
  // the settings the study holds now, as the file says them where it does
  async function draw() {
    const mine = ++drawn, s = await place.settings().catch(() => null);
    if (mine !== drawn) return;
    truth = Object.fromEntries(Object.entries({ areas: s?.truth?.areas ?? manifest?.groundTruth?.areas ?? null, ring: s?.truth?.ring ?? manifest?.groundTruth?.ring ?? null }).filter(([, v]) => v != null));
    labels = s?.measures ?? {};
    if (truth.areas != null) areas.value = String(truth.areas); else areas.selectedIndex = -1;
    if (truth.ring) ring.value = truth.ring;
    const list = (manifest?.results?.measures || []).filter((x) => x?.key);
    measures.replaceChildren(...list.map((x) => {
      const input = Object.assign(document.createElement("input"), { id: `set-measure-${x.key}`, type: "text", value: labels[x.key] ?? x.title ?? "", autocomplete: "off", spellcheck: false });
      input.dataset.needsNetwork = ""; input.dataset.logAs = `the label of ${x.key}`;
      input.onchange = () => relabel(x, input);
      return row(`Label of ${x.title ?? x.key}`, input);
    }));
    for (const i of [areas, ring, ...measures.querySelectorAll("input")]) i.disabled = !editable();
    say.clear();
  }
  // a change is held as made from the moment it is asked for, so that the next one, asked for before it is saved, is made over it; one
  // that is not saved is drawn again as the file has it
  async function change(changes, said) {
    truth = changes.truth ?? truth; labels = changes.measures ?? labels;
    const saved = await write(changes, said);
    if (!saved) draw();
    return saved;
  }
  areas.onchange = async () => {
    const n = +areas.value;
    if (await change({ truth: { ...truth, areas: n } }, "Saved the areas per image to the study.")) manifest.groundTruth = { ...manifest.groundTruth, areas: n };
  };
  ring.onchange = async () => {
    const colour = ring.value;
    if (await change({ truth: { ...truth, ring: colour } }, "Saved the ring colour to the study.")) manifest.groundTruth = { ...manifest.groundTruth, ring: colour };
  };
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
      const [index, s] = await calls.during("store", "the models", () => Promise.all([place.index(), place.settings()]));
      if (!index) return;
      const images = index.images ?? [];
      const folders = [...new Set(images.map((i) => i.folder))];
      const names = new Map(await calls.during("store", "the models", () => Promise.all(folders.map(async (f) => [f, new Set((await place.reader.all(f)).map((x) => x.name))]))));
      if (mine !== counting) return;
      modelled.textContent = `${images.filter((i) => names.get(i.folder)?.has(modelName(i.name))).length} of ${images.length}`;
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
