// The detail pane of Study Setup's Images & Models (req/setup/images-models): what is selected. One image: its larger picture, its folder,
// size and model's facts, its tags as one field the study page's way (its hidden tags and a folder's among them, a tag typed into it
// added as the kind the study holds it as), its description, the links to it on the study page and in the store, the two links to copy
// (req/setup/image) and Lock on the study page; several: the tags on all of them, those on some with a press giving them to the rest, and
// a field adding a tag to them all. Either way, Hidden from members and Request a model act on what is selected (req/setup/batch); none,
// one dim line.
"use strict";
import { el } from "../base/dom.js";
import { composing } from "../base/composing.js";
import { redraw } from "../base/redrawn.js";
import { HIDDEN_TAGS, TAG_LENGTH } from "../formats/tags.js";
import { tagChip, ownChip, inStore, openPage, day } from "./images_list.js";
/** @import { Query } from "../shell/page.js" */
/** @import { TagKind } from "../formats/tags.js" */
/** @import { ImageRow, Said } from "./images_list.js" */

/**
 * What the person did in the pane; tag and tagMany answer why a tag was refused or not saved, or null; hide and request why they were
 * not done, or null
 * @typedef {{ tag(id: string, text: string): Promise<string | null>, untag(id: string, tag: string, o: { hidden: boolean }): void,
 *   describe(id: string, text: string): void, tagMany(ids: string[], text: string): Promise<string | null>, untagMany(ids: string[], tag: string, kind: TagKind): void,
 *   hide(ids: string[], on: boolean): Promise<string | null>, request(ids: string[], on: boolean): Promise<string | null> }} DetailActions
 */

const NONE = "—";
const dash = (/** @type {unknown} */ v) => (v == null || v === "" ? NONE : String(v));

/**
 * @param {{ $: Query, sizeText: (n: number) => string, status: (text: string, err?: boolean) => void, store: import("./images_list.js").StoreNamed,
 *   picture: (id: string) => string | null | undefined, on: DetailActions }} deps
 */
export function detailPane({ $, sizeText, status, store, picture, on }) {
  const pane = $("#detail-pane");
  // what the pane shows now, to draw it again only when that changes
  let shownAs = "";
  /** @type {Said | null} */
  let saidNow = null;
  // the pane's line: what was last said of the images it shows
  const said = (/** @type {Said | null} */ s) => { const p = el("p", { className: "tags-msg hint", role: "status" }); if (s) { p.textContent = s.text; p.classList.toggle("err", !!s.err); } return p; };
  // the element a handler was called on: a redraw keeps the nodes on the page and gives them the new nodes' handlers, so a handler
  // reaches what it acts on from there, never through the nodes it was made beside
  const live = (/** @type {Event} */ e) => /** @type {HTMLElement} */ (e.currentTarget);
  // the message line of the pane on the page
  const saysIn = (/** @type {Event} */ e) => /** @type {HTMLElement} */ (live(e).closest(".detail")?.querySelector(".tags-msg"));

  // a link to the image, or to the image with its model, copied by a click (req/setup/image)
  /** @param {string} href @param {boolean} withModel */
  function copyLink(href, withModel) {
    const a = el("a", { className: "copy-link", href, textContent: new URL(href, location.href).pathname + new URL(href, location.href).hash });
    a.dataset.log = withModel ? "image-and-model-link" : "image-link";
    a.setAttribute("aria-label", withModel ? "Copy the link to the image with its model" : "Copy the link to the image");
    a.onclick = (e) => {
      e.preventDefault();
      navigator.clipboard.writeText(/** @type {HTMLAnchorElement} */ (live(e)).href).then(() => status("Link copied."), () => status("Could not copy the link.", true));
    };
    return a;
  }
  // what went wrong, said in the pane's line, as an error
  const fail = (/** @type {HTMLElement | null | undefined} */ says, /** @type {string | null} */ why) => { if (why && says?.isConnected) { says.textContent = why; says.classList.add("err"); } };
  // the tags as one field, the study page's way: the chips, then the text typed to add one, and its Add once there is text; typed: what the
  // field held, kept through a redraw. Once add answers, the field is cleared, or what was typed is put back and why it was not added said
  /** @param {HTMLElement[]} chips @param {string} placeholder @param {(text: string) => Promise<string | null>} add @param {{ text: string }} typed */
  function field(chips, placeholder, add, typed) {
    const wrap = el("div", { className: "tag-field" });
    wrap.dataset.log = "tag";
    const input = el("input", { className: "tags-add", type: "text", spellcheck: false, autocomplete: "off", maxLength: TAG_LENGTH, placeholder, value: typed.text, "aria-label": placeholder });
    input.dataset.needsNetwork = ""; input.dataset.log = "tag-add";
    const go = el("button", { className: "tags-add-go link", "data-log": "tag-add-go", type: "button" }, "Add"); go.dataset.needsNetwork = "";
    const send = async (/** @type {Event} */ e) => {
      const row = /** @type {HTMLElement} */ (live(e).closest(".tag-field")), says = saysIn(e), now = /** @type {HTMLInputElement} */ (row.querySelector(".tags-add"));
      const text = now.value;
      if (!text.trim()) return;
      now.value = "";
      const why = await add(text);
      if (!why) return;
      if (!now.value) now.value = text;
      fail(says, why);
    };
    go.onclick = send;
    input.onkeydown = (e) => { if (e.key === "Enter" && !composing(e)) { e.preventDefault(); send(e); } };
    // a click on the field's empty part puts the caret in its text
    wrap.onclick = (e) => { if (e.target === e.currentTarget) /** @type {HTMLInputElement} */ (live(e).querySelector(".tags-add")).focus(); };
    wrap.append(...chips, input, go);
    return wrap;
  }
  // Hidden from members and Request a model, each ticked where every image given holds it and part-ticked where some do; Request a
  // model held back while one of them has a locked model
  /** @param {ImageRow[]} rs */
  function acts(rs) {
    const ids = rs.map((r) => r.id), hiddenN = rs.filter((r) => r.hiddenFromMembers).length;
    const box = el("input", { type: "checkbox", className: "image-hidden", checked: hiddenN === rs.length });
    box.indeterminate = hiddenN > 0 && hiddenN < rs.length; box.dataset.needsNetwork = ""; box.dataset.log = "hidden-from-members";
    box.onchange = async (e) => fail(saysIn(e), await on.hide(ids, /** @type {HTMLInputElement} */ (live(e)).checked));
    const requestedN = rs.filter((r) => r.requested).length;
    const request = el("input", { type: "checkbox", className: "request-model", checked: requestedN === rs.length, disabled: rs.some((r) => r.locked) });
    request.indeterminate = requestedN > 0 && requestedN < rs.length; request.dataset.needsNetwork = ""; request.dataset.log = "request-model";
    request.onchange = async (e) => fail(saysIn(e), await on.request(ids, /** @type {HTMLInputElement} */ (live(e)).checked));
    return el("div", { className: "detail-acts" }, el("label", { className: "act-row" }, box, " Hidden from members"),
      el("label", { className: "act-row", help: "Marks the images as Wanted in the members' list. It runs nothing." }, request, " Request a model"));
  }
  // what is typed in the pane now, where it shows the same images
  /** @param {string} key */
  const typedNow = (key) => {
    const same = pane.firstElementChild?.getAttribute("data-for") === key;
    const input = /** @type {HTMLInputElement | null} */ (pane.querySelector(".tags-add"));
    const desc = /** @type {HTMLTextAreaElement | null} */ (pane.querySelector("textarea.desc"));
    return same ? { text: input?.value || "", desc: desc?.value ?? null, focus: document.activeElement && pane.contains(document.activeElement) ? document.activeElement.className : null }
      : { text: "", desc: null, focus: null };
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
    const chips = [...r.tags.map((t) => ownChip(t, () => on.untag(r.id, t, { hidden: false }))), ...r.hidden.map((t) => ownChip(t, () => on.untag(r.id, t, { hidden: true }), true)),
      ...r.inherited.map((g) => tagChip(g.tag, { from: g.from })), ...r.hiddenInherited.map((g) => tagChip(g.tag, { from: g.from, hidden: true }))];
    const desc = el("textarea", { className: "desc", rows: 3, value: typed.desc ?? r.description ?? "", "aria-label": "Description" });
    desc.dataset.needsNetwork = ""; desc.dataset.log = "description";
    desc.onchange = (e) => on.describe(r.id, /** @type {HTMLTextAreaElement} */ (live(e)).value.trim());
    const says = said(saidNow);
    const links = el("div", { className: "detail-links" });
    if (r.address) links.append(labelled(openPage(r.address), "Open on the study page"));
    links.append(labelled(inStore(r.storeLink, store), `Show in ${store.short}`));
    if (r.address) links.append(copyLink(r.address, false), ...(m ? [copyLink(/** @type {string} */ (r.modelAddress), true)] : []));
    if (r.address && m) links.append(el("a", { className: "lock-link", "data-log": "lock-link", href: r.modelAddress, target: "_blank", rel: "noopener" }, "Lock on the study page ↗"));
    box.append(big(r.id), el("h3", { className: "detail-name" }, r.name),
      dl([["Folder", "folder", r.folderName], ["Size", "size", r.size == null ? NONE : sizeText(r.size)], ["Model", "state", state],
        ["Made by", "maker", cur ? dash(cur.made_by) : NONE], ["Last saved", "saved", m ? day(m.modified) : NONE], ["Started", "started", cur ? dash(cur.started) : NONE],
        ["Reviewed", "reviewed", cur && typeof cur.reviewed === "boolean" ? (cur.reviewed ? "Yes" : "No") : NONE],
        ["History", "history", cur && Number.isInteger(cur.edits) ? `${cur.edits} ${cur.edits === 1 ? "edit" : "edits"}` : NONE]]),
      field(chips, "Add a tag", (text) => on.tag(r.id, text), typed), says,
      el("label", { className: "desc-row" }, el("span", { className: "hint" }, "Description"), desc), acts([r]), links);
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
        const plus = el("button", { type: "button", className: "give-rest", "data-log": "tag-give-rest", help: "Add it to the rest" }, "+"); plus.dataset.needsNetwork = "";
        plus.onclick = async (e) => { const says = saysIn(e); fail(says, await on.tagMany(rest, h.tag)); };
        // a no-break space, as a chip's flex lays out its parts with no space between them
        c.append(el("small", { className: "of" }, `\u00a0${h.on.length} of ${n}`), plus);
        some.append(c);
      }
    }
    const msg = said(saidNow);
    const pics = el("div", { className: "detail-pics" }, ...rs.slice(0, 3).map((r) => big(r.id)));
    box.append(el("h3", { className: "detail-name" }, `${n} images`), pics, ...(all.childElementCount ? [el("h4", {}, `Tags on all ${n}`), all] : []),
      ...(some.childElementCount ? [el("h4", {}, "On some"), some] : []),
      field([], `Add a tag to the ${n} images`, (text) => on.tagMany(ids, text), typed), msg, acts(rs));
    return box;
  }

  return {
    // the images selected; editable: whether the stage lets their tags change; said: what was last said of them
    /** @param {ImageRow[]} rs @param {{ editable: boolean, said: Said | null }} o */
    draw(rs, { editable, said: told }) {
      const key = rs.map((r) => r.id).join(",");
      const now = JSON.stringify([editable, told, rs.map((r) => [r.id, r.name, r.tags, r.inherited, r.hidden, r.hiddenInherited, r.visible, r.hiddenAll, r.description, r.hiddenFromMembers, r.requested, r.locked, r.model, r.entry, r.address, r.size, picture(r.id) ?? null])]);
      if (now === shownAs) return;
      shownAs = now; saidNow = told;
      const typed = typedNow(key);
      pane.toggleAttribute("data-frozen", !editable);
      redraw(pane, !rs.length ? el("p", { className: "detail-none hint" }, "No image selected") : rs.length === 1 ? one(rs[0], typed) : many(rs, typed));
      if (typed.focus) /** @type {HTMLElement | null} */ (pane.querySelector(`.${typed.focus.split(" ")[0]}`))?.focus();
    },
    clear() { shownAs = ""; pane.removeAttribute("data-frozen"); pane.replaceChildren(); },
  };
}
