// What Study Settings' sub-tabs share (req/setup/settings): a row of a label and its control, a refusal said beside the field, and the
// one write of the settings file that keeps every other key, said on the status line once it is in.
"use strict";
import { work } from "../base/pending.js";
import { setStudy } from "../storage/study_root.js";
import { refusalKnown } from "../storage/outcomes.js";
import { refuse } from "../formats/save_policy.js";
/** @import { Lent } from "./setup_parts.js" */
/** @import { SettingsDoc, StudySettings } from "../storage/study_root.js" */

// <div class="set-row"> holding the label, for the control `control` when it has an id, and the control
/**
 * @param {string} label
 * @param {HTMLElement} control
 */
export function row(label, control) {
  const r = Object.assign(document.createElement("div"), { className: "set-row" });
  const l = Object.assign(document.createElement(control.id ? "label" : "span"), { className: "set-label", textContent: label });
  if (control.id) /** @type {HTMLLabelElement} */ (l).htmlFor = control.id;
  r.append(l, control);
  return r;
}

// a refusal's place: msg holds the sentence while a field is marked invalid, until the next value is taken
/** @param {HTMLElement} msg */
export function refusal(msg) {
  return {
    /** @param {Element} field @param {string} why */
    refuse(field, why) { msg.textContent = why; msg.hidden = false; field.setAttribute("aria-invalid", "true"); },
    /** @param {Element} [field] */
    clear(field) { msg.textContent = ""; msg.hidden = true; field?.removeAttribute("aria-invalid"); },
  };
}

// the write under way: each writes the file whole, so two at once would each undo the other's change
/** @type {Promise<unknown>} */
let last = Promise.resolve();

// per root and key, the last write that failed: what it was to put there, and over what
/** @type {Map<string, { asked: unknown, seen: unknown }>} */
const failed = new Map();
const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);

// write(changes, said, seen) puts changes over the settings file's keys in one write and says `said` once it is saved; it gives what the file
// holds then, or null for a study with no root or a write the store refused, which the status line says as it fails. seen: what the
// page showed under each key as the person changed it; where the file holds something else by now nothing is written, and the page
// shows what the file holds. Writes go one
// after another, in the order they were asked for.
/**
 * @param {Pick<Lent, "remote" | "account" | "place" | "calls" | "settingsMoved">} lent
 * @returns {(changes: SettingsDoc, said: string, seen: Record<string, unknown>) => Promise<StudySettings | null>}
 */
export function settingsWriter({ remote, account, place, calls, settingsMoved }) {
  const writer = remote.writer(account);
  return work.counting("the study's settings saved", (/** @type {SettingsDoc} */ changes, /** @type {string} */ said, /** @type {Record<string, unknown>} */ seen) => {
    const root = place.root();
    if (!root) return Promise.resolve(null);
    const write = async () => {
      // made over a change of the page's own that was never saved, it goes over what that one was to go over
      const over = Object.fromEntries(Object.entries(seen).map(([k, v]) => { const f = failed.get(`${root} ${k}`); return [k, f && same(f.asked, v) ? f.seen : v]; }));
      try {
        const saved = await calls.saving("store", said, () => setStudy({ reader: place.reader, writer, root, changes, onEdited: refuse(over, { writeFirst: true }) }).settle("setup.settings", {
          ok: ({ value }) => value, missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; },
        }));
        for (const k of Object.keys(over)) failed.delete(`${root} ${k}`);
        return saved;
      } catch (e) {
        console.warn("the study's settings were not saved:", e);
        const why = refusalKnown(e), edited = why?.kind === "changed" && !!why.edited;
        for (const k of Object.keys(over)) if (edited) failed.delete(`${root} ${k}`); else failed.set(`${root} ${k}`, { asked: changes[k], seen: over[k] });
        if (edited) await settingsMoved();
        return null;
      }
    };
    return /** @type {Promise<StudySettings | null>} */ (last = last.then(write));
  });
}
