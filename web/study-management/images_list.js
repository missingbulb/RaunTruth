// Study Setup's list of images (req/setup/images-models, req/shell/image-cards): the study's images as Open Image's cards, under a sticky
// heading per folder (its checkbox, tags, access, stale previews and menu); each card with its checkbox, the
// model's last edit and count, and two grey icon links, Open on the study page and Show in the store; the chips that filter them by model
// state and the field that filters them by name; and the rail's folders with their progress. It draws what Data Management hands it and says what the person did through `on`.
"use strict";
import { el, html, setHTML } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
import { imageCards } from "../shell/image_cards.js";
/** @import { Lent } from "./setup_parts.js" */
/** @import { SummaryEntry } from "./model_summary.js" */
/** @import { CardFile, CardGroup } from "../shell/image_cards.js" */

/**
 * The chips, by what each lists
 * @typedef {"all" | "locked" | "unlocked" | "none"} Chip
 */
/**
 * An image's model as its folder lists it; lock is the owner's
 * @typedef {{ id: string, modified: string | null, lock: "locked" | "unlocked", by: string | null }} RowModel
 */
/**
 * A tag the folders holding an image or folder give it, and the folder it comes from
 * @typedef {{ tag: string, from: string }} GivenTag
 */
/**
 * What is said beside a folder or an image's facts
 * @typedef {{ text: string, err: boolean }} Said
 */
/**
 * What a tag is added to or taken off
 * @typedef {{ kind: "image", id: string, folder?: string } | { kind: "folder", id: string }} TagTarget
 */
/**
 * An image: its folder; its preview ok, out of date or none; its picture read on demand, keyed by what it is a picture of; its model's
 * summary entry and the count it shows; the study page's addresses of it, null while the index has not numbered it; its page in the
 * store; its own tags and hidden tags, those its folders give, and all it carries of each kind; whether it is hidden from members, and
 * whether a model of it was asked for
 * @typedef {{ id: string, name: string, sha: string | null, folder: string, folderName: string, repeated: boolean, size: number | null, preview: "ok" | "stale" | "none",
 *   pictureKey: string, picture: () => Promise<string | null>, model: RowModel | null, entry: SummaryEntry | null, count: number | null | undefined,
 *   address: string | null, modelAddress: string | null, storeLink: string, tags: string[], inherited: GivenTag[], hidden: string[], hiddenInherited: GivenTag[],
 *   visible: string[], hiddenAll: string[], description: string, locked: boolean, hiddenFromMembers: boolean, requested: boolean }} ImageRow
 */
/**
 * A folder's heading: its path, the names its images share, its access, its previews out of date, its tags and hidden tags
 * @typedef {{ id: string, name: string, path: string, shared: { name: string, count: number }[], storeLink: string, storeName: string, repeatHelp: string,
 *   access: { key: string, text: string, help: string }, rows: ImageRow[], stale: number, updating: boolean, updateHelp: string, tags: string[], hidden: string[],
 *   inherited: GivenTag[], hiddenInherited: GivenTag[], msg: Said | null, headed: boolean }} FolderSection
 */
/**
 * A group of the list: a folder's images under its heading, or a group Open Image would show
 * @typedef {{ key: string, label: string, flat: boolean, rows: ImageRow[], folder: FolderSection | null }} ListGroup
 */
/**
 * A folder in the rail, with its progress
 * @typedef {{ id: string, name: string, images: number, locked: number, repeated: boolean, repeatHelp: string }} RailFolder
 */
/**
 * What the person did in the list
 * @typedef {{ choose(id: string, e: MouseEvent): void, check(id: string, e: MouseEvent): void, folderCheck(id: string): void,
 *   untag(target: TagTarget, tag: string, o?: { hidden?: boolean }): void, update(folderId: string, button: HTMLButtonElement): void,
 *   folderTag(id: string): void, rail(id: string): void, chip(name: Chip): void, filter(): void }} ListActions
 */

const NONE = "—";
const dash = (/** @type {unknown} */ v) => (v == null || v === "" ? NONE : String(v));
// the chips, in the order they show: what each lists
/** @type {[Chip, string][]} */
export const CHIPS = [["all", "All"], ["locked", "Locked"], ["unlocked", "Unlocked"], ["none", "No model"]];
/** @type {(row: Pick<ImageRow, "model">) => Chip} */
export const lockState = (row) => (row.model ? row.model.lock : "none");
// whether a name holds what was typed, in either case, * standing for anything; nothing typed, every name does
/** @type {(typed: string) => (name: string) => boolean} */
export function nameFilter(typed) {
  const plain = (/** @type {string} */ s) => s.normalize().toLowerCase(), parts = plain(typed.trim()).split("*");
  return (name) => {
    const n = plain(name);
    let from = 0;
    return parts.every((p) => { const at = n.indexOf(p, from); from = at + p.length; return at >= 0; });
  };
}
const OPEN_ICON = html`<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3.5a.5.5 0 0 1-.5.5h-8a.5.5 0 0 1-.5-.5v-8a.5.5 0 0 1 .5-.5H7"/></svg>`;
/** @typedef {Pick<import("../storage/storage.js").Store, "short" | "logo">} StoreNamed */
/** @param {StoreNamed} store */
const storeIcon = (store) => html`<svg class="store-icon" viewBox="0 0 24 21" width="16" height="14" aria-hidden="true"><use href="#${store.logo.id}"/></svg>`;
export const day = (/** @type {string | null} */ iso) => { const d = new Date(/** @type {string} */ (iso)); return Number.isNaN(+d) ? iso : d.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" }); };

// a tag's chip: a folder's in words beside it (req/shell/data/tags), a hidden tag marked off the study page (req/shell/data/hidden-tags)
/** @param {string} tag @param {{ from?: string, hidden?: boolean }} [o] */
export function tagChip(tag, { from, hidden } = {}) {
  const c = el("span", { className: "tag-chip" + (from ? " inherited" : "") + (hidden ? " off-page" : "") }); c.textContent = tag; c.dataset.tag = tag;
  if (hidden) c.dataset.help = "Hidden tag";
  if (from) c.append(el("small", { className: "from", textContent: ` from folder ${from}` }));
  return c;
}
// a tag's chip with its button to take it off
/** @param {string} tag @param {() => void} untag @param {boolean} [hidden] */
export function ownChip(tag, untag, hidden) {
  const c = tagChip(tag, { hidden }), x = el("button", { className: "untag", type: "button", "data-log": "untag" }, "×");
  x.dataset.help = `Take ${tag} off`; x.dataset.needsNetwork = ""; x.onclick = (e) => { e.stopPropagation(); untag(); };
  c.append(x);
  return c;
}
// the icon link to an image or a folder in the store, and the one to an image on the study page
/** @param {string} href @param {StoreNamed} store */
export const inStore = (href, store) => {
  const a = el("a", { className: "in-store icon-link", "data-log": "in-store-link", href, target: "_blank", rel: "noopener", "aria-label": `Show in ${store.short}`, help: `Show in ${store.short}` });
  setHTML(a, storeIcon(store));
  return a;
};
/** @param {string} href */
export const openPage = (href) => {
  const a = el("a", { className: "open-page icon-link", href, target: "_blank", rel: "noopener", "aria-label": "Open on the study page", help: "Open on the study page" });
  a.dataset.log = "image-study-link"; setHTML(a, OPEN_ICON);
  return a;
};

// a card's tag, as the card holds it: its kind (own, a folder's, own hidden, a folder's hidden) and, for a folder's, the folder
/** @param {"t" | "f" | "h" | "hf"} kind @param {string} tag @param {string} [from] */
const cardTag = (kind, tag, from = "") => `${kind}|${tag}|${from}`;

// ctx: $; store: the study's store, its name and logo; menus(root): its ⋯ menus placed; selected(id); pictured(id): an image's thumbnail read;
// on: what the person did
/**
 * @param {Pick<Lent, "$"> & { store: StoreNamed, menus: (root: ParentNode) => void, selected: (id: string) => boolean, pictured: (id: string) => void, on: ListActions }} ctx
 */
export function imagesList({ $, store, menus, selected, pictured, on }) {
  const rowsEl = $("#images-rows"), chipsEl = $("#images-chips"), filterEl = /** @type {HTMLInputElement} */ ($("#images-filter")), rail = $("#rail-folders");
  // a thumbnail's address once it is known, by the image's id and SHA-256: null for none
  /** @type {Map<string, string | null>} */
  const pictures = new Map(), /** @type {Set<string>} */ asked = new Set();
  // the model's icon, its help and the Wanted strip each card was last given
  /** @type {Map<string, { model: "model" | "locked" | null, help?: string, wanted: boolean }>} */
  const marked = new Map();
  // what the list shows now: the images by id, the folders by id, and the ids passing, in order
  let /** @type {Map<string, ImageRow>} */ rows = new Map(), /** @type {Map<string, FolderSection>} */ folders = new Map(), /** @type {string[]} */ order = [];

  // the pictures read: those of the cards in view and the AHEAD after them, more as the list scrolls (req/setup/images-models)
  const AHEAD = 10;
  /** @param {ImageRow} row */
  const ask = (row) => {
    if (pictures.has(row.pictureKey) || asked.has(row.pictureKey) || !row.picture) return;
    asked.add(row.pictureKey);
    /** @param {string | null} src */
    const show = (src) => {
      pictures.set(row.pictureKey, src);
      const here = cards.pic(row.id);
      // a picture drawn before, as the study's looks were then, gives way
      const was = here?.querySelector("img");
      if (was?.src !== src) was?.remove();
      if (here && src && !here.querySelector("img")) here.prepend(Object.assign(new Image(), { alt: "", src }));
      if (here && !src) { here.classList.add("none"); const line = /** @type {HTMLElement} */ (here.closest(".img-row")); if (line?.dataset.preview === "ok") line.dataset.preview = "none"; }
      pictured(row.id);
    };
    row.picture().then((src) => show(src || null), () => show(null));
  };
  const inView = new IntersectionObserver((seen) => {
    for (const e of seen) {
      if (!e.isIntersecting) continue;
      const at = order.indexOf(/** @type {string} */ (/** @type {HTMLElement} */ (e.target).dataset.id));
      if (at >= 0) for (const id of order.slice(at, at + AHEAD + 1)) ask(/** @type {ImageRow} */ (rows.get(id)));
    }
  });

  const cards = imageCards(rowsEl, {
    folds: false, select: "many",
    leading: (f) => {
      const r = /** @type {ImageRow} */ (rows.get(f.id));
      const pick = el("input", { className: "pick", "data-log": "image-pick", type: "checkbox", checked: selected(f.id), "aria-label": `Select ${r.name}` });
      pick.dataset.id = f.id; pick.dataset.needsNetwork = "";
      pick.onclick = (e) => { e.stopPropagation(); on.check(f.id, e); };
      return pick;
    },
    trailing: (f) => {
      const r = /** @type {ImageRow} */ (rows.get(f.id));
      return [...(r.address ? [openPage(r.address)] : []), inStore(r.storeLink, store)];
    },
    tagChip: (t) => {
      const [kind, tag, from] = t.split("|");
      return tagChip(tag, { from: kind === "f" || kind === "hf" ? from : undefined, hidden: kind === "h" || kind === "hf" });
    },
    head: (g, h) => folderHead(g, h),
    onChoose: (f, _card, e) => on.choose(f.id, e),
  });

  // the thumbnail: the picture, once it is read, and over it the model's drawing, or the mark that it has one, and the ⚠ of a name held twice
  /** @param {ImageRow} row @param {string} repeatHelp */
  function pic(row, repeatHelp) {
    const box = cards.pic(row.id);
    if (!box) return;
    box.classList.toggle("none", row.preview === "none" || pictures.get(row.pictureKey) === null);
    /** @type {Node[]} */
    const parts = [];
    if (pictures.get(row.pictureKey)) parts.push(Object.assign(new Image(), { alt: "", src: pictures.get(row.pictureKey) }));
    else { const img = box.querySelector("img"); if (img) parts.push(img); }
    const drawing = row.entry?.drawing;
    if (drawing?.size) {
      const [W, H] = drawing.size, r = Math.max(W, H) / 70;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "drawing"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("aria-hidden", "true");
      for (const [x, y] of drawing.dots || []) {
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("cx", String(x)); c.setAttribute("cy", String(y)); c.setAttribute("r", r.toFixed(2)); svg.append(c);
      }
      parts.push(svg);
    } else if (row.entry) {
      const mark = el("span", { className: "model-mark" }); mark.dataset.help = "It has a model";
      parts.push(mark);
    }
    if (row.repeated) parts.push(repeatMark(repeatHelp));
    redraw(box, ...parts);
  }
  // the ⚠ on an image, or a folder, that holds a name twice (req/setup/images-models/repeated-names)
  const repeatMark = (/** @type {string} */ help) => { const m = el("span", { className: "repeat-mark" }, "⚠"); m.dataset.help = help; return m; };
  // a folder's banner for a name it holds twice or more: what it says, and the way to the folder in the store
  /** @param {FolderSection} section @param {{ name: string, count: number }} shared */
  function banner(section, { name, count }) {
    const b = el("div", { className: "repeat-banner" });
    b.setAttribute("role", "status");
    b.append(el("p", {}, `${section.name}: ${count} images share the name ${name}. Rename them in ${section.storeName} so each can have its own model.`),
      el("a", { href: section.storeLink, target: "_blank", rel: "noopener" }, `Open the folder in ${section.storeName} ↗`));
    return b;
  }

  // a folder's heading, around the name and count the cards give it: its checkbox, its tags, then at its right edge what is not as it
  // should be (its access where it may not be written, its previews out of date), the way to it in the store and its menu; under them
  // its banners and what it said. Drawn again on every listing, so each part is kept in its place.
  /** @param {CardGroup} g @param {HTMLElement} h */
  function folderHead(g, h) {
    const s = folders.get(g.key);
    if (!s) return;
    h.classList.add("folder-head"); h.dataset.id = s.id;
    /** @type {(cls: string, where: "first" | "last") => HTMLElement} */
    const part = (cls, where) => {
      let p = /** @type {HTMLElement | null} */ (h.querySelector(`:scope > .${cls}`));
      if (!p) { p = el("span", { className: cls }); if (where === "first") h.prepend(p); else h.append(p); }
      return p;
    };
    const lead = part("folder-lead", "first"), chips = part("folder-tags", "last"), end = part("folder-end", "last"), notes = part("folder-notes", "last");
    const pick = el("input", { className: "pick-folder", "data-log": "folder-pick", type: "checkbox", "aria-label": `Select the images of ${s.name}` });
    pick.dataset.needsNetwork = ""; pick.onclick = (e) => { e.stopPropagation(); on.folderCheck(s.id); };
    redraw(lead, pick);
    redraw(chips, ...s.tags.map((t) => ownChip(t, () => on.untag({ kind: "folder", id: s.id }, t))), ...s.inherited.map((x) => tagChip(x.tag, { from: x.from })),
      ...s.hidden.map((t) => ownChip(t, () => on.untag({ kind: "folder", id: s.id }, t, { hidden: true }), true)), ...s.hiddenInherited.map((x) => tagChip(x.tag, { from: x.from, hidden: true })));
    const access = s.access.key === "write" ? null : el("span", { className: "access", help: s.access.help }, s.access.text);
    if (access) access.dataset.access = s.access.key;
    const update = s.stale || s.updating ? el("button", { className: "update-previews", "data-log": "folder-update", type: "button", help: s.updateHelp },
      s.stale === 1 ? "1 preview out of date · Update" : `${s.stale} previews out of date · Update`) : null;
    if (update) { update.dataset.needsNetwork = ""; update.onclick = (e) => { e.stopPropagation(); on.update(s.id, /** @type {HTMLButtonElement} */ (e.currentTarget)); }; }
    const menu = el("details", { className: "menu folder-menu" }), sum = el("summary", { "data-log": "folder-more", "aria-label": `More for ${s.name}`, help: `More for ${s.name}` }, "⋯"), pop = el("div", { className: "pop right" });
    const tagAll = el("button", { type: "button", className: "item folder-tag", "data-log": "folder-tag" }, "Tag every image in this folder…");
    tagAll.dataset.needsNetwork = ""; tagAll.onclick = (e) => { /** @type {HTMLDetailsElement} */ (/** @type {HTMLElement} */ (e.currentTarget).closest("details")).open = false; on.folderTag(s.id); };
    const refresh = el("button", { type: "button", className: "item folder-update", "data-log": "folder-update", help: s.updateHelp, disabled: !s.stale || s.updating }, "Update previews");
    refresh.dataset.needsNetwork = ""; refresh.onclick = (e) => { const b = /** @type {HTMLButtonElement} */ (e.currentTarget); /** @type {HTMLDetailsElement} */ (b.closest("details")).open = false; on.update(s.id, b); };
    const shown = el("a", { className: "item", "data-log": "folder-in-store", href: s.storeLink, target: "_blank", rel: "noopener" }, `Show in ${s.storeName}`);
    pop.append(tagAll, refresh, shown);
    menu.append(sum, pop);
    redraw(end, ...[access, update, inStore(s.storeLink, store), menu].filter(/** @returns {n is HTMLElement} */ (n) => !!n));
    const said = el("p", { className: "folder-msg hint", role: "status" });
    if (s.msg) { said.textContent = s.msg.text; said.classList.toggle("err", !!s.msg.err); }
    redraw(notes, ...s.shared.map((x) => banner(s, x)), said);
    menus(h);
  }

  // how far the model's tasks are, as the study reads it: 100% once final, else its progress, else nothing
  /** @param {SummaryEntry | null} entry */
  const doneOf = (entry) => (entry?.final ? html`<span class="model-final" data-help="Final: the study's tasks are done on it">100%</span>`
    : typeof entry?.progress === "number" ? html`<span class="model-progress" data-help="How much of the study's tasks are done on it">${Math.floor(entry.progress * 100)}%</span>` : null);

  /** @param {ImageRow} r @returns {CardFile} */
  function cardOf(r) {
    const tags = [...r.tags.map((t) => cardTag("t", t)), ...r.inherited.map((x) => cardTag("f", x.tag, x.from)), ...r.hidden.map((t) => cardTag("h", t)), ...r.hiddenInherited.map((x) => cardTag("hf", x.tag, x.from))];
    const m = r.model;
    return { id: r.id, name: r.name, tags, description: r.description || undefined, size: r.size,
      ago: m ? html`<time class="edited" datetime="${m.modified || ""}">${day(m.modified) || ""}</time><span class="count">${r.entry ? dash(r.count) : NONE}</span>${doneOf(r.entry)}` : null };
  }

  return {
    // the groups listed and the chips: every image is a card, those pass() leaves out hidden
    /** @param {{ groups: ListGroup[], pass: (r: ImageRow) => boolean, chip: Chip, counts: Record<Chip, number> }} shown */
    draw({ groups, pass, chip, counts }) {
      rows = new Map(groups.flatMap((g) => g.rows.map((r) => [r.id, r])));
      folders = new Map(groups.filter((g) => g.folder).map((g) => [g.key, /** @type {FolderSection} */ (g.folder)]));
      cards.set(groups.map((g) => ({ key: g.key, label: g.label, flat: g.flat, items: g.rows.map(cardOf) })));
      order = cards.filter((f) => pass(/** @type {ImageRow} */ (rows.get(f.id)))).map((f) => f.id);
      // a folder with no image listed keeps its heading where it is to be headed: one holding folders, or the list unfiltered
      for (const g of groups) { const h = g.folder?.headed ? rowsEl.querySelector(`.folder-head[data-id="${CSS.escape(g.key)}"]`) : null; if (h instanceof HTMLElement) h.hidden = false; }
      for (const g of groups) for (const r of g.rows) {
        const card = /** @type {HTMLElement} */ (cards.card(r.id));
        card.classList.add("img-row"); card.dataset.folder = r.folder;
        if (r.hiddenFromMembers) card.dataset.hidden = "true"; else delete card.dataset.hidden;
        card.dataset.preview = r.preview === "ok" && pictures.get(r.pictureKey) === null ? "none" : r.preview;
        const model = /** @type {"model" | "locked" | null} */ (r.model ? (r.model.lock === "locked" ? "locked" : "model") : null), saver = r.entry?.saved_by;
        const help = model && `${model === "locked" ? "Its model is locked by the study's owner" : "Its model is not locked"}${saver ? `. Last saved by ${saver}` : ""}`;
        const look = { model, help: help || undefined, wanted: !model && r.requested };
        if (JSON.stringify(marked.get(r.id)) !== JSON.stringify(look)) { marked.set(r.id, look); cards.mark(r.id, look); }
        pic(r, g.folder?.repeatHelp || "");
        // watched afresh, so a card in view already is told of again
        inView.unobserve(card); if (!pictures.has(r.pictureKey)) inView.observe(card);
      }
      for (const [name] of CHIPS) {
        const b = /** @type {HTMLElement} */ (chipsEl.querySelector(`[data-chip="${name}"]`));
        /** @type {HTMLElement} */ (b.querySelector(".n")).textContent = String(counts[name]); b.setAttribute("aria-pressed", String(name === chip));
      }
    },
    // what is typed in the name filter
    typed: () => filterEl.value.trim(),
    // the ids listed now, in order
    order: () => order,
    // the selection drawn on the cards and on each folder's checkbox: all, some or none of its images listed
    /** @param {(id: string) => boolean} has */
    select(has) {
      const listed = new Set(order);
      for (const id of rows.keys()) {
        const card = cards.card(id), on = has(id);
        if (!card) continue;
        card.setAttribute("aria-selected", String(on));
        const pick = /** @type {HTMLInputElement | null} */ (card.querySelector(".pick"));
        if (pick && pick.checked !== on) pick.checked = on;
      }
      for (const h of /** @type {NodeListOf<HTMLElement>} */ (rowsEl.querySelectorAll(".folder-head"))) {
        const box = /** @type {HTMLInputElement | null} */ (h.querySelector(".pick-folder"));
        if (!box) continue;
        const ids = [...rows.values()].filter((r) => r.folder === h.dataset.id && listed.has(r.id)).map((r) => r.id), n = ids.filter(has).length;
        box.checked = !!ids.length && n === ids.length; box.indeterminate = n > 0 && n < ids.length; box.disabled = !ids.length;
      }
    },
    // what is said beside a folder's heading
    /** @param {string} id @param {Said | null} said */
    said(id, said) {
      const p = rowsEl.querySelector(`.folder-head[data-id="${CSS.escape(id)}"] .folder-msg`);
      if (p) { p.textContent = said?.text || ""; p.classList.toggle("err", !!said?.err); }
    },
    /** @param {string} id */
    headOf: (id) => /** @type {HTMLElement | null} */ (rowsEl.querySelector(`.folder-head[data-id="${CSS.escape(id)}"]`)),
    /** @param {string} id */
    focus: (id) => cards.focus(id),
    // an image's thumbnail's address once read, null for none, undefined not yet read
    /** @param {string} id */
    picture: (id) => { const r = rows.get(id); if (r) ask(r); return r ? pictures.get(r.pictureKey) : undefined; },
    // the rail's folders under Images & Models: [{id, name, locked, images}]
    /** @param {RailFolder[]} list */
    drawRail(list) {
      rail.hidden = !list.length;
      redraw(rail, ...list.map((f) => {
        const b = el("button", { type: "button" }); b.dataset.folder = f.id;
        const bar = el("span", { className: "bar" }); bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0");
        bar.setAttribute("aria-valuenow", String(f.locked)); bar.setAttribute("aria-valuemax", String(f.images));
        bar.setAttribute("aria-label", `${f.name}: ${f.locked} of ${f.images} images have a locked model`);
        const fill = el("span"); fill.style.width = f.images ? `${(100 * f.locked) / f.images}%` : "0"; bar.append(fill);
        b.append(el("span", { className: "name" }, f.name), ...(f.repeated ? [repeatMark(f.repeatHelp)] : []), bar);
        return b;
      }));
    },
    // the chips' and the rail's own clicks, and the name filter's typing; Esc in it, or its ×, clears it
    wire() {
      filterEl.oninput = () => on.filter();
      const empty = () => { filterEl.value = ""; on.filter(); };
      filterEl.onkeydown = (e) => { if (e.key !== "Escape" || !filterEl.value) return; e.preventDefault(); empty(); };
      $("#images-filter-clear").onclick = () => { empty(); filterEl.focus(); };
      for (const [name] of CHIPS) /** @type {HTMLElement} */ (chipsEl.querySelector(`[data-chip="${name}"]`)).onclick = () => on.chip(name);
      rail.onclick = (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-folder]")); if (b) on.rail(/** @type {string} */ (b.dataset.folder)); };
    },
    clear() {
      cards.clear(); marked.clear(); rows = new Map(); folders = new Map(); order = [];
      rail.replaceChildren(); rail.hidden = true; filterEl.value = "";
      for (const [name] of CHIPS) { const b = /** @type {HTMLElement} */ (chipsEl.querySelector(`[data-chip="${name}"]`)); /** @type {HTMLElement} */ (b.querySelector(".n")).textContent = "0"; b.setAttribute("aria-pressed", String(name === "all")); }
    },
    forget() { pictures.clear(); asked.clear(); },
  };
}
