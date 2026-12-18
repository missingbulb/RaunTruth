// The Settings dialog (req/shell/account/settings): every setting that follows the user, each with a control, saved together. It knows the
// settings only as the fields the shell hands it: {key, label, kind, ...}, kind one of
//   choice  options [[value, label]], fallback: a select;           toggle  on, off, fallback, label: a checkbox;
//   text    a text box, empty forgets it;                           map     {name: text}: a text box per name;
//   set     [string]: a tick per entry, cleared to drop it;         list    [object], name(entry): the same, by name;
//   device  entries(): [{key, label, size}], other keys the browser keeps: a tick each, cleared to forget it on Save, and Clear all, which forgets them at once;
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
 * @typedef {FieldBase & { kind: "text" | "map" | "set" }} PlainField
 * @typedef {FieldBase & { kind: "list", name(entry: { readonly [key: string]: unknown }): string }} ListField
 * @typedef {FieldBase & { kind: "device", entries(): { key: string, label: string, size: string }[] }} DeviceField
 * @typedef {ChoiceField | ToggleField | PlainField | ListField | DeviceField} SettingField
 */

/**
 * @param {{ dialog: HTMLDialogElement, fields: () => SettingField[], get: (key: string) => string | null,
 *   set: (key: string, value: string | null) => void, where: () => string, saved: () => void, cleared: () => void }} deps
 */
export function settingsDialog({ dialog, fields, get, set, where, saved, cleared }) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  /** @type {(f: SettingField) => unknown} */
  const parse = (f) => {
    const raw = get(f.key);
    if (raw === null) return undefined;
    if (f.raw) return raw;
    try { return JSON.parse(raw); } catch { return undefined; }
  };

  /** @param {SettingField} f */
  function row(f) {
    const v = parse(f), name = attrs({ name: f.key });
    /** @type {(value: string, label: string, on: boolean) => Markup} */
    const box = (value, label, on) => html`<label class="tick"><input type="checkbox" ${name} value="${value}" ${attrs({ checked: on })}> ${label}</label>`;
    let control;
    if (f.kind === "choice") {
      const now = v === undefined ? f.fallback : v;
      control = html`<select ${name} aria-label="${f.label}">${f.options.map(([o, l]) => html`<option value="${o}" ${attrs({ selected: o === now })}>${l}</option>`)}</select>`;
    } else if (f.kind === "toggle") {
      return html`<div class="setting">${box("", f.label, (v === undefined ? f.fallback : v) === f.on)}</div>`;
    } else if (f.kind === "text") {
      control = html`<input type="text" ${name} aria-label="${f.label}" value="${/** @type {string} */ (v || "")}" spellcheck="false">`;
    } else if (f.kind === "device") {
      const items = f.entries();
      control = items.length ? html`${items.map((e) => html`<label class="tick"><input type="checkbox" ${name} value="${e.key}" checked> ${e.label} <span class="dim">${e.size}</span></label>`)}<button type="button" class="link" data-clear="${f.key}">Clear all</button>`
        : html`<span class="dim">None</span>`;
    } else if (f.kind === "map") {
      const entries = Object.entries(/** @type {{ [study: string]: string }} */ (v || {}));
      control = entries.length ? entries.map(([k, t]) => html`<label class="sub">${k} <input type="text" ${name} data-study="${k}" value="${t}" spellcheck="false"></label>`) : html`<span class="dim">None yet</span>`;
    } else {
      const items = Array.isArray(v) ? v : [];
      control = items.length ? items.map((e, i) => box(f.kind === "set" ? e : String(i), f.kind === "set" ? e : (/** @type {ListField} */ (f)).name(e), true)) : html`<span class="dim">None yet</span>`;
    }
    // an entry of a list holds what the user named or opened: logged by the list's name (req/shell/report/action-log)
    const own = attrs({ "data-log-as": ["text", "choice"].includes(f.kind) ? null : `an entry of “${f.label}”` });
    return html`<div class="setting"><span class="name">${f.label}</span><div class="control" ${own}>${control}</div></div>`;
  }

  // what the dialog now says each field holds, as the browser would keep it: null to forget it
  /**
   * @param {SettingField} f
   * @returns {string | null}
   */
  function value(f) {
    const inputs = [.../** @type {NodeListOf<HTMLInputElement>} */ (dialog.querySelectorAll(`[name="${CSS.escape(f.key)}"]`))];
    const keep = (/** @type {unknown} */ v) => /** @type {string} */ (f.raw ? v : JSON.stringify(v));
    // a setting never set and left as it shows stays unset
    const chosen = (/** @type {Settable} */ v) => (v === "" || (get(f.key) === null && v === (/** @type {ChoiceField | ToggleField} */ (f)).fallback) ? null : keep(v));
    if (f.kind === "choice") return chosen(inputs[0].value);
    if (f.kind === "toggle") return chosen(inputs[0].checked ? f.on : f.off);
    if (f.kind === "text") return inputs[0].value.trim() ? keep(inputs[0].value.trim()) : null;
    const before = parse(f);
    if (f.kind === "map") {
      if (!inputs.length) return get(f.key);
      /** @type {{ [study: string]: string }} */
      const out = {};
      for (const i of inputs) if (i.value.trim()) out[/** @type {string} */ (i.dataset.study)] = i.value.trim();
      return keep(out);
    }
    if (!inputs.length) return get(f.key);
    return keep(f.kind === "set" ? inputs.filter((i) => i.checked).map((i) => i.value) : (/** @type {unknown[]} */ (before)).filter((_, n) => inputs[n].checked));
  }

  $("#settings-cancel").onclick = () => dialog.close();
  $("#settings-save").onclick = () => {
    for (const f of fields()) {
      if (f.kind === "device") {
        for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (dialog.querySelectorAll(`[name="${CSS.escape(f.key)}"]`))) if (!i.checked) set(i.value, null);
        continue;
      }
      const now = value(f);
      if (now !== get(f.key)) set(f.key, now);
    }
    dialog.close();
    saved();
  };
  // Clear all forgets what the device kept at once, with no Save, and says so
  function draw() {
    redrawHTML($("#settings-list"), html`${fields().map(row)}`);
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (dialog.querySelectorAll("[data-clear]"))) b.onclick = () => {
      for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (dialog.querySelectorAll(`[name="${CSS.escape(/** @type {string} */ (b.dataset.clear))}"]`))) set(i.value, null);
      draw();
      cleared();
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
