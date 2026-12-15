// The detail pane of Study Setup's Images & Models (req/setup/images-models): what is selected. One image: its larger picture, its folder,
// size and model's facts, its tags and hidden tags (a folder's in words beside it), a field adding either kind, its description, the
// links to it on the study page and in the store, the two links to copy (req/setup/image) and Lock on the study page; several: the tags on
// all of them, those on some with a press giving them to the rest, and a field adding a tag to them all; none, one dim line.
"use strict";
import { el } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
import { HIDDEN_TAGS } from "../formats/tags.js";
import { tagChip, ownChip, inStore, openPage, day } from "./images_list.js";
/** @import { Query } from "../shell/page.js" */
/** @import { TagKind } from "../formats/tags.js" */
/** @import { ImageRow } from "./images_list.js" */

/**
 * What the person did in the pane; tag and tagMany answer why a tag was refused or not saved, or null
 * @typedef {{ tag(id: string, text: string, o: { hidden: boolean }): Promise<string | null>, untag(id: string, tag: string, o: { hidden: boolean }): void,
 *   describe(id: string, text: string): void, tagMany(ids: string[], text: string, kind: TagKind): Promise<string | null>, untagMany(ids: string[], tag: string, kind: TagKind): void }} DetailActions
 */

const NONE = "—";
const dash = (/** @type {unknown} */ v) => (v == null || v === "" ? NONE : String(v));

/**
 * @param {{ $: Query, sizeText: (n: number) => string, status: (text: string, err?: boolean) => void, short: string,
 *   picture: (id: string) => string | null | undefined, known: (text: string) => TagKind | null, on: DetailActions }} deps
 */
export function detailPane({ $, sizeText, status, short, picture, known, on }) {
  const pane = $("#detail-pane");
  // what the pane shows now, to draw it again only when that changes
  let shownAs = "";
  // the element a handler was called on: a redraw keeps the nodes on the page and gives them the new nodes' handlers, so a handler
  // reaches what it acts on from there, never through the nodes it was made beside
  const live = (/** @type {Event} */ e) => /** @type {HTMLElement} */ (e.currentTarget);
  // the message line of the pane on the page
  const saysIn = (/** @type {Event} */ e) => /** @type {HTMLElement} */ (live(e).closest(".detail")?.querySelector(".tags-msg"));

  // a link to the image, or to the image with its model, copied by a click (req/setup/image)
  /** @param {string} href @param {boolean} withModel */
  function copyLink(href, withModel) {
    const a = el("a", { className: "copy-link", href, textContent: new URL(href, location.href).pathname + new URL(href, location.href).hash });
    a.dataset.logAs = withModel ? "the link to an image and its model" : "the link to an image";
    a.setAttribute("aria-label", withModel ? "Copy the link to the image with its model" : "Copy the link to the image");
    a.onclick = (e) => {
      e.preventDefault();
      navigator.clipboard.writeText(/** @type {HTMLAnchorElement} */ (live(e)).href).then(() => status("Link copied."), () => status("Could not copy the link.", true));
    };
    return a;
  }
  // a field a tag is typed in, Hidden tag beside it, and its button; typed: what the field held, kept through a redraw. A tag the study
  // holds shows its kind in the box, which then cannot change it. Once add answers, the field and the box are cleared, or what was typed
  // is put back and why it was not added said in the pane's line, as an error
  /** @param {string} placeholder @param {(text: string, hidden: boolean) => Promise<string | null>} add @param {{ text: string, hidden: boolean }} typed */
  function adder(placeholder, add, typed) {
    const wrap = el("div", { className: "tags-add-row" });
    const input = el("input", { className: "tags-add", type: "text", spellcheck: false, autocomplete: "off", placeholder, value: typed.text, "aria-label": placeholder });
    input.dataset.needsNetwork = ""; input.dataset.logAs = "a tag typed to add";
    const hidden = el("input", { type: "checkbox", className: "tags-add-hidden", checked: typed.hidden });
    // the box as the owner left it, for a tag the study does not hold
    hidden.dataset.chosen = String(typed.hidden);
    /** @param {HTMLInputElement} field @param {HTMLInputElement} box */
    const kindShown = (field, box) => { const k = known(field.value); box.disabled = !!k; box.checked = k ? k === HIDDEN_TAGS : box.dataset.chosen === "true"; };
    hidden.onchange = (e) => { const box = /** @type {HTMLInputElement} */ (live(e)); if (!box.disabled) box.dataset.chosen = String(box.checked); };
    input.oninput = (e) => { const row = /** @type {HTMLElement} */ (live(e).closest(".tags-add-row")); kindShown(/** @type {HTMLInputElement} */ (live(e)), /** @type {HTMLInputElement} */ (row.querySelector(".tags-add-hidden"))); };
    kindShown(input, hidden);
    const kind = el("label", { className: "tags-add-kind" }, hidden, " Hidden tag");
    const go = el("button", { className: "tags-add-go", type: "button" }, "Add"); go.dataset.needsNetwork = "";
    const send = async (/** @type {Event} */ e) => {
      const row = /** @type {HTMLElement} */ (live(e).closest(".tags-add-row")), says = saysIn(e);
      const now = /** @type {HTMLInputElement} */ (row.querySelector(".tags-add")), box = /** @type {HTMLInputElement} */ (row.querySelector(".tags-add-hidden"));
      const text = now.value, hidden = box.checked;
      now.value = ""; box.checked = false; box.disabled = false; box.dataset.chosen = "false";
      const why = await add(text, hidden);
      if (!why) return;
      if (!now.value) { now.value = text; box.dataset.chosen = String(hidden); kindShown(now, box); }
      if (says?.isConnected) { says.textContent = why; says.classList.add("err"); }
    };
    go.onclick = send;
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); send(e); } };
    wrap.append(input, go, kind);
    return wrap;
  }
  // what is typed in the pane now, where it shows the same images
  /** @param {string} key */
  const typedNow = (key) => {
    const same = pane.firstElementChild?.getAttribute("data-for") === key;
    const input = /** @type {HTMLInputElement | null} */ (pane.querySelector(".tags-add")), box = /** @type {HTMLInputElement | null} */ (pane.querySelector(".tags-add-hidden"));
    const desc = /** @type {HTMLTextAreaElement | null} */ (pane.querySelector("textarea.desc"));
    return same ? { text: input?.value || "", hidden: !!box?.checked, desc: desc?.value ?? null, focus: document.activeElement && pane.contains(document.activeElement) ? document.activeElement.className : null }
      : { text: "", hidden: false, desc: null, focus: null };
  };
  const big = (/** @type {string} */ id) => {
    const box = el("div", { className: "detail-pic" }), src = picture(id);
    if (src) box.append(Object.assign(new Image(), { alt: "", src })); else box.classList.add("none");
    return box;
  };

  /** @param {ImageRow} r @param {ReturnType<typeof typedNow>} typed */
  function one(r, typed) {
    const box = el("div", { className: "detail one", "data-for": r.id });
    const dl = (/** @type {[label: string, key: string, text: string | null][]} */ items) => {
      const d = el("dl");
      for (const [label, key, text] of items) { const dd = el("dd", {}, text); dd.dataset.fact = key; d.append(el("dt", {}, label), dd); }
      return d;
    };
    const cur = r.entry, m = r.model;
    const state = !m ? "No model" : m.lock === "locked" ? `Locked${m.by ? " by " + m.by : ""}` : "Unlocked";
    const tags = el("div", { className: "tags-list" }); tags.dataset.logAs = "a tag of the image";
    tags.append(...r.tags.map((t) => ownChip(t, () => on.untag(r.id, t, { hidden: false }))), ...r.inherited.map((g) => tagChip(g.tag, { from: g.from })));
    const hidden = el("div", { className: "tags-list hidden-list" });
    hidden.append(...r.hidden.map((t) => ownChip(t, () => on.untag(r.id, t, { hidden: true }), true)), ...r.hiddenInherited.map((g) => tagChip(g.tag, { from: g.from, hidden: true })));
    const desc = el("textarea", { className: "desc", rows: 3, value: typed.desc ?? r.description ?? "", "aria-label": "Description" });
    desc.dataset.needsNetwork = ""; desc.dataset.logAs = "an image's description";
    desc.onchange = (e) => on.describe(r.id, /** @type {HTMLTextAreaElement} */ (live(e)).value.trim());
    const says = el("p", { className: "tags-msg hint", role: "status" });
    if (r.msg) { says.textContent = r.msg.text; says.classList.toggle("err", !!r.msg.err); }
    const links = el("div", { className: "detail-links" });
    if (r.address) links.append(labelled(openPage(r.address), "Open on the study page"));
    links.append(labelled(inStore(r.storeLink, short), `Show in ${short}`));
    if (r.address) links.append(copyLink(r.address, false), ...(m ? [copyLink(/** @type {string} */ (r.modelAddress), true)] : []));
    if (r.address && m) links.append(el("a", { className: "lock-link", href: r.modelAddress, target: "_blank", rel: "noopener" }, "Lock on the study page ↗"));
    box.append(big(r.id), el("h3", { className: "detail-name" }, r.name),
      dl([["Folder", "folder", r.folderName], ["Size", "size", r.size == null ? NONE : sizeText(r.size)], ["Model", "state", state],
        ["Made by", "maker", cur ? dash(cur.made_by) : NONE], ["Last saved", "saved", m ? day(m.modified) : NONE], ["Started", "started", cur ? dash(cur.started) : NONE],
        ["Reviewed", "reviewed", cur && typeof cur.reviewed === "boolean" ? (cur.reviewed ? "Yes" : "No") : NONE],
        ["History", "history", cur && Number.isInteger(cur.edits) ? `${cur.edits} ${cur.edits === 1 ? "edit" : "edits"}` : NONE]]),
      tags, hidden, adder("Add a tag", (text, h) => on.tag(r.id, text, { hidden: h }), typed),
      el("label", { className: "desc-row" }, el("span", { className: "hint" }, "Description"), desc), says, links);
    return box;
  }
  // an icon link with its words beside it
  /** @param {HTMLAnchorElement} a @param {string} words */
  const labelled = (a, words) => { a.classList.remove("icon-link"); a.append(el("span", {}, words)); return a; };

  /** @param {ImageRow[]} rs @param {ReturnType<typeof typedNow>} typed */
  function many(rs, typed) {
    const n = rs.length, ids = rs.map((r) => r.id), box = el("div", { className: "detail many", "data-for": ids.join(",") });
    /** @type {Map<string, { tag: string, kind: TagKind, on: string[], own: number }>} */
    const held = new Map();
    for (const r of rs) for (const [kind, list, own] of /** @type {[TagKind, string[], string[]][]} */ ([["tags", r.visible, r.tags], [HIDDEN_TAGS, r.hiddenAll, r.hidden]])) for (const t of list) {
      const k = `${kind}|${t}`, h = held.get(k) || { tag: t, kind, on: [], own: 0 };
      h.on.push(r.id); if (own.includes(t)) h.own++; held.set(k, h);
    }
    const all = el("div", { className: "tags-list on-all" }), some = el("div", { className: "tags-list on-some" });
    for (const h of held.values()) {
      const hidden = h.kind === HIDDEN_TAGS;
      if (h.on.length === n) all.append(h.own === n ? ownChip(h.tag, () => on.untagMany(ids, h.tag, h.kind), hidden) : tagChip(h.tag, { hidden }));
      else {
        const c = tagChip(h.tag, { hidden }), rest = ids.filter((id) => !h.on.includes(id));
        const plus = el("button", { type: "button", className: "give-rest", help: "Add it to the rest" }, "+"); plus.dataset.needsNetwork = "";
        plus.onclick = async (e) => { const says = saysIn(e), why = await on.tagMany(rest, h.tag, h.kind); if (why && says?.isConnected) { says.textContent = why; says.classList.add("err"); } };
        // a no-break space, as a chip's flex lays out its parts with no space between them
        c.append(el("small", { className: "of" }, `\u00a0${h.on.length} of ${n}`), plus);
        some.append(c);
      }
    }
    const msg = el("p", { className: "tags-msg hint", role: "status" });
    const pics = el("div", { className: "detail-pics" }, ...rs.slice(0, 3).map((r) => big(r.id)));
    box.append(el("h3", { className: "detail-name" }, `${n} images`), pics, ...(all.childElementCount ? [el("h4", {}, `Tags on all ${n}`), all] : []),
      ...(some.childElementCount ? [el("h4", {}, "On some"), some] : []),
      adder(`Add a tag to the ${n} images`, (text, hidden) => on.tagMany(ids, text, hidden ? HIDDEN_TAGS : "tags"), typed), msg);
    return box;
  }

  return {
    // the images selected; editable: whether the stage lets their tags change
    /** @param {ImageRow[]} rs @param {{ editable: boolean }} o */
    draw(rs, { editable }) {
      const key = rs.map((r) => r.id).join(",");
      const now = JSON.stringify([editable, rs.map((r) => [r.id, r.name, r.tags, r.inherited, r.hidden, r.hiddenInherited, r.visible, r.hiddenAll, r.description, r.msg, r.model, r.entry, r.address, r.size, picture(r.id) ?? null])]);
      if (now === shownAs) return;
      shownAs = now;
      const typed = typedNow(key);
      pane.toggleAttribute("data-frozen", !editable);
      redraw(pane, !rs.length ? el("p", { className: "detail-none hint" }, "No image selected") : rs.length === 1 ? one(rs[0], typed) : many(rs, typed));
      if (typed.focus) /** @type {HTMLElement | null} */ (pane.querySelector(`.${typed.focus.split(" ")[0]}`))?.focus();
    },
    clear() { shownAs = ""; pane.removeAttribute("data-frozen"); pane.replaceChildren(); },
  };
}
