// Study Setup's rows for a study's looks (req/setup/settings/looks): one row per colour and width the study declares for a part, a
// colour picker and a width, each its default until the owner changes it; what is changed is kept in the settings file's `looks`,
// in one write that keeps every other key, and a reset takes the row back to its default. Each of the part's pictures stands beside
// the rows of the looks it draws, drawn in them as they are changed.
"use strict";
import { work } from "../../base/pending.js";
import { looksOf, colourIn, widthOf, isWidth, WIDTHS } from "../../formats/looks.js";
import layout from "../../storage/study_layout.json" with { type: "json" };
import { drawingsIn } from "../../shell/look_pictures.js";
import { refusal, settingsWriter } from "../settings_rows.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */
/** @import { Look, LookPart, LookSet } from "../../formats/looks.js" */

// the theme the page shows, whose default a colour picker shows
export const theme = () => {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

// each look's colour and width set on `on`, for a picture inside it to draw with, and nothing of another study's left there
/** @param {HTMLElement | SVGElement} on @param {readonly Look[]} looks */
export function paintLooks(on, looks) {
  for (const p of [...on.style].filter((p) => p.startsWith("--look-"))) on.style.removeProperty(p);
  for (const l of looks) {
    const c = colourIn(l, theme()), w = widthOf(l);
    if (c) on.style.setProperty(`--look-${l.key}`, c);
    if (w != null) on.style.setProperty(`--look-${l.key}-w`, `${w}px`);
  }
}

// every part's Looks panel: a look one part's picture draws around its own is drawn there as it changes too
/** @type {Set<{ box: () => HTMLElement, draw: () => void }>} */
const panels = new Set();
// a look's CSS property set on every part's pictures, as it is being chosen
/** @param {string} name @param {string} value */
const preview = (name, value) => { for (const p of panels) p.box().style.setProperty(name, value); };

/**
 * The rows of one part, in the element `where` names, in the section `section` names, hidden while the study declares none
 * @param {Lent} lent
 * @param {{ section: string, part: LookPart, rows: string }} at
 * @returns {Panel}
 */
export function panel(lent, { section, part, rows: where }) {
  const { $, stageAllows, calls } = lent;
  const el = $(section);
  const write = settingsWriter(lent);
  let /** @type {SetupStudy | null} */ manifest = null, /** @type {LookSet} */ set = {}, saving = 0;
  const editable = () => stageAllows("setup-data");
  const box = () => /** @type {HTMLElement} */ (el.querySelector(where));

  // the settings file's looks with `key` changed to `to`, nothing kept of it where `to` is empty
  /** @param {string} key @param {{ colour?: string, width?: number }} to */
  const changed = (key, to) => {
    const next = { ...set };
    if (Object.keys(to).length) next[key] = to; else delete next[key];
    return next;
  };
  /** @param {LookSet} next @param {string} said */
  async function change(next, said) {
    const seen = { looks: set };
    set = next;
    saving++;
    const saved = await write({ looks: next }, said, seen).finally(() => { saving--; });
    if (saved && manifest) manifest.looksSet = next;
    for (const p of panels) p.draw();
  }

  // the part's pictures, each a nested <svg> of its file with the looks it draws; none where the study has no file for the part
  /** @type {{ id: string | null, got: { svg: SVGSVGElement, keys: string[] }[] }} */
  const pictures = { id: null, got: [] };
  const fileOf = (/** @type {string} */ id) => part === "areas" ? new URL("./looks_areas.svg", import.meta.url).href : `../studies/${id}/${layout.looks.replace("{part}", part)}`;
  const readPictures = work.counting("the study's pictures read", async (/** @type {string} */ id) => {
    pictures.id = id; pictures.got = [];
    const r = await calls.during("site", "the study's pictures of its looks", () => fetch(fileOf(id))).catch(() => null);
    const text = r?.ok ? await r.text() : "";
    if (pictures.id !== id || !text) return;
    pictures.got = drawingsIn(text).map((svg) => ({
      svg,
      keys: [...new Set([...svg.outerHTML.matchAll(/var\(--look-([a-z0-9-]+?)(?:-w)?\)/g)].map((m) => m[1]))] }));
    arrange();
  });

  // the looks as the pictures draw them: every look's colour and width, the study's other parts' too, which the pictures draw
  // around the ones they show
  const paint = () => paintLooks(box(), looksOf(manifest?.looks, set));

  // each picture beside the rows of the looks it draws first; a picture drawing none of the part's is not shown
  function arrange() {
    const b = box();
    const rows = /** @type {HTMLElement[]} */ ([...b.querySelectorAll(".look-row")]);
    for (const f of b.querySelectorAll(".look-figure")) f.remove();
    const taken = new Set();
    const figures = pictures.got.flatMap(({ svg, keys }) => {
      const mine = rows.filter((r) => keys.includes(/** @type {string} */ (r.dataset.look)) && !taken.has(r) && taken.add(r));
      if (!mine.length) return [];
      const f = Object.assign(document.createElement("div"), { className: "look-figure" });
      const pic = Object.assign(document.createElement("div"), { className: "look-picture" + (part === "cards" ? " panel" : "") });
      pic.setAttribute("aria-hidden", "true");
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      pic.append(svg);
      const its = Object.assign(document.createElement("div"), { className: "look-figure-rows" });
      its.append(...mine);
      f.append(pic, its);
      return [f];
    });
    b.append(...figures, ...rows.filter((r) => !taken.has(r)));
  }

  // the rows drawn, by key, each with its controls
  /** @type {Map<string, { colour: HTMLInputElement | null, width: HTMLInputElement | null, reset: HTMLButtonElement }>} */
  const drawn = new Map();
  /** @param {Look} l */
  function row(l) {
    const r = Object.assign(document.createElement("div"), { className: "set-row look-row" });
    r.dataset.look = l.key;
    const label = Object.assign(document.createElement("label"), { className: "set-label", textContent: l.label });
    const controls = Object.assign(document.createElement("span"), { className: "look-controls" });
    const msg = Object.assign(document.createElement("p"), { className: "set-msg err", hidden: true });
    msg.setAttribute("role", "alert");
    const say = refusal(msg);
    r.append(label, controls, msg);
    let /** @type {HTMLInputElement | null} */ colour = null, /** @type {HTMLInputElement | null} */ width = null;
    if (l.colour != null) {
      const c = colour = Object.assign(document.createElement("input"), { type: "color", id: `look-${l.key}` });
      c.dataset.needsNetwork = "";
      label.htmlFor = c.id;
      c.oninput = () => preview(`--look-${l.key}`, c.value);
      c.onchange = () => change(changed(l.key, { ...set[l.key], colour: c.value }), `Saved the ${l.label} colour to the study.`);
      controls.append(c);
    }
    if (l.width != null) {
      const w = width = Object.assign(document.createElement("input"), { type: "text", inputMode: "decimal", autocomplete: "off", spellcheck: false, id: `look-${l.key}-w` });
      w.dataset.needsNetwork = "";
      w.setAttribute("aria-label", `${l.label} width`);
      if (!colour) label.htmlFor = w.id;
      w.oninput = () => { const v = Number(w.value.trim()); if (w.value.trim() && isWidth(v)) preview(`--look-${l.key}-w`, `${v}px`); };
      w.onchange = () => {
        const v = Number(w.value.trim());
        if (!w.value.trim() || !isWidth(v)) return say.refuse(w, `A width is ${WIDTHS.min} to ${WIDTHS.max}.`);
        say.clear(w);
        change(changed(l.key, { ...set[l.key], width: v }), `Saved the ${l.label} width to the study.`);
      };
      controls.append(Object.assign(document.createElement("label"), { className: "look-width", htmlFor: w.id, textContent: "Width" }), w);
    }
    const reset = Object.assign(document.createElement("button"), { type: "button", className: "link look-reset", textContent: "Reset" });
    reset.dataset.needsNetwork = ""; reset.dataset.log = `look-${l.key}-reset`;
    reset.setAttribute("aria-label", `${l.label}: back to the study's default`);
    reset.onclick = () => { say.clear(width ?? undefined); change(changed(l.key, {}), `Saved the ${l.label} default to the study.`); };
    controls.append(reset);
    drawn.set(l.key, { colour, width, reset });
    return r;
  }

  // the rows as the settings file the page read says them; while a change is being saved, as made. The rows are made again only for a
  // study declaring other looks
  function draw() {
    if (!saving) set = { ...(manifest?.looksSet ?? {}) };
    const looks = looksOf(manifest?.looks, set).filter((l) => l.part === part);
    if (looks.map((l) => l.key).join("\n") !== [...drawn.keys()].join("\n")) {
      drawn.clear();
      const b = box();
      for (const r of b.querySelectorAll(".look-row")) r.remove();
      b.append(...looks.map(row));
      arrange();
    }
    for (const l of looks) {
      const d = /** @type {NonNullable<ReturnType<typeof drawn.get>>} */ (drawn.get(l.key));
      if (d.colour) d.colour.value = colourIn(l, theme()) ?? "#000000";
      if (d.width) d.width.value = String(l.set.width ?? l.width);
      d.reset.hidden = !set[l.key];
      for (const i of [d.colour, d.width, d.reset]) if (i) i.disabled = !editable();
    }
    paint();
    if (part !== "cards" && el.hidden !== !looks.length) el.hidden = !looks.length;
  }

  panels.add({ box, draw });
  return {
    el,
    mount(m) {
      manifest = m;
      if (pictures.id !== m.code && looksOf(m.looks, m.looksSet).some((l) => l.part === part)) readPictures(m.code);
      draw();
    },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show() {},
  };
}
