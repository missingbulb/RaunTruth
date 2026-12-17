// Study Setup's Tagging settings (req/setup/settings/tagging): the areas per image, the ring colour and who marks an image's areas,
// kept in the settings file and drawn from what the page read of it, and a preview beside them drawing the grid of that many areas, one framed, and a ring in that colour, following either as it changes.
// Where the study sets neither, the controls and the preview show what a tagger gets: the whole field, and the page's own ring colour;
// where it says nothing of who marks the areas, its owners do.
"use strict";
import { COUNTS, countLabel } from "../../models/area_counts.js";
import { refusal, settingsWriter } from "../settings_rows.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */
/** @import { SettingsDoc, Truth, AreasBy } from "../../storage/study_root.js" */

const SVG = "http://www.w3.org/2000/svg";
// the preview's side, in its own units
const SIDE = 120;

/**
 * @param {Lent} lent
 * @returns {Panel}
 */
export function panel(lent) {
  const { $, stageAllows } = lent;
  const el = $('[data-panel="tagging"]');
  const write = settingsWriter(lent);
  /** @type {HTMLElement} */ (el.querySelector(".set-body")).replaceChildren(/** @type {HTMLTemplateElement} */ ($('template[data-panel-template="tagging"]')).content.cloneNode(true));
  const areas = /** @type {HTMLSelectElement} */ (el.querySelector("#set-areas")), ring = /** @type {HTMLInputElement} */ (el.querySelector("#set-ring"));
  const areasBy = /** @type {HTMLInputElement} */ (el.querySelector("#set-areas-by"));
  const preview = /** @type {SVGSVGElement} */ (el.querySelector(".tagging-preview")), cells = /** @type {SVGGElement} */ (preview.querySelector(".cells"));
  const framed = /** @type {SVGRectElement} */ (preview.querySelector(".framed")), circle = /** @type {SVGCircleElement} */ (preview.querySelector(".ring"));
  areas.append(...COUNTS.map((n) => Object.assign(document.createElement("option"), { value: String(n), textContent: countLabel(n) })));
  const say = refusal(/** @type {HTMLElement} */ (el.querySelector("#tagging-msg")));
  let /** @type {SetupStudy | null} */ manifest = null, /** @type {Partial<Truth>} */ truth = {}, saving = 0, /** @type {AreasBy} */ by = "owner";

  const editable = () => stageAllows("setup-data");
  // the ring's colour on the study page where the study sets none, as a colour input takes it
  function pagesRing() {
    const probe = document.createElement("span");
    probe.style.color = "var(--mark)"; el.append(probe);
    const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) || []).map(Number);
    probe.remove();
    return "#" + [r, g, b].map((v) => (v || 0).toString(16).padStart(2, "0")).join("");
  }
  // the grid of n × n areas, the first framed, and the ring in its colour at the framed area's middle
  function drawPreview() {
    const n = Math.max(1, +areas.value || 1), side = SIDE / n;
    const kept = [...cells.children];
    for (let k = 0; k < n * n; k++) {
      const r = /** @type {SVGRectElement} */ (kept[k] ?? cells.appendChild(document.createElementNS(SVG, "rect")));
      r.setAttribute("x", String((k % n) * side)); r.setAttribute("y", String(Math.floor(k / n) * side));
      r.setAttribute("width", String(side)); r.setAttribute("height", String(side));
    }
    for (const r of kept.slice(n * n)) r.remove();
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: side, height: side })) framed.setAttribute(k, String(v));
    circle.setAttribute("cx", String(side / 2)); circle.setAttribute("cy", String(side / 2)); circle.setAttribute("r", String(Math.min(side / 3, 12)));
    circle.style.stroke = ring.value;
  }
  // the settings the study holds now, as the settings file the page read of it says them; while a change is being saved, as made, the
  // page's read not yet holding it
  function draw() {
    if (!saving) truth = Object.fromEntries(Object.entries({ areas: manifest?.groundTruth?.areas ?? null, ring: manifest?.groundTruth?.ring ?? null }).filter(([, v]) => v != null));
    if (!saving) by = manifest?.areasBy ?? "owner";
    areas.value = String(truth.areas ?? 1);
    ring.value = truth.ring || pagesRing();
    areasBy.checked = by === "taggers";
    for (const i of [areas, ring, areasBy]) i.disabled = !editable();
    say.clear();
    drawPreview();
  }
  // a change is held as made from the moment it is asked for, so that the next one, asked for before it is saved, is made over it; one
  // that is not saved is drawn again as the file has it
  /** @param {SettingsDoc} changes @param {string} said */
  async function change(changes, said) {
    truth = changes.truth ?? truth;
    saving++;
    const saved = await write(changes, said).finally(() => { saving--; });
    if (!saved) draw();
    return saved;
  }
  areas.addEventListener("input", drawPreview);
  ring.addEventListener("input", drawPreview);
  areas.onchange = async () => {
    drawPreview();
    const n = +areas.value;
    if (await change({ truth: { ...truth, areas: n } }, "Saved the areas per image to the study.")) /** @type {SetupStudy} */ (manifest).groundTruth = { .../** @type {SetupStudy} */ (manifest).groundTruth, areas: n };
  };
  ring.onchange = async () => {
    drawPreview();
    const colour = ring.value;
    if (await change({ truth: { ...truth, ring: colour } }, "Saved the ring colour to the study.")) /** @type {SetupStudy} */ (manifest).groundTruth = { .../** @type {SetupStudy} */ (manifest).groundTruth, ring: colour };
  };
  areasBy.onchange = async () => {
    const now = areasBy.checked ? "taggers" : "owner";
    by = now;
    if (await change({ areas_by: now }, "Saved who marks the areas to the study.")) /** @type {SetupStudy} */ (manifest).areasBy = now;
  };
  drawPreview();

  return {
    el,
    mount(m) { manifest = m; draw(); },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show() {},
  };
}
