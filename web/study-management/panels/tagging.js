// Study Setup's Tagging settings (req/setup/settings/tagging): the areas per image, the ring colour and who marks an image's areas,
// kept in the settings file and drawn from what the page read of it, and a preview beside them drawing the grid of that many areas, one framed, and a ring in that colour, following either as it changes.
// The preview draws the study's own picture of an item ringed, where it has one, its area framed; else a ring alone.
// Where the study sets neither, the controls and the preview show what a tagger gets: the whole field, and the page's own ring colour;
// where it says nothing of who marks the areas, its owners do.
"use strict";
import { work } from "../../base/pending.js";
import { COUNTS, countLabel } from "../../models/area_counts.js";
import { refusal, settingsWriter } from "../settings_rows.js";
import { looksOf } from "../../formats/looks.js";
import layout from "../../storage/study_layout.json" with { type: "json" };
import { drawingsIn } from "../../shell/look_pictures.js";
import { paintLooks } from "./looks.js";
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
  const { $, stageAllows, calls } = lent;
  const el = $('[data-panel="tagging"]');
  const write = settingsWriter(lent);
  // redrawn whole: the panel's empty form, put in once as it is made
  /** @type {HTMLElement} */ (el.querySelector(".set-body")).replaceChildren(/** @type {HTMLTemplateElement} */ ($('template[data-panel-template="tagging"]')).content.cloneNode(true));
  const areas = /** @type {HTMLSelectElement} */ (el.querySelector("#set-areas")), ring = /** @type {HTMLInputElement} */ (el.querySelector("#set-ring"));
  const areasBy = /** @type {HTMLInputElement} */ (el.querySelector("#set-areas-by"));
  const preview = /** @type {SVGSVGElement} */ (el.querySelector(".tagging-preview")), cells = /** @type {SVGGElement} */ (preview.querySelector(".cells"));
  const framed = /** @type {SVGRectElement} */ (preview.querySelector(".framed")), circle = /** @type {SVGCircleElement} */ (preview.querySelector(".ring"));
  const picture = /** @type {SVGGElement} */ (preview.querySelector(".picture"));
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
  // the study's picture of an item ringed, filling the preview, and where in the preview its ring's middle falls; none where the
  // study has no picture
  /** @type {{ id: string | null, at: [number, number] | null }} */
  const ringed = { id: null, at: null };
  // only a study that takes ground truth has one
  const readPicture = work.counting("the study's picture read", async (/** @type {string} */ id, /** @type {boolean} */ takesTruth) => {
    ringed.id = id; ringed.at = null; picture.replaceChildren();
    if (!takesTruth) return;
    const r = await calls.during("site", "the study's picture of an item ringed", () => fetch(`../studies/${id}/${layout.ring}`)).catch(() => null);
    const text = r?.ok ? await r.text() : "";
    if (ringed.id !== id || !text) return;
    const svg = drawingsIn(text)[0], mark = svg?.querySelector(".ring");
    const box = svg?.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
    if (!svg || !mark || box?.length !== 4) return;
    const [x0, y0, w, h] = box, scale = Math.max(SIDE / w, SIDE / h);
    const at = /** @type {[number, number]} */ (["cx", "cy"].map((k, i) => (Number(mark.getAttribute(k)) - [x0, y0][i]) * scale + (SIDE - [w, h][i] * scale) / 2));
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: SIDE, height: SIDE, preserveAspectRatio: "xMidYMid slice" })) svg.setAttribute(k, String(v));
    // redrawn whole: another study's picture
    picture.replaceChildren(svg);
    ringed.at = at;
    drawPreview();
  });
  // the grid of n × n areas and the ring in its colour: over the study's picture, the area holding its ring framed; else the first
  // area framed and a ring at its middle
  function drawPreview() {
    const n = Math.max(1, +areas.value || 1), side = SIDE / n;
    preview.style.setProperty("--gt-ring", ring.value);
    const [ci, cj] = ringed.at ? ringed.at.map((v) => Math.min(n - 1, Math.max(0, Math.floor(v / side)))) : [0, 0];
    const kept = [...cells.children];
    for (let k = 0; k < n * n; k++) {
      const r = /** @type {SVGRectElement} */ (kept[k] ?? cells.appendChild(document.createElementNS(SVG, "rect")));
      r.setAttribute("x", String((k % n) * side)); r.setAttribute("y", String(Math.floor(k / n) * side));
      r.setAttribute("width", String(side)); r.setAttribute("height", String(side));
    }
    for (const r of kept.slice(n * n)) r.remove();
    for (const [k, v] of Object.entries({ x: ci * side, y: cj * side, width: side, height: side })) framed.setAttribute(k, String(v));
    circle.setAttribute("cx", String(side / 2)); circle.setAttribute("cy", String(side / 2)); circle.setAttribute("r", String(Math.min(side / 3, 12)));
    preview.classList.toggle("pictured", !!ringed.at);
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
    const seen = changes.truth ? { truth } : { areas_by: by };
    truth = changes.truth ?? truth; by = areasBy.checked ? "taggers" : "owner";
    saving++;
    const saved = await write(changes, said, seen).finally(() => { saving--; });
    if (!saved) draw();
    return saved;
  }
  areas.addEventListener("input", drawPreview);
  ring.addEventListener("input", drawPreview);
  areas.onchange = async () => {
    drawPreview();
    const n = +areas.value;
    if (await change({ truth: { ...truth, areas: n } }, "Saved the tiles per image to the study.")) /** @type {SetupStudy} */ (manifest).groundTruth = { .../** @type {SetupStudy} */ (manifest).groundTruth, areas: n };
  };
  ring.onchange = async () => {
    drawPreview();
    const colour = ring.value;
    if (await change({ truth: { ...truth, ring: colour } }, "Saved the ring colour to the study.")) /** @type {SetupStudy} */ (manifest).groundTruth = { .../** @type {SetupStudy} */ (manifest).groundTruth, ring: colour };
  };
  areasBy.onchange = async () => {
    const now = areasBy.checked ? "taggers" : "owner";
    if (await change({ areas_by: now }, "Saved who marks the areas to the study.")) /** @type {SetupStudy} */ (manifest).areasBy = now;
  };
  drawPreview();

  return {
    el,
    mount(m) {
      manifest = m;
      paintLooks(preview, looksOf(m.looks, m.looksSet));
      if (ringed.id !== m.code) readPicture(m.code, !!m.groundTruth?.actions);
      draw();
    },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show() {},
  };
}
