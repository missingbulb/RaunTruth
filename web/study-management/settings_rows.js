// What Study Settings' sub-tabs share (req/setup/settings): a row of a label and its control, a refusal said beside the field, and the
// one write of the settings file that keeps every other key, said on the status line once it is in.
"use strict";
import { work } from "../shared/pending.js";
import { setStudy } from "../shared/study_root.js";

// <div class="set-row"> holding the label, for the control `control` when it has an id, and the control
export function row(label, control) {
  const r = Object.assign(document.createElement("div"), { className: "set-row" });
  const l = Object.assign(document.createElement(control.id ? "label" : "span"), { className: "set-label", textContent: label });
  if (control.id) l.htmlFor = control.id;
  r.append(l, control);
  return r;
}

// a refusal's place: msg holds the sentence while a field is marked invalid, until the next value is taken
export function refusal(msg) {
  return {
    refuse(field, why) { msg.textContent = why; msg.hidden = false; field.setAttribute("aria-invalid", "true"); },
    clear(field) { msg.textContent = ""; msg.hidden = true; field?.removeAttribute("aria-invalid"); },
  };
}

// the write under way: each write reads the file and writes it whole, so two at once would each undo the other's change
let last = Promise.resolve();

// write(changes, said) puts changes over the settings file's keys in one write and says `said` once it is saved; it gives what the file
// holds then, or null for a study with no root or a write the store refused, which the status line says as it fails. Writes go one
// after another, in the order they were asked for.
export function settingsWriter({ remote, account, place, calls }) {
  const writer = remote.writer(account);
  return work.counting("the study's settings saved", (changes, said) => {
    const root = place.root();
    if (!root) return Promise.resolve(null);
    const write = async () => {
      try { return await calls.saving("store", said, () => setStudy({ reader: place.reader, writer, root, changes })); } catch (e) { console.warn("the study's settings were not saved:", e); return null; }
    };
    return (last = last.then(write));
  });
}
