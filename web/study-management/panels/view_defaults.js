// Study Setup's Image View Defaults panel (req/setup/settings/view-defaults, req/setup/z-step, req/setup/guess): the study page's own channel control,
// setting how each channel first shows, coloured by depth or not, and the z-distance. What is set is kept in the settings file's channels and spacing.
"use strict";
import { channelRows } from "../../formats/channel_rows.js";
import { depthPickers } from "../../shell/depth_pickers.js";
import { resolve } from "../../formats/channels.js";
import { after, settle } from "../../base/pacing.js";
import { work } from "../../base/pending.js";
import { composing } from "../../base/composing.js";
import { HEAD, guessFrom, headFacts } from "../../formats/image_guess.js";
import { AT_ONCE, limiter } from "../../storage/in_flight.js";
// el is the panel's own element, as in every panel
import { el as el_ } from "../../base/dom.js";
import { refusal, settingsWriter } from "../settings_rows.js";
import { redraw } from "../../base/redrawn.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */
/** @import { RowChannel } from "../../formats/channel_rows.js" */
/** @import { StudyChannel } from "../../formats/channels.js" */
/** @import { Guess, HeadFacts } from "../../formats/image_guess.js" */
/** @import { Spacing } from "../../storage/study_root.js" */

/**
 * How a row shows its channel at first
 * @typedef {Pick<RowChannel, "on" | "black" | "white" | "colour" | "depth">} Shown
 */

// how long after the last change the channels are written, so that a drag is one write
const SAVE_AFTER = 600;
const NO_STEP = "A z-step is a number of µm above 0.";
const NOTHING = "None of the images is a TIFF saved by ImageJ, so there is nothing to guess from.";
// what a row changes, as the settings file names it and as the row keeps it
/** @type {[key: "shown" | "black" | "white" | "colour" | "depth", own: keyof Shown][]} */
const POINTS = [["shown", "on"], ["black", "black"], ["white", "white"], ["colour", "colour"], ["depth", "depth"]];

/**
 * @param {Lent} lent
 * @returns {Panel & { imagesRead(): void }}
 */
export function panel(lent) {
  const { $, stageAllows, account, images, remote } = lent;
  const el = $('[data-panel="view_defaults"]');
  const write = settingsWriter(lent);
  // redrawn whole: the panel's empty form, put in once as it is made
  /** @type {HTMLElement} */ (el.querySelector(".set-body")).replaceChildren(/** @type {HTMLTemplateElement} */ ($('template[data-panel-template="view_defaults"]')).content.cloneNode(true));
  const host = /** @type {HTMLElement} */ (el.querySelector(".view-channels")), step = /** @type {HTMLInputElement} */ (el.querySelector("#view-zstep"));
  const guess = /** @type {HTMLButtonElement} */ (el.querySelector("#view-guess")), zrow = /** @type {HTMLElement} */ (el.querySelector("#view-zrow")),
    pixel = /** @type {HTMLElement} */ (el.querySelector("#view-pixel")), differ = /** @type {HTMLButtonElement} */ (pixel.querySelector("button")), words = /** @type {HTMLElement} */ (el.querySelector("#view-words")), msg = /** @type {HTMLElement} */ (el.querySelector("#view-msg"));
  // what the images said when they were last asked, for as long as the study is on show
  let /** @type {Guess | null} */ guessed = null;
  // each channel's block, in their order: its control, its name in it, and its description under it
  const /** @type {{ block: HTMLElement, control: HTMLElement, name: HTMLInputElement, fields: HTMLElement }[]} */ blocks = [];
  const say = refusal(msg);
  let /** @type {SetupStudy | null} */ manifest = null, /** @type {StudyChannel[]} */ declared = [], /** @type {RowChannel[]} */ chans = [], /** @type {Shown[]} */ started = [],
    /** @type {Spacing | null} */ spacing = null;

  const editable = () => stageAllows("setup-data");
  const depth = depthPickers({ levels: () => chans, changed: () => { rows(); flush(); }, idPrefix: "view-" });
  el.append(depth.palettes);
  /** @returns {Shown[]} */
  const asShown = () => chans.map((c) => ({ on: c.on, black: c.black, white: c.white, colour: c.colour, depth: c.depth ?? null }));
  // The channels written as `next`, held as the study's from the moment the write is asked for, so that the next change, made before
  // this one is saved, is made over it; one that is not saved leaves the study's as they were.
  /** @param {StudyChannel[]} next @param {string} said @param {Shown[]} [shown] @param {{ spacing?: Spacing }} [more] written with them */
  async function keep(next, said, shown = started, more = {}) {
    const was = { declared, started };
    declared = next; started = shown;
    const saved = await write({ channels: next, ...more }, said, { channels: was.declared, ...(more.spacing ? { spacing } : {}) });
    if (saved) /** @type {SetupStudy} */ (manifest).channels = next; else if (declared === next) ({ declared, started } = was);
    return saved;
  }
  const flush = settle(SAVE_AFTER, () => {
    if (!chans.some((c, k) => POINTS.some(([, own]) => (c[own] ?? null) !== started[k][own]))) return null;
    // only what was changed here is written, so that a point nobody moved stays as the study says it
    const next = declared.map((d, k) => {
      const out = { ...d };
      for (const [key, own] of POINTS) if ((chans[k][own] ?? null) !== started[k][own]) /** @type {Record<string, unknown>} */ (out)[key] = chans[k][own] ?? null;
      return out;
    });
    return keep(next, "Saved the channel defaults to the study.", asShown());
  });
  // what channel k is called while the study names it nothing: by the colour its row shows
  const unnamed = (/** @type {number} */ k) => resolve(declared.map((d, j) => (j === k ? { ...d, name: undefined, colour: chans[k].colour } : d)), null, declared.length)[k].name;
  // a field for what the study says of channel k, saved once entered; emptied, the study says nothing of it
  /** @param {HTMLInputElement} input @param {number} k @param {"name" | "about"} key @param {(value: string) => void} typed */
  function field(input, k, key, typed) {
    const what = key === "name" ? "name" : "description";
    input.setAttribute("aria-label", `${key === "name" ? "Name" : "Description"} of channel ${k + 1}`);
    input.dataset.needsNetwork = ""; input.dataset.log = `channel-${key}`;
    // the field on the page, which a later draw may keep in place of this one
    input.oninput = (e) => typed(/** @type {HTMLInputElement} */ (e.currentTarget).value.trim());
    // Safari gives Enter to the names a field offers and tells of no change: told here once the key has done its own
    input.onkeydown = (e) => {
      if (e.key !== "Enter" || composing(e)) return;
      const on = /** @type {HTMLInputElement} */ (e.currentTarget), over = work.begin("a channel's field entered");
      after(0, () => {
        if (on.value.trim() !== (declared[k][key] ?? "")) on.dispatchEvent(new Event("change", { bubbles: true }));
        over();
      });
    };
    input.onchange = async (e) => {
      const on = /** @type {HTMLInputElement} */ (e.currentTarget), value = on.value.trim(), was = declared[k][key] ?? "";
      if (value === was) { on.value = was; typed(was); return; }
      const next = declared.map((d, j) => (j === k ? { ...d, [key]: value || undefined } : d));
      if (!(await keep(next, `Saved the channel ${what} to the study.`))) { on.value = was; typed(was); }
    };
  }
  /** @param {number} k */
  function aboutOf(k) {
    const about = Object.assign(document.createElement("input"), { type: "text", value: declared[k].about ?? "", placeholder: "Description", autocomplete: "off" });
    field(about, k, "about", (value) => { if (chans[k].about !== value) { chans[k].about = value; row(k); } });
    return about;
  }
  // the rows, drawn again when a channel is coloured by depth or not, its colour picker then a palette picker
  const rows = () => chans.forEach((_, k) => row(k));
  /** @param {number} k */
  function row(k) {
    const { control, name } = blocks[k], held = document.activeElement === name ? [name.selectionStart, name.selectionEnd] : null;
    channelRows({ host: control, channels: [chans[k]], first: k, el: el_, idPrefix: "view-", withRow: depth.withRow,
      onChange: () => { name.placeholder = unnamed(k); flush(); },
      naming: (c, _, renamed) => {
        field(name, k, "name", (value) => { c.name = value || unnamed(k); renamed(c.name); });
        name.placeholder = unnamed(k);
        if (guessed?.words.length) name.setAttribute("list", "view-words"); else name.removeAttribute("list");
        return name;
      } });
    // the row is made anew around the field a person may be typing in
    if (held) { name.focus(); name.setSelectionRange(held[0], held[1]); }
    for (const i of control.querySelectorAll("input, button")) /** @type {HTMLInputElement | HTMLButtonElement} */ (i).disabled = !editable();
  }
  // a block for each channel, those there kept
  function layOut() {
    while (blocks.length > chans.length) blocks.pop()?.block.remove();
    while (blocks.length < chans.length) {
      const control = el_("div", { className: "view-control" }), fields = el_("div", { className: "set-row view-field" }), block = el_("div", { className: "view-channel" });
      const name = Object.assign(document.createElement("input"), { type: "text", className: "view-name", autocomplete: "off" });
      block.append(control, fields); host.append(block);
      blocks.push({ block, control, name, fields });
    }
  }
  function draw() {
    declared = Array.isArray(manifest?.channels) ? manifest.channels : [];
    const hidden = (manifest?.view?.hide || []).includes("channels");
    chans = hidden ? [] : resolve(declared, null, declared.length).map((c) => ({ ...c, on: c.shown, base: { black: c.black, white: c.white } }));
    layOut();
    blocks.forEach(({ name }, k) => { if (document.activeElement !== name) name.value = declared[k].name ?? ""; });
    // drawn first, so that a channel's depth the study leaves to the page is started as the palette the row shows
    rows();
    started = asShown();
    blocks.forEach(({ fields }, k) => { redraw(fields, aboutOf(k)); });
    spacing = manifest?.spacing ?? null;
    step.value = spacing ? String(spacing.um) : "";
    for (const i of [step, guess, .../** @type {NodeListOf<HTMLInputElement>} */ (host.querySelectorAll("input[type=text]"))]) i.disabled = !editable();
    say.clear(step);
    drawImages();
  }
  // what is known of the images: the z-distance shown where the study has a stack or states one, and the pixel sizes
  function drawImages() {
    zrow.hidden = !(guessed ? guessed.stacks : images.stacks()) && !spacing;
    redraw(words, ...(guessed?.words ?? []).map((w) => el_("option", { value: w })));
    const sizes = guessed?.sizes ?? [], [most, ...others] = sizes, all = sizes.reduce((n, s) => n + s.ids.length, 0), odd = all - (most?.ids.length ?? 0);
    pixel.hidden = !sizes.some((s) => s.um); /** @type {HTMLElement} */ (el.querySelector("#view-found")).hidden = pixel.hidden;
    if (pixel.hidden) return;
    const shown = /** @type {HTMLElement} */ (pixel.querySelector(".sizes")), are = (/** @type {number} */ n) => (n === 1 ? "is" : "are");
    const says = [most.um ? `${most.ids.length} ${most.ids.length === 1 ? "image is" : "images are"} ${most.um} µm a pixel` : `${most.ids.length} ${most.ids.length === 1 ? "image gives" : "images give"} no pixel size`,
      ...others.map(({ um, ids }) => `${ids.length} ${um ? `${are(ids.length)} ${um}` : `${ids.length === 1 ? "gives" : "give"} none`}`)].join(", ");
    shown.dataset.help = `${says}.`;
    differ.hidden = !odd;
    differ.textContent = odd === 1 ? "1 image differs" : `${odd} images differ`;
    /** @type {HTMLElement} */ (shown.querySelector("i")).style.width = `${(100 * most.ids.length) / all}%`;
    /** @type {HTMLElement} */ (shown.querySelector(".um")).textContent = most.um ? String(most.um) : "?";
  }
  differ.onclick = () => {
    const ids = (guessed?.sizes ?? []).slice(1).flatMap((s) => s.ids);
    if (!ids.length) return;
    images.pick(ids);
    lent.status(ids.length === 1 ? "Selected the image whose pixel size differs." : `Selected the ${ids.length} images whose pixel size differs.`);
  };
  // the start of each image read, and what the study leaves unset filled in from them, in one write; nothing read is kept
  guess.onclick = () => lent.working(guess, async () => {
    const of = manifest, limit = limiter(AT_ONCE);
    say.clear(step);
    const files = await images.tiffs(), /** @type {((HeadFacts & { id: string }) | null)[]} */ read = files.map(() => null);
    let unread = 0;
    const missed = (/** @type {string} */ name, /** @type {unknown} */ error) => { unread++; console.warn(`${name} could not be read:`, error); };
    // holds: id, sign-in
    await Promise.all(files.map(({ id, name }, k) => limit(() => remote.head(id, HEAD).settle("view.guess", {
      ok: ({ value }) => { const facts = headFacts(value); if (facts) read[k] = { ...facts, id }; },
      missing: ({ error }) => missed(name, error), denied: ({ error }) => missed(name, error), unknown: ({ error }) => missed(name, error) }))));
    if (manifest !== of || !of) return;
    const said = read.filter((r) => r !== null);
    guessed = said.length ? guessFrom(said) : null;
    if (guessed && editable()) await fill(guessed);
    if (manifest !== of) return;
    draw();
    const why = unread ? `${unread} of ${files.length} images could not be read.` : said.length ? "" : NOTHING;
    msg.textContent = why; msg.hidden = !why;
  });
  /** @param {Guess} g */
  async function fill(g) {
    const hidden = (manifest?.view?.hide || []).includes("channels");
    const next = hidden ? declared : Array.from({ length: Math.max(declared.length, g.channels.length) }, (_, k) => {
      const { name, colour } = g.channels[k] ?? {}, d = declared[k] ?? {};
      return { ...d, ...(name && !d.name ? { name } : {}), ...(colour && !d.colour ? { colour } : {}) };
    });
    const step = g.spacing && !spacing ? { um: g.spacing, by: account.email() } : null;
    if (JSON.stringify(next) === JSON.stringify(declared) && !step) return;
    const saved = await keep(next, "Saved the values guessed from the images to the study.", started, step ? { spacing: step } : {});
    if (saved && step) /** @type {SetupStudy} */ (manifest).spacing = step;
  }
  step.onchange = async () => {
    const text = step.value.trim(), um = Number(text.replace(",", "."));
    if (text && (!Number.isFinite(um) || um <= 0)) { step.value = spacing ? String(spacing.um) : ""; return say.refuse(step, NO_STEP); }
    say.clear(step);
    if (!text ? !spacing : um === spacing?.um) return;
    const next = text ? { um, by: account.email() } : null;
    const saved = await write({ spacing: next }, "Saved the z-distance to the study.", { spacing });
    if (!saved) { step.value = spacing ? String(spacing.um) : ""; return; }
    spacing = /** @type {SetupStudy} */ (manifest).spacing = next;
  };
  return {
    el,
    mount(m) { if (m !== manifest) guessed = null; manifest = m; draw(); },
    imagesRead() { if (manifest) drawImages(); },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show() {},
  };
}
