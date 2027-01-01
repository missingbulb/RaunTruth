// The Settings dialog (req/shell/account/settings): every setting that follows the user, each with a control, saved together. It knows the
// settings only as the groups the shell hands it, [{id?, title, fields?, sample?, link?, folds?}], each under its heading: its fields, then a
// sample ({node, draw(value)}: what its fields look like, drawn again as they change, value(key) what the dialog says now), then a link
// ({id, label, open()}: closes Settings and opens what it names), then its folds ({id, title, action, clears, fields}), each folded shut under
// a line with its title, how many it holds and its action ("all": clears every tick, "device": forgets at once); fields are
// {key, label, kind, ...}, kind one of
//   choice     options [[value, label]], fallback: a select;           toggle  on, off, fallback, label: a checkbox;
//   range      min, max, step, fallback, words(v): a slider, its exact figure in its hover help;
//   remembered value(v): its words, absent when nothing is kept: a tick, cleared to forget it;
//   set        [string], name(entry): a tick per entry, cleared to drop it; list  [object], name(entry): the same;
//   people     entries(): [{id, name, when, on}], put(id, on): a tick each, set to join the settings of an account here to these, cleared to part them;
//   device     entries(): [{key, label, size, others}], other keys the browser keeps: a tick each, cleared to forget it on Save; others, for
//              what is another person's, which the fold's action leaves;
// raw: the browser keeps the value as it is, not as JSON. get(key) is what the browser keeps under a key, null for
// nothing; set(key, value) keeps it, null forgetting it.
"use strict";
import { html, attrs } from "../base/dom.js";
/** @import { Markup } from "../base/dom.js" */
import { redrawHTML } from "../base/redrawn.js";

/**
 * @typedef {string | number | boolean} Settable
 * @typedef {{ key: string, label: string, raw?: boolean }} FieldBase
 * @typedef {FieldBase & { kind: "choice", fallback: string, options: [value: string, label: string][] }} ChoiceField
 * @typedef {FieldBase & { kind: "toggle", on: Settable, off: Settable, fallback: Settable }} ToggleField
 * @typedef {FieldBase & { kind: "range", min: number, max: number, step: number, fallback: number, words(v: number): string }} RangeField
 * @typedef {FieldBase & { kind: "remembered", value(v: unknown): string | null }} RememberedField
 * @typedef {FieldBase & { kind: "set", name(entry: string): string }} SetField
 * @typedef {FieldBase & { kind: "list", name(entry: { readonly [key: string]: unknown }): string }} ListField
 * @typedef {FieldBase & { kind: "device", entries(): { key: string, label: string, size: string, others?: boolean }[] }} DeviceField
 * @typedef {FieldBase & { kind: "people", entries(): { id: string, name: string, when: string, on: boolean }[], put(id: string, on: boolean): void }} PeopleField
 * @typedef {PeopleField | ChoiceField | ToggleField | RangeField | RememberedField | SetField | ListField | DeviceField} SettingField
 * @typedef {{ id: string, title: string, action: string, clears: "all" | "device", fields: SettingField[] }} SettingFold
 * @typedef {{ id?: string, title: string, fields?: SettingField[], sample?: { node: HTMLElement, draw(value: (key: string) => unknown): void }, link?: { id: string, label: string, open(): void }, folds?: SettingFold[] }} SettingGroup
 */

/**
 * @param {{ dialog: HTMLDialogElement, groups: () => SettingGroup[], get: (key: string) => string | null,
 *   set: (key: string, value: string | null) => void, where: () => string, saved: () => void, cleared: () => void }} deps
 */
export function settingsDialog({ dialog, groups, get, set, where, saved, cleared }) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  const fields = () => groups().flatMap((g) => [...(g.fields ?? []), ...(g.folds ?? []).flatMap((f) => f.fields)]);
  /** @type {(f: SettingField) => unknown} */
  const parse = (f) => {
    const raw = get(f.key);
    if (raw === null) return undefined;
    if (f.raw) return raw;
    try { return JSON.parse(raw); } catch { return undefined; }
  };
  /** @type {(name: string, value: string, label: Markup | string, on: boolean) => Markup} */
  const box = (name, value, label, on) => html`<label class="tick"><input type="checkbox" ${attrs({ name })} value="${value}" ${attrs({ checked: on })}> ${label}</label>`;

  // an open setting: a select with its name, or a tick
  /** @param {SettingField} f */
  function row(f) {
    if (f.kind === "people") return html`${people(f)}`;
    const v = parse(f);
    if (f.kind === "choice") {
      const now = v === undefined ? f.fallback : v;
      return html`<div class="setting"><span class="name">${f.label}</span><div class="control"><select ${attrs({ name: f.key })} aria-label="${f.label}">${f.options.map(([o, l]) => html`<option value="${o}" ${attrs({ selected: o === now })}>${l}</option>`)}</select></div></div>`;
    }
    if (f.kind === "toggle") return html`<div class="setting">${box(f.key, "", f.label, (v === undefined ? f.fallback : v) === f.on)}</div>`;
    if (f.kind === "range") {
      const now = typeof v === "number" ? Math.min(f.max, Math.max(f.min, v)) : f.fallback;
      return html`<div class="setting"><span class="name">${f.label}</span><div class="control"><input type="range" ${attrs({ name: f.key, min: f.min, max: f.max, step: f.step })} value="${now}" aria-label="${f.label}" aria-valuetext="${f.words(now)}" data-help="${f.words(now)}"></div></div>`;
    }
    return ticks(f);
  }
  /** @param {PeopleField} f */
  const people = (f) => f.entries().map((e) => html`<div class="setting" data-log="${f.key}">${box(f.key, e.id, html`${e.name} <span class="dim">${e.when}</span>`, e.on)}</div>`);
  // what the page remembers: a tick for each, cleared to forget it; an entry holds what the user named or opened, so is
  // logged by its field's name (req/shell/report/action-log)
  /** @param {SettingField} f @returns {Markup[]} */
  function ticks(f) {
    const v = parse(f), own = (/** @type {Markup} */ m) => html`<div class="setting" data-log="${f.key}">${m}</div>`;
    if (f.kind === "remembered") { const words = v === undefined ? null : f.value(v); return words ? [own(box(f.key, "", words, true))] : []; }
    if (f.kind === "device") return f.entries().map((e) => own(box(f.key, e.key, html`${e.label} <span class="dim">${e.size}</span>`, true)));
    if (f.kind === "set") return (Array.isArray(v) ? v : []).map((e) => own(box(f.key, e, f.name(e), true)));
    if (f.kind === "list") return (Array.isArray(v) ? v : []).map((e, i) => own(box(f.key, String(i), f.name(e), true)));
    return [];
  }
  // what a fold's action would clear
  /** @param {SettingFold} f @returns {{ key: string }[] | Markup[]} */
  const clearable = (f) => (f.clears === "device" ? f.fields.flatMap((x) => (x.kind === "device" ? x.entries() : [])).filter((e) => !e.others) : f.fields.flatMap(ticks));
  /** @param {SettingFold} f */
  function fold(f) {
    const items = f.fields.flatMap(ticks);
    return html`<details class="settings-fold" ${attrs({ "data-id": f.id, "data-empty": !items.length })}><summary data-log="fold.${f.id}"><span class="name">${f.title}</span><span class="count dim">${items.length ? String(items.length) : "None"}</span>${
      clearable(f).length ? html`<button type="button" class="link" data-log="fold.${f.id}.clear" data-fold-action="${f.id}">${f.action}</button>` : ""}</summary><div class="fold-body">${items}</div></details>`;
  }
  /** @param {SettingGroup} g */
  const group = (g) => html`<div class="settings-group" ${attrs({ "data-group": g.id ?? null })}><h3>${g.title}</h3>${(g.fields ?? []).map(row)}${g.sample ? html`<div class="setting-sample"></div>` : ""}${
    g.link ? html`<div class="setting"><button type="button" class="link" data-log="${g.link.id}" data-settings-link="${g.link.id}">${g.link.label}</button></div>` : ""}${(g.folds ?? []).map(fold)}</div>`;

  // what the dialog now says each field holds, as the browser would keep it: null to forget it
  /**
   * @param {SettingField} f
   * @returns {string | null}
   */
  function value(f) {
    const inputs = [.../** @type {NodeListOf<HTMLInputElement>} */ (dialog.querySelectorAll(`[name="${CSS.escape(f.key)}"]`))];
    const keep = (/** @type {unknown} */ v) => /** @type {string} */ (f.raw ? v : JSON.stringify(v));
    // a setting never set and left as it shows stays unset
    const chosen = (/** @type {Settable} */ v) => (v === "" || (get(f.key) === null && v === (/** @type {ChoiceField | ToggleField | RangeField} */ (f)).fallback) ? null : keep(v));
    if (f.kind === "choice") return chosen(inputs[0].value);
    if (f.kind === "range") return chosen(Number(inputs[0].value));
    if (f.kind === "toggle") return chosen(inputs[0].checked ? f.on : f.off);
    if (!inputs.length) return get(f.key);
    if (f.kind === "remembered") return inputs[0].checked ? get(f.key) : null;
    const before = parse(f);
    return keep(f.kind === "set" ? inputs.filter((i) => i.checked).map((i) => i.value) : (/** @type {unknown[]} */ (before)).filter((_, n) => inputs[n].checked));
  }

  $("#settings-cancel").onclick = () => dialog.close();
  $("#settings-save").onclick = () => {
    // whose settings these are last, as it puts others in their place
    const all = fields(), whose = all.filter((f) => f.kind === "people");
    for (const f of all) {
      if (f.kind === "people") continue;
      if (f.kind === "device") {
        for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (dialog.querySelectorAll(`[name="${CSS.escape(f.key)}"]`))) if (!i.checked) set(i.value, null);
        continue;
      }
      const now = value(f);
      if (now !== get(f.key)) set(f.key, now);
    }
    for (const f of whose) {
      const was = new Map(f.entries().map((e) => [e.id, e.on]));
      for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (dialog.querySelectorAll(`[name="${CSS.escape(f.key)}"]`))) if (was.has(i.value) && was.get(i.value) !== i.checked) f.put(i.value, i.checked);
    }
    dialog.close();
    saved();
  };
  // a group's sample, following its controls as they change, each slider's words with it
  /** @param {SettingGroup} g */
  function sampled(g) {
    const part = /** @type {HTMLElement} */ (dialog.querySelector(`[data-group="${g.id}"]`)), { node, draw: show } = /** @type {NonNullable<SettingGroup["sample"]>} */ (g.sample);
    const input = (/** @type {string} */ key) => /** @type {HTMLInputElement} */ (part.querySelector(`[name="${key}"]`));
    const follow = () => {
      for (const f of g.fields ?? []) if (f.kind === "range") { const i = input(f.key), says = f.words(Number(i.value)); i.dataset.help = says; i.setAttribute("aria-valuetext", says); }
      show((key) => { const i = input(key); return i.type === "range" ? Number(i.value) : i.value; });
    };
    /** @type {HTMLElement} */ (part.querySelector(".setting-sample")).replaceChildren(node);
    part.oninput = follow; follow();
  }
  // one fold drawn again from what is kept now, the rest of the dialog as the person left it
  /** @param {HTMLElement} el @param {SettingFold} f */
  function redrawFold(el, f) {
    const items = f.fields.flatMap(ticks), b = /** @type {HTMLButtonElement | null} */ (el.querySelector("[data-fold-action]"));
    /** @type {HTMLElement} */ (el.querySelector(".count")).textContent = items.length ? String(items.length) : "None";
    redrawHTML(/** @type {HTMLElement} */ (el.querySelector(".fold-body")), html`${items}`);
    if (!clearable(f).length) b?.remove();
    if (!items.length) { el.dataset.empty = ""; /** @type {HTMLDetailsElement} */ (el).open = false; }
  }
  // a row remembering nothing opens onto nothing, so it stays folded
  $("#settings-list").addEventListener("click", (e) => { if (/** @type {HTMLElement} */ (e.target).closest(".settings-fold[data-empty] > summary")) e.preventDefault(); });
  function draw() {
    const all = groups(), folds = all.flatMap((g) => g.folds ?? []);
    redrawHTML($("#settings-list"), html`${all.map(group)}`);
    for (const g of all) if (g.sample) sampled(g);
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (dialog.querySelectorAll("[data-settings-link]"))) b.onclick = () => {
      dialog.close();
      /** @type {NonNullable<SettingGroup["link"]>} */ (all.find((g) => g.link?.id === b.dataset.settingsLink)?.link).open();
    };
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (dialog.querySelectorAll("[data-fold-action]"))) acts(b, /** @type {SettingFold} */ (folds.find((x) => x.id === b.dataset.foldAction)));
  }
  // a fold's action wired: clears its ticks, for Save; the device's forgets them at once, with no Save, and says so
  /** @param {HTMLButtonElement} b @param {SettingFold} f */
  function acts(b, f) {
    b.onclick = (e) => {
      e.preventDefault();
      if (f.clears === "device") {
        for (const e of /** @type {{ key: string }[]} */ (clearable(f))) set(e.key, null);
        const now = groups().flatMap((g) => g.folds ?? []).find((x) => x.id === f.id);
        if (now) redrawFold(/** @type {HTMLElement} */ (b.closest("details")), now);
        cleared();
      } else for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (/** @type {HTMLElement} */ (b.closest("details")).querySelectorAll("input[type=checkbox]"))) i.checked = false;
    };
  }
  return {
    open() {
      $("#settings-where").textContent = where();
      draw();
      dialog.showModal();
    },
  };
}
