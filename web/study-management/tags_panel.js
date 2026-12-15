// The tags pane of Study Setup's Images & Models (req/setup/tags-panel): every tag and, under a heading of their own, every hidden tag
// (req/shell/data/hidden-tags), each with the number of images carrying it, one row a tag. A click filters the list to its images; each
// has a ⋯ menu: Show only these images, Hide these images from members, Rename…, Take off all N images…; a hidden tag's holds the first,
// Rename… and Take off all alone. It draws what Data Management hands it and says what the person did through `on`.
"use strict";
import { el } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
import { HIDDEN_TAGS } from "../formats/tags.js";
/** @import { Query } from "../shell/page.js" */
/** @import { TagKind } from "../formats/tags.js" */

/**
 * What the person did in the pane: the filter's keys ("tags|x", "hidden_tags|x", "none|") toggled together, or made the only ones
 * @typedef {{ filter(keys: string[], only?: boolean): void, hide(tag: string, on: boolean): void,
 *   rename(kind: TagKind, tag: string): void, takeOff(kind: TagKind, tag: string, n: number): void }} TagActions
 */
/**
 * What the pane shows: the counts of each kind, and of a tag held as either; the images carrying no tag, the hide rules, the filter on
 * @typedef {{ tags: Map<string, number>, hidden: Map<string, number>, either: Map<string, number>, untagged: number, hide: string[], filter: Set<string>, editable: boolean }} TagsShown
 */

const EYE = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 13.5l11-11"/></svg>';

/**
 * @param {{ $: Query, menus: (root: ParentNode) => void, on: TagActions }} deps
 */
export function tagsPanel({ $, menus, on }) {
  const lists = { tags: $("#tags-list"), [HIDDEN_TAGS]: $("#hidden-tags-list") };

  /** @param {string} label @param {() => void} act @param {{ checked?: boolean, danger?: boolean }} [o] */
  const item = (label, act, { checked, danger } = {}) => {
    const b = el("button", { type: "button", className: "item" + (danger ? " danger" : ""), role: checked === undefined ? "menuitem" : "menuitemcheckbox" }, label);
    if (checked !== undefined) b.setAttribute("aria-checked", String(checked));
    b.onclick = (e) => { /** @type {HTMLDetailsElement} */ (/** @type {HTMLElement} */ (e.currentTarget).closest("details")).open = false; act(); };
    return b;
  };

  // a row: the tag, its count and mark, its menu; a click on it filters the list by it. Take off all counts every image holding the
  // tag, as either kind, since it takes the string off them all
  /** @param {TagKind} kind @param {string} tag @param {number} n @param {TagsShown} shown */
  function row(kind, tag, n, shown) {
    const visible = kind === "tags", key = `${kind}|${tag}`, pressed = shown.filter.has(key), all = shown.either.get(tag) ?? n;
    const hidden = visible && shown.hide.includes(tag);
    const line = el("div", { className: "tag-row tag-word", "data-id": key });
    line.dataset.tag = tag; line.dataset.kind = kind;
    const pick = el("button", { type: "button", className: "tag-pick", "aria-pressed": String(pressed) });
    pick.append(el("span", { className: "tag-name" + (visible ? "" : " off-page") }, tag));
    if (hidden) { const m = el("span", { className: "tag-mark hide-mark", help: "Hidden from members" }); m.innerHTML = EYE; pick.append(m); }
    pick.append(el("span", { className: "n" }, String(n)));
    pick.onclick = () => on.filter([key]);
    const menu = el("details", { className: "menu tag-menu" }), pop = el("div", { className: "pop", role: "menu" });
    menu.append(el("summary", { "aria-label": `More for ${tag}`, help: `More for ${tag}` }, "⋯"), pop);
    pop.append(item("Show only these images", () => on.filter([key], true)));
    if (shown.editable) {
      if (visible) pop.append(item("Hide these images from members", () => on.hide(tag, !hidden), { checked: hidden }));
      pop.append(item("Rename…", () => on.rename(kind, tag)));
      if (all) pop.append(item(all === 1 ? "Take off all 1 image…" : `Take off all ${all} images…`, () => on.takeOff(kind, tag, all), { danger: true }));
    }
    line.append(pick, menu);
    return line;
  }

  // a kind's rows, by tag; a hide rule's tag listed even at 0
  /** @param {TagKind} kind @param {Map<string, number>} counts @param {TagsShown} shown */
  function rowsOf(kind, counts, shown) {
    const all = new Map(counts);
    if (kind === "tags") for (const r of shown.hide) if (!all.has(r)) all.set(r, 0);
    return [...all].sort(([a], [b]) => a.localeCompare(b)).map(([t, n]) => row(kind, t, n, shown));
  }

  return {
    /** @param {TagsShown} shown */
    draw(shown) {
      const none = el("button", { type: "button", className: "tag-pick tag-none", "aria-pressed": String(shown.filter.has("none|")) }, el("span", { className: "tag-name" }, "No tags"), el("span", { className: "n" }, String(shown.untagged)));
      none.onclick = () => on.filter(["none|"]);
      redraw(lists.tags, ...rowsOf("tags", shown.tags, shown), ...(shown.untagged ? [el("div", { className: "tag-row tag-untagged", "data-id": "none|" }, none)] : []));
      redraw(lists[HIDDEN_TAGS], ...rowsOf(HIDDEN_TAGS, shown.hidden, shown));
      menus($("#tags-pane"));
    },
    clear() { lists.tags.replaceChildren(); lists[HIDDEN_TAGS].replaceChildren(); },
  };
}
