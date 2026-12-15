// The tags pane of Study Setup's Images & Models (req/setup/tags-panel): every tag and, under a heading of their own, every hidden tag
// (req/shell/data/hidden-tags), each with the number of images carrying it, a multi-value tag a heading over its values. A click filters
// the list to its images; each has a ⋯ menu: Show only these images, Hide these images from members, Group Open Image by this tag (a
// multi-value tag's heading), Rename…, Take off all N images…; a hidden tag's holds the first, Rename… and Take off all alone. It draws
// what Data Management hands it and says what the person did through `on`.
"use strict";
import { el } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
import { nameOf, HIDDEN_TAGS } from "../formats/tags.js";
/** @import { Query } from "../shell/page.js" */
/** @import { TagKind } from "../formats/tags.js" */

/**
 * What the person did in the pane: the filter's keys ("tags|x", "hidden_tags|x", "none|") toggled together, or made the only ones
 * @typedef {{ filter(keys: string[], only?: boolean): void, hide(tag: string, on: boolean): void, group(name: string, on: boolean): void,
 *   rename(kind: TagKind, tag: string): void, takeOff(kind: TagKind, tag: string, n: number): void }} TagActions
 */
/**
 * What the pane shows: the counts of each kind, the images carrying no tag, the hide rules and grouping, the filter on
 * @typedef {{ tags: Map<string, number>, hidden: Map<string, number>, untagged: number, hide: string[], group: string | null, filter: Set<string>, editable: boolean }} TagsShown
 */

const EYE = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 13.5l11-11"/></svg>';
const GROUPED = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 3.5h12M4 6.5h10M4 9.5h10M2 12.5h12"/></svg>';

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

  // a row: the tag or the name, its count and marks, its menu; a click on it filters the list by keys
  /**
   * @param {{ kind: TagKind, tag: string, label: string, n: number, keys: string[], cls: string, shown: TagsShown, heading?: boolean }} r
   */
  function row({ kind, tag, label, n, keys, cls, shown, heading }) {
    const visible = kind === "tags", pressed = keys.length > 0 && keys.every((k) => shown.filter.has(k));
    const hidden = visible && shown.hide.includes(tag), grouped = visible && heading && shown.group === tag;
    const line = el("div", { className: `tag-row ${cls}`, "data-id": `${kind}|${tag}` });
    line.dataset.tag = tag; line.dataset.kind = kind;
    const pick = el("button", { type: "button", className: "tag-pick", "aria-pressed": String(pressed) });
    pick.append(el("span", { className: "tag-name" + (visible ? "" : " off-page") }, label));
    if (hidden) { const m = el("span", { className: "tag-mark hide-mark", help: "Hidden from members" }); m.innerHTML = EYE; pick.append(m); }
    if (grouped) { const m = el("span", { className: "tag-mark group-mark", help: "Open Image groups by this tag" }); m.innerHTML = GROUPED; pick.append(m); }
    pick.append(el("span", { className: "n" }, String(n)));
    pick.onclick = () => on.filter(keys);
    const menu = el("details", { className: "menu tag-menu" }), pop = el("div", { className: "pop", role: "menu" });
    menu.append(el("summary", { "aria-label": `More for ${tag}`, help: `More for ${tag}` }, "⋯"), pop);
    pop.append(item("Show only these images", () => on.filter(keys, true)));
    if (shown.editable) {
      if (visible) pop.append(item("Hide these images from members", () => on.hide(tag, !hidden), { checked: hidden }));
      if (visible && heading) pop.append(item("Group Open Image by this tag", () => on.group(tag, !grouped), { checked: !!grouped }));
      pop.append(item("Rename…", () => on.rename(kind, tag)));
      if (n) pop.append(item(n === 1 ? "Take off all 1 image…" : `Take off all ${n} images…`, () => on.takeOff(kind, tag, n), { danger: true }));
    }
    line.append(pick, menu);
    return line;
  }

  // a kind's rows: its words, then each multi-value tag as a heading over its values; a hide rule's tag listed even at 0
  /** @param {TagKind} kind @param {Map<string, number>} counts @param {TagsShown} shown */
  function rowsOf(kind, counts, shown) {
    const all = new Map(counts);
    if (kind === "tags") for (const r of shown.hide) if (!all.has(r) && nameOf(r) !== null) all.set(r, 0);
    /** @type {Map<string, [string, number][]>} */
    const names = new Map(), /** @type {[string, number][]} */ words = [];
    for (const [t, n] of [...all].sort(([a], [b]) => a.localeCompare(b))) {
      const name = nameOf(t);
      if (name) names.set(name, [...(names.get(name) || []), [t, n]]); else words.push([t, n]);
    }
    if (kind === "tags") for (const r of shown.hide) if (nameOf(r) === null && !all.has(r) && !names.has(r)) words.push([r, 0]);
    /** @type {HTMLElement[]} */
    const out = [];
    for (const [name, values] of [...names].sort(([a], [b]) => a.localeCompare(b))) {
      const keys = values.map(([t]) => `${kind}|${t}`), total = values.reduce((s, [, n]) => s + n, 0);
      out.push(row({ kind, tag: name, label: name, n: total, keys, cls: "tag-name-row", shown, heading: true }));
      for (const [t, n] of values) out.push(row({ kind, tag: t, label: t.slice(name.length + 1), n, keys: [`${kind}|${t}`], cls: "tag-value", shown }));
    }
    for (const [t, n] of words) out.push(row({ kind, tag: t, label: t, n, keys: [`${kind}|${t}`], cls: "tag-word", shown }));
    return out;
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
