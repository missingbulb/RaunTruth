// The tag dialog of Study Setup's Images & Models (req/setup/tags-panel): one dialog in two modes, a tag renamed and a tag
// taken off every image, each asking what it needs (the new name, or a yes naming the count) and handing it to go. A name typed is
// refused here, saying why, before anything is written; the dialog stays open until go is done, saying why go refused or failed, what was
// typed kept.
"use strict";
import { parseTag, TAG_LENGTH } from "../formats/tags.js";
import { composing } from "../base/composing.js";
/** @import { Query } from "../shell/page.js" */

/**
 * What the dialog is asked: its mode and what that mode names; go is handed the tag, and answers why it was not done, or null
 * @typedef {{ go: (got: { tag: string }) => Promise<string | null | undefined> | string | null | undefined } & (
 *   { mode: "rename", tag: string, hidden: boolean } | { mode: "takeoff", tag: string, hidden: boolean, n: number })} TagAsk
 */

/** @param {{ $: Query }} deps */
export function tagDialog({ $ }) {
  const dlg = /** @type {HTMLDialogElement} */ ($("#tag-dlg")), text = /** @type {HTMLInputElement} */ ($("#tag-dlg-text"));
  const msg = $("#tag-dlg-msg"), go = /** @type {HTMLButtonElement} */ ($("#tag-dlg-go"));
  text.maxLength = TAG_LENGTH;
  /** @type {TagAsk | null} */
  let asked = null;
  const images = (/** @type {number} */ n) => (n === 1 ? "1 image" : `${n} images`);
  /** @param {string} t */
  const refuse = (t) => { msg.textContent = t; msg.hidden = !t; };

  async function send() {
    const a = asked;
    if (!a || go.disabled) return;
    let got;
    if (a.mode === "takeoff") got = { tag: a.tag };
    else {
      const parsed = parseTag(text.value);
      if (parsed.error) return refuse(parsed.error);
      got = { tag: /** @type {string} */ (parsed.tag) };
      if (a.mode === "rename" && got.tag === a.tag) return refuse("Type the tag's new name.");
    }
    refuse("");
    go.disabled = true;
    let why;
    try { why = await a.go(got); } finally { go.disabled = false; }
    if (asked !== a) return;
    if (why) return refuse(why);
    asked = null;
    dlg.close();
  }
  go.onclick = send;
  text.onkeydown = (e) => { if (e.key === "Enter" && !composing(e)) { e.preventDefault(); send(); } };
  dlg.addEventListener("close", () => { asked = null; });

  return {
    /** @param {TagAsk} a */
    open(a) {
      asked = a;
      refuse("");
      const typing = a.mode !== "takeoff";
      text.hidden = !typing; text.value = a.mode === "rename" ? a.tag : "";
      $("#tag-dlg-title").textContent = a.mode === "rename" ? `Rename ${a.tag}` : `Take ${a.tag} off all ${images(a.n)}?`;
      go.textContent = a.mode === "rename" ? "Rename" : "Take off";
      dlg.showModal();
    },
  };
}
