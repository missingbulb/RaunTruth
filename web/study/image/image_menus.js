// The image toolbar's menu (req/shell/image/toolbar): Model, the shell's, holding the controls a study declares as data in
// its study.json (`modelMenu`), after the walk's frame, there while the study tags areas. The views are the keys
// legend's, so there is no Show menu. The Model menu shows while it holds a control. Each control keeps the id its key
// names, which the study's code listens on.
"use strict";
import { el } from "../../base/dom.js";
import { redraw } from "../../base/redrawn.js";
import { addTips } from "../../base/tips.js";
import { drawingsIn } from "../../sandbox/look_pictures.js";
/** @import { MenuControl } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */

// the walk's frame (req/shell/ground-truth/area-map)
/** @type {MenuControl} */
const FRAME = { kind: "toggle", key: "show-gt-frame", label: "Frame the tile", on: true, title: "The tile you are working on, framed" };

// one declared control, as the menu draws it
/**
 * @param {MenuControl} x
 * @returns {HTMLElement}
 */
function control(x) {
  if (x.kind === "group") {
    const g = el("div", { className: x.layout === "column" ? "col" : "opt" }, ...x.items.map(control));
    if (x.id) g.id = x.id;
    if (x.title) g.dataset.help = x.title;
    g.hidden = !!x.hidden;
    if (x.when) g.dataset.when = JSON.stringify(x.when);
    return g;
  }
  if (x.kind === "choice") {
    const g = el("div", { className: "seg", id: x.key, role: "group" });
    g.setAttribute("aria-label", x.label || x.key);
    if (x.title) g.dataset.help = x.title;
    for (const o of x.options) {
      const b = el("button", { type: "button", textContent: o.label, disabled: !!x.disabled });
      b.dataset.v = o.value; b.dataset.log = `${x.key}.${o.value}`; b.setAttribute("aria-pressed", String(o.value === x.value));
      if (o.title) b.dataset.help = o.title;
      g.append(b);
    }
    return g;
  }
  const input = el("input", { id: x.key, disabled: !!x.disabled });
  if (x.title) input.dataset.help = x.title;
  if (x.kind === "toggle") { input.type = "checkbox"; input.checked = !!x.on; }
  else if (x.kind === "colour") { input.type = "color"; if (x.value) input.value = x.value; }
  else if (x.kind === "range") {
    input.type = "range";
    for (const k of /** @type {const} */ (["min", "max", "step"])) if (x[k] != null) input[k] = String(x[k]);
    if (x.value != null) input.value = String(x.value);
    if (x.unit) input.dataset.unit = x.unit;
  }
  if (!x.label) return input;
  const label = el("label", {}, ...(x.kind === "toggle" ? [input, " " + x.label] : [x.label + " ", input]));
  if (x.title) label.dataset.help = x.title;
  if (x.kind === "range" && x.readout) label.append(" ", el("output", { id: `${x.key}-o` }));
  return label;
}

// The Model menu filled for the study on show: model, its declared controls, every one drawn once; annotating: whether
// the person annotates rather than views, for a control the study shows in one of the two alone, which mode(annotating)
// follows as the mode changes; framing(on): whether the study tags areas now, the walk's frame there while it does;
// picture: the study's view pictures, as the site serves the file, whose first is drawn at the menu's top while viewing,
// each of its elements a toggle governs shown as the toggle is (req/shell/image/model-preview); modelled(on): whether an
// analysis is under way on the image, or a model shown on it, without which there is no menu; toggles(): each toggle's
// key, on or not, the same object until one is turned; choices(): what each row of choices and each slider is at, by key,
// so too. A group that waits on a choice shows while it is one it names, and a slider's readout follows it. A toggle is remembered for its study (keep), and turned(): told of
// each turn
/**
 * @typedef {{ [key: string]: boolean }} Toggles
 * @typedef {{ [key: string]: string | number }} Choices
 * @param {Query} $
 * @param {object} deps
 * @param {{ read(study: string): Toggles, write(study: string, on: Toggles): void }} deps.keep
 * @param {() => void} deps.turned
 */
export function imageMenus($, { keep, turned }) {
  let annotating = false, framing = false, modelled = false, drawn = 0;
  const frame = () => /** @type {HTMLElement | null} */ ($("#model-pop").querySelector(":scope > [data-frame]"));
  const preview = () => /** @type {HTMLElement | null} */ ($("#model-pop").querySelector(":scope > .model-preview"));
  // each element of the picture the toggles govern, shown while all of them are on, or while one is off where it is drawn
  // only then
  function sync() {
    const pic = preview();
    if (!pic) return;
    for (const e of /** @type {NodeListOf<SVGElement>} */ (pic.querySelectorAll("[data-control], [data-off]"))) {
      const ticked = (/** @type {string} */ key) => /** @type {HTMLInputElement | null} */ ($("#model-pop").querySelector(`#${CSS.escape(key)}`))?.checked ?? true;
      const shown = e.dataset.control ? e.dataset.control.split(" ").every(ticked) : !ticked(/** @type {string} */ (e.dataset.off));
      e.toggleAttribute("hidden", !shown);
    }
  }
  let study = "", toggles = /** @type {Readonly<Toggles>} */ (Object.freeze({})), choices = /** @type {Readonly<Choices>} */ (Object.freeze({}));
  const all = (/** @type {string} */ sel) => /** @type {HTMLElement[]} */ ([...$("#model-pop").querySelectorAll(sel)]);
  function chosen() {
    const sliders = /** @type {HTMLInputElement[]} */ (all('input[type="range"]'));
    for (const s of sliders) { const out = s.parentElement?.querySelector("output"); if (out && s.dataset.unit) out.value = s.value + s.dataset.unit; }
    choices = Object.freeze(Object.fromEntries([...all(".seg").map((g) => [g.id, /** @type {HTMLElement | null} */ (g.querySelector('[aria-pressed="true"]'))?.dataset.v ?? ""]), ...sliders.map((s) => [s.id, +s.value])]));
    for (const g of all("[data-when]")) g.hidden = !Object.entries(JSON.parse(/** @type {string} */ (g.dataset.when))).every(([key, values]) => values.includes(choices[key]));
  }
  $("#model-pop").addEventListener("click", (e) => {
    const b = /** @type {Element} */ (e.target).closest(".seg > button");
    if (!b) return;
    for (const o of /** @type {Element} */ (b.parentElement).children) o.setAttribute("aria-pressed", String(o === b));
    chosen(); turned();
  });
  $("#model-pop").addEventListener("input", (e) => { if (/** @type {HTMLInputElement} */ (e.target).type === "range") { chosen(); turned(); } });
  const boxes = () => /** @type {HTMLInputElement[]} */ ([...$("#model-pop").querySelectorAll('input[type="checkbox"]')]);
  const read = () => { toggles = Object.freeze(Object.fromEntries(boxes().map((b) => [b.id, b.checked]))); };
  $("#model-pop").addEventListener("change", (e) => {
    sync();
    const box = /** @type {HTMLInputElement} */ (e.target);
    if (box.type !== "checkbox") return;
    keep.write(study, { ...keep.read(study), [box.id]: box.checked });
    read(); turned();
  });
  $("#model").addEventListener("toggle", sync);
  const api = {
    /** @param {{ study: string, model?: readonly MenuControl[], annotating?: boolean, picture?: Promise<string | null> }} opts */
    draw({ study: of, model = [], annotating: a = false, picture }) {
      const f = control(FRAME);
      f.dataset.frame = "";
      redraw($("#model-pop"), f, ...model.map((x) => { const c = control(x); if (x.shows) c.dataset.shows = x.shows; return c; }));
      study = of;
      const kept = keep.read(study);
      for (const b of boxes()) if (typeof kept[b.id] === "boolean") b.checked = kept[b.id];
      read(); chosen();
      api.mode(a);
      const mine = ++drawn;
      picture?.then((text) => {
        if (mine !== drawn || !text) return;
        const svg = drawingsIn(text)[0];
        if (!svg) return;
        const pic = el("div", { className: "model-preview" });
        pic.setAttribute("aria-hidden", "true");
        pic.dataset.shows = "viewing";
        svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
        pic.append(svg);
        $("#model-pop").prepend(pic);
        api.mode(annotating);
        sync();
      }, () => {});
    },
    /** @param {boolean} a */
    mode(a) {
      annotating = !!a;
      const all = /** @type {HTMLElement[]} */ ([...$("#model-pop").children]);
      for (const c of all) if (c.dataset.shows) c.hidden = (c.dataset.shows === "annotating") !== annotating;
      api.framing(framing);
    },
    /** @param {boolean} on */
    framing(on) {
      framing = !!on;
      const f = frame();
      if (f) f.hidden = !framing;
      const none = !modelled || ![...$("#model-pop").children].some((c) => !(/** @type {HTMLElement} */ (c)).hidden && !c.classList.contains("model-preview"));
      if ($("#model").hidden !== none) $("#model").hidden = none;
    },
    /** @param {boolean} on */
    modelled(on) {
      if (modelled === !!on) return;
      modelled = !!on;
      if (!on) /** @type {HTMLDetailsElement} */ ($("#model")).open = false;
      api.framing(framing);
    },
    toggles: () => toggles, choices: () => choices,
    clear() { drawn++; $("#model-pop").replaceChildren(); $("#model").hidden = true; /** @type {HTMLDetailsElement} */ ($("#model")).open = false; },
  };
  return api;
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 10, for: "taggers", title: "Edits at the pointer", text: "In edit mode, right-click the image: the edits the tasks can make are all in that menu, at the point you clicked.", needs: ["annotating"], demo: "rightclick" },
]);
