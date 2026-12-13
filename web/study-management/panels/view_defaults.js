// Study Setup's Image View Defaults panel (req/setup/settings/view-defaults, req/setup/z-step): the study page's own channel control,
// setting how each channel first shows, and the z-distance. What is set is kept in the settings file's channels and spacing.
"use strict";
import { channelRows } from "../../formats/channel_rows.js";
import { resolve } from "../../formats/channels.js";
import { settle } from "../../base/pacing.js";
// el is the panel's own element, as in every panel
import { el as el_ } from "../../base/dom.js";
import { row, refusal, settingsWriter } from "../settings_rows.js";

// how long after the last change the channels are written, so that a drag is one write
const SAVE_AFTER = 600;
const NO_STEP = "A z-step is a number of µm above 0.";
// what a row changes, as the settings file names it and as the row keeps it
const POINTS = [["shown", "on"], ["black", "black"], ["white", "white"], ["colour", "colour"]];

export function panel(lent) {
  const { $, stageAllows, account } = lent;
  const el = $('#setup-aspect > [data-panel="view_defaults"]');
  const write = settingsWriter(lent);
  const section = Object.assign(document.createElement("section"), { className: "set-section" });
  const host = Object.assign(document.createElement("div"), { className: "view-channels" });
  const fields = Object.assign(document.createElement("div"), { className: "view-fields" });
  const step = Object.assign(document.createElement("input"), { id: "view-zstep", type: "text", inputMode: "decimal", autocomplete: "off", spellcheck: false });
  step.dataset.needsNetwork = ""; step.dataset.logAs = "the study's z-step";
  const msg = Object.assign(document.createElement("p"), { className: "set-msg err", hidden: true, id: "view-msg" });
  msg.setAttribute("role", "alert");
  const say = refusal(msg);
  section.append(host, fields, row("Z-distance (µm)", step), msg);
  el.replaceChildren(section);
  let manifest = null, declared = [], chans = [], started = [], spacing = null;

  const editable = () => stageAllows("setup-data");
  const asShown = () => chans.map((c) => ({ on: c.on, black: c.black, white: c.white, colour: c.colour }));
  // The channels written as `next`, held as the study's from the moment the write is asked for, so that the next change, made before
  // this one is saved, is made over it; one that is not saved leaves the study's as they were.
  async function keep(next, said, shown = started) {
    const was = { declared, started };
    declared = next; started = shown;
    const saved = await write({ channels: next }, said);
    if (saved) manifest.channels = next; else if (declared === next) ({ declared, started } = was);
    return saved;
  }
  const flush = settle(SAVE_AFTER, () => {
    if (!chans.some((c, k) => POINTS.some(([, own]) => c[own] !== started[k][own]))) return null;
    // only what was changed here is written, so that a point nobody moved stays as the study says it
    const next = declared.map((d, k) => {
      const out = { ...d };
      for (const [key, own] of POINTS) if (chans[k][own] !== started[k][own]) out[key] = chans[k][own];
      return out;
    });
    return keep(next, "Saved the channel defaults to the study.", asShown());
  });
  const fieldsOf = (c, k) => {
    const name = Object.assign(document.createElement("input"), { type: "text", value: declared[k].name ?? "", autocomplete: "off" });
    const about = Object.assign(document.createElement("input"), { type: "text", value: declared[k].about ?? "", autocomplete: "off" });
    name.setAttribute("aria-label", `Name of channel ${k + 1}`); about.setAttribute("aria-label", `Description of channel ${k + 1}`);
    name.placeholder = "Name"; about.placeholder = "Description";
    for (const [input, key] of [[name, "name"], [about, "about"]]) {
      input.dataset.needsNetwork = "";
      input.onchange = async () => {
        const value = input.value.trim(), was = declared[k][key] ?? "";
        if (value === was || (key === "name" && !value)) { input.value = was; return; }
        const next = declared.map((d, j) => (j === k ? { ...d, [key]: value } : d));
        if (!(await keep(next, `Saved the channel ${key === "name" ? "name" : "description"} to the study.`))) input.value = was;
      };
    }
    const r = Object.assign(document.createElement("div"), { className: "set-row view-field" });
    r.append(name, about);
    return r;
  };
  function draw() {
    declared = Array.isArray(manifest?.channels) ? manifest.channels : [];
    const hidden = (manifest?.view?.hide || []).includes("channels");
    chans = hidden ? [] : resolve(declared, null, declared.length).map((c) => ({ ...c, on: c.shown, base: { black: c.black, white: c.white } }));
    started = asShown();
    channelRows({ host, channels: chans, el: el_, idPrefix: "view-", onChange: () => flush() });
    fields.replaceChildren(...chans.map(fieldsOf));
    spacing = manifest?.spacing ?? null;
    step.value = spacing ? String(spacing.um) : "";
    for (const i of [step, ...host.querySelectorAll("input"), ...fields.querySelectorAll("input")]) i.disabled = !editable();
    say.clear(step);
  }
  step.onchange = async () => {
    const text = step.value.trim(), um = Number(text.replace(",", "."));
    if (text && (!Number.isFinite(um) || um <= 0)) { step.value = spacing ? String(spacing.um) : ""; return say.refuse(step, NO_STEP); }
    say.clear(step);
    if (!text ? !spacing : um === spacing?.um) return;
    const next = text ? { um, by: account.email() } : null;
    const saved = await write({ spacing: next }, "Saved the z-distance to the study.");
    if (!saved) { step.value = spacing ? String(spacing.um) : ""; return; }
    spacing = manifest.spacing = next;
  };
  return {
    el,
    mount(m) { manifest = m; draw(); },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show(on) { el.hidden = !on; },
  };
}
