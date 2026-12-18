// Study Setup's rows for a study's looks (req/setup/settings/looks): one row per colour and width the study declares for a part, a
// colour picker and a width, each its default until the owner changes it; what is changed is kept in the settings file's `looks`,
// in one write that keeps every other key, and a reset takes the row back to its default.
"use strict";
import { looksOf, colourIn, isWidth, WIDTHS } from "../../formats/looks.js";
import { refusal, settingsWriter } from "../settings_rows.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */
/** @import { Look, LookPart, LookSet } from "../../formats/looks.js" */

// the theme the page shows, whose default a colour picker shows
const theme = () => {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

/**
 * The rows of one part, in the element `where` names, in the section `section` names, hidden while the study declares none
 * @param {Lent} lent
 * @param {{ section: string, part: LookPart, rows: string }} at
 * @returns {Panel}
 */
export function panel(lent, { section, part, rows: where }) {
  const { $, stageAllows } = lent;
  const el = $(section);
  const write = settingsWriter(lent);
  let /** @type {SetupStudy | null} */ manifest = null, /** @type {LookSet} */ set = {}, saving = 0;
  const editable = () => stageAllows("setup-data");
  const box = () => /** @type {HTMLElement} */ (el.querySelector(where));
  const say = () => refusal(/** @type {HTMLElement} */ (box().querySelector(".looks-msg")));

  // the settings file's looks with `key` changed to `to`, nothing kept of it where `to` is empty
  /** @param {string} key @param {{ colour?: string, width?: number }} to */
  const changed = (key, to) => {
    const next = { ...set };
    if (Object.keys(to).length) next[key] = to; else delete next[key];
    return next;
  };
  /** @param {LookSet} next @param {string} said */
  async function change(next, said) {
    set = next;
    saving++;
    const saved = await write({ looks: next }, said).finally(() => { saving--; });
    if (saved && manifest) manifest.looksSet = next;
    draw();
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
    r.append(label, controls);
    let /** @type {HTMLInputElement | null} */ colour = null, /** @type {HTMLInputElement | null} */ width = null;
    if (l.colour != null) {
      const c = colour = Object.assign(document.createElement("input"), { type: "color", id: `look-${l.key}` });
      c.dataset.needsNetwork = ""; c.dataset.logAs = `the ${l.label} colour`;
      label.htmlFor = c.id;
      c.onchange = () => change(changed(l.key, { ...set[l.key], colour: c.value }), `Saved the ${l.label} colour to the study.`);
      controls.append(c);
    }
    if (l.width != null) {
      const w = width = Object.assign(document.createElement("input"), { type: "number", id: `look-${l.key}-w`, min: String(WIDTHS.min), max: String(WIDTHS.max), step: "0.25" });
      w.dataset.needsNetwork = ""; w.dataset.logAs = `the ${l.label} width`;
      w.setAttribute("aria-label", `${l.label} width`);
      if (!colour) label.htmlFor = w.id;
      w.onchange = () => {
        const v = Number(w.value);
        if (!isWidth(v)) return say().refuse(w, `A width is ${WIDTHS.min} to ${WIDTHS.max}.`);
        say().clear(w);
        change(changed(l.key, { ...set[l.key], width: v }), `Saved the ${l.label} width to the study.`);
      };
      controls.append(w);
    }
    const reset = Object.assign(document.createElement("button"), { type: "button", className: "link look-reset", textContent: "Reset" });
    reset.dataset.needsNetwork = "";
    reset.setAttribute("aria-label", `${l.label}: back to the study's default`);
    reset.onclick = () => change(changed(l.key, {}), `Saved the ${l.label} default to the study.`);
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
      const msg = b.querySelector(".looks-msg") ?? b.appendChild(Object.assign(document.createElement("p"), { className: "set-msg err looks-msg", role: "alert", hidden: true }));
      msg.before(...looks.map(row));
    }
    for (const l of looks) {
      const d = /** @type {NonNullable<ReturnType<typeof drawn.get>>} */ (drawn.get(l.key));
      if (d.colour) d.colour.value = colourIn(l, theme()) ?? "#000000";
      if (d.width) d.width.value = String(l.set.width ?? l.width);
      d.reset.hidden = !set[l.key];
      for (const i of [d.colour, d.width, d.reset]) if (i) i.disabled = !editable();
    }
    if (part !== "cards") el.hidden = !looks.length;
  }

  return {
    el,
    mount(m) { manifest = m; draw(); },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show() {},
  };
}
