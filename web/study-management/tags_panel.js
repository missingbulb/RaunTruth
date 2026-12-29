// The tags pane of Study Setup's Images & Models (req/setup/tags-panel): every tag and, under a heading of their own, every hidden tag
// (req/shell/data/hidden-tags), each with the number of images carrying it, one row a tag. A click on a tag selects its images, with Ctrl
// or Shift beside the selection; beside it a pencil renames it, a bin takes it off every image and an eye makes it a hidden tag, or a tag
// members see again. It draws what Data Management hands it and says what the person did through `on`.
"use strict";
import { el, html, setHTML } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
import { HIDDEN_TAGS } from "../formats/tags.js";
/** @import { Query } from "../shell/page.js" */
/** @import { TagKind } from "../formats/tags.js" */

/**
 * What the person did in the pane: a tag's images selected ("none" the images with no tag), beside the selection with add
 * @typedef {{ select(kind: TagKind | "none", tag: string | null, add: boolean): void, rename(kind: TagKind, tag: string): void,
 *   takeOff(kind: TagKind, tag: string, n: number): void, kind(tag: string, hide: boolean): void }} TagActions
 */
/**
 * What the pane shows: the counts of each kind, and of a tag held as either; the images carrying no tag
 * @typedef {{ tags: Map<string, number>, hidden: Map<string, number>, either: Map<string, number>, untagged: number, editable: boolean }} TagsShown
 */

const svg = (/** @type {import("../base/dom.js").Markup} */ body) => html`<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const PENCIL = svg(html`<path d="M10.5 2.5l3 3-8 8H2.5v-3z"/><path d="M9 4l3 3"/>`);
const BIN = svg(html`<path d="M2.5 4.5h11"/><path d="M6 4.5V2.5h4v2"/><path d="M4 4.5l.7 9h6.6l.7-9"/>`);
const EYE = svg(html`<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>`);
const EYE_OFF = svg(html`<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 13.5l11-11"/>`);

/**
 * @param {{ $: Query, on: TagActions }} deps
 */
export function tagsPanel({ $, on }) {
  const lists = { tags: $("#tags-list"), [HIDDEN_TAGS]: $("#hidden-tags-list") };
  const add = (/** @type {MouseEvent} */ e) => e.ctrlKey || e.metaKey || e.shiftKey;

  /** @param {string} cls @param {import("../base/dom.js").Markup} icon @param {string} label @param {() => void} act */
  const tool = (cls, icon, label, act) => {
    const b = el("button", { type: "button", className: "tag-tool " + cls, "data-log": cls, "aria-label": label, help: label });
    setHTML(b, icon);
    b.onclick = act;
    return b;
  };

  // a row: the tag and its count, which select its images; while the study may be changed, its pencil, bin and eye. The bin counts every
  // image holding the tag, as either kind, since it takes the string off them all
  /** @param {TagKind} kind @param {string} tag @param {number} n @param {TagsShown} shown */
  function row(kind, tag, n, shown) {
    const visible = kind === "tags", all = shown.either.get(tag) ?? n;
    const line = el("div", { className: "tag-row", "data-id": `${kind}|${tag}` });
    line.dataset.tag = tag; line.dataset.kind = kind;
    const pick = el("button", { type: "button", className: "tag-pick", "data-log": "tag" }, el("span", { className: "tag-name" + (visible ? "" : " off-page") }, tag), el("span", { className: "n" }, String(n)));
    pick.onclick = (e) => on.select(kind, tag, add(e));
    line.append(pick);
    if (shown.editable) {
      line.append(tool("tag-rename", PENCIL, `Rename ${tag}`, () => on.rename(kind, tag)));
      line.append(tool("tag-take-off", BIN, all === 1 ? `Take ${tag} off its 1 image` : `Take ${tag} off all ${all} images`, () => on.takeOff(kind, tag, all)));
      const eye = tool("tag-kind", visible ? EYE : EYE_OFF, visible ? `Make ${tag} hidden` : `Make ${tag} a tag members see`, () => on.kind(tag, visible));
      eye.setAttribute("aria-pressed", String(!visible));
      line.append(eye);
    }
    return line;
  }

  /** @param {TagKind} kind @param {Map<string, number>} counts @param {TagsShown} shown */
  const rowsOf = (kind, counts, shown) => [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([t, n]) => row(kind, t, n, shown));

  return {
    /** @param {TagsShown} shown */
    draw(shown) {
      const none = el("button", { type: "button", className: "tag-pick tag-none", "data-log": "no-tags" }, el("span", { className: "tag-name" }, "No tags"), el("span", { className: "n" }, String(shown.untagged)));
      none.onclick = (e) => on.select("none", null, add(e));
      redraw(lists.tags, ...rowsOf("tags", shown.tags, shown), ...(shown.untagged ? [el("div", { className: "tag-row tag-untagged", "data-id": "none|" }, none)] : []));
      redraw(lists[HIDDEN_TAGS], ...rowsOf(HIDDEN_TAGS, shown.hidden, shown));
    },
    clear() { lists.tags.replaceChildren(); lists[HIDDEN_TAGS].replaceChildren(); },
  };
}
