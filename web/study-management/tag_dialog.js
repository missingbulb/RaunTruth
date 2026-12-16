// The tag dialog of Study Setup's Images & Models (req/setup/batch, req/setup/tags-panel): one dialog in five modes, a tag added to the
// images selected, one of their tags taken off them, a folder's tag, a tag renamed, and a tag taken off every image, each asking what it
// needs (the tag typed and its kind, the tag to take off, the new name, or a yes naming the count) and handing it to go. A tag typed is
// refused here, saying why, before anything is written; the dialog stays open until go is done, saying why go refused or failed, what was
// typed kept.
"use strict";
import { el } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
import { parseTag, HIDDEN_TAGS } from "../formats/tags.js";
/** @import { Query } from "../shell/page.js" */
/** @import { TagKind } from "../formats/tags.js" */

/**
 * What the dialog is asked: its mode and what that mode names; go is handed the tag and its kind, and answers why it was not done, or null
 * @typedef {{ go: (got: { tag: string, hidden: boolean }) => Promise<string | null | undefined> | string | null | undefined } & (
 *   { mode: "add", n: number } | { mode: "untag", n: number, choices: { tag: string, hidden: boolean }[] } | { mode: "folder", name: string }
 *   | { mode: "rename", tag: string, hidden: boolean } | { mode: "takeoff", tag: string, hidden: boolean, n: number })} TagAsk
 */

// known(text): the kind the study holds the text typed as, null for a new tag, which the Hidden tag box shows and cannot change
/** @param {{ $: Query, known: (text: string) => TagKind | null }} deps */
export function tagDialog({ $, known }) {
  const dlg = /** @type {HTMLDialogElement} */ ($("#tag-dlg")), text = /** @type {HTMLInputElement} */ ($("#tag-dlg-text")), pick = $("#tag-dlg-pick");
  const hiddenRow = $("#tag-dlg-hidden-row"), hidden = /** @type {HTMLInputElement} */ ($("#tag-dlg-hidden")), msg = $("#tag-dlg-msg"), go = /** @type {HTMLButtonElement} */ ($("#tag-dlg-go"));
  /** @type {TagAsk | null} */
  let asked = null;
  const images = (/** @type {number} */ n) => (n === 1 ? "1 image" : `${n} images`);
  /** @param {string} t */
  const refuse = (t) => { msg.textContent = t; msg.hidden = !t; };

  async function send() {
    const a = asked;
    if (!a || go.disabled) return;
    let got;
    if (a.mode === "untag") {
      const on = /** @type {HTMLInputElement | null} */ (pick.querySelector("input:checked"));
      if (!on) return refuse("Choose a tag to take off.");
      got = { tag: /** @type {string} */ (on.value), hidden: on.dataset.kind === "hidden" };
    } else if (a.mode === "takeoff") got = { tag: a.tag, hidden: a.hidden };
    else {
      const parsed = parseTag(text.value);
      if (parsed.error) return refuse(parsed.error);
      got = { tag: /** @type {string} */ (parsed.tag), hidden: a.mode === "rename" ? a.hidden : hidden.checked };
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
  // the box as the owner left it, for a tag the study does not hold
  let chosen = false;
  hidden.onchange = () => { if (!hidden.disabled) chosen = hidden.checked; };
  const kindShown = () => { const k = known(text.value); hidden.disabled = !!k; hidden.checked = k ? k === HIDDEN_TAGS : chosen; };
  text.oninput = kindShown;
  go.onclick = send;
  text.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } };
  dlg.addEventListener("close", () => { asked = null; });

  return {
    /** @param {TagAsk} a */
    open(a) {
      asked = a;
      refuse("");
      const typing = a.mode === "add" || a.mode === "folder" || a.mode === "rename";
      text.hidden = !typing; text.value = a.mode === "rename" ? a.tag : "";
      text.setAttribute("aria-label", a.mode === "rename" ? "The tag's new name" : "The tag");
      hiddenRow.hidden = !(a.mode === "add" || a.mode === "folder"); chosen = false; kindShown();
      $("#tag-dlg-title").textContent = a.mode === "add" ? `Add a tag to ${images(a.n)}` : a.mode === "untag" ? `Take a tag off ${images(a.n)}`
        : a.mode === "folder" ? `Tag every image in ${a.name}` : a.mode === "rename" ? `Rename ${a.tag}` : `Take ${a.tag} off all ${images(a.n)}?`;
      $("#tag-dlg-what").textContent = a.mode === "folder" ? "Images added to the folder later get it too." : "";
      $("#tag-dlg-what").hidden = a.mode !== "folder";
      go.textContent = a.mode === "add" ? "Add" : a.mode === "folder" ? "Tag" : a.mode === "rename" ? "Rename" : "Take off";
      redraw(pick, ...(a.mode === "untag" ? a.choices.map((c, k) => {
        const r = el("input", { type: "radio", name: "tag-dlg-choice", value: c.tag, checked: k === 0 });
        r.dataset.kind = c.hidden ? "hidden" : "tag";
        return el("label", { className: "tag-choice" }, r, el("span", { className: "tag-chip" + (c.hidden ? " off-page" : "") }, c.tag));
      }) : []));
      pick.hidden = a.mode !== "untag";
      if (a.mode === "untag" && !a.choices.length) refuse("The selected images hold no tag of their own.");
      dlg.showModal();
      (typing ? text : go).focus();
    },
  };
}
