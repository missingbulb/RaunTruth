// Study Setup's list of images (req/setup/images-models): the rows of the folders listed, one an image with its thumbnail, the model's lock,
// last edit and count, and Open ↗; the chips that filter them by model state; the rail's folders with their progress; and a row opened
// in place with the image's facts and its model's. It draws what Data Management hands it and says what the person did through `on`.
"use strict";
import { lockIcon } from "../models/lock.js";
import { el } from "../base/dom.js";
import { redraw } from "../base/redrawn.js";
/** @import { Lent } from "./setup_parts.js" */
/** @import { SummaryEntry } from "./model_summary.js" */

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
 * An image's row: its preview ok, out of date or none; its picture read on demand, keyed by what it is a picture of; its model's
 * summary entry and the count it shows; the study page's addresses of it, null while the index has not numbered it
 * @typedef {{ id: string, name: string, sha: string | null, repeated: boolean, size: number | null, preview: "ok" | "stale" | "none", pictureKey: string,
 *   picture: () => Promise<string | null>, model: RowModel | null, entry: SummaryEntry | null, count: number | null | undefined, address: string | null,
 *   modelAddress: string | null, tags: string[], inherited: GivenTag[], description: string, msg: Said | null, locked: boolean }} ImageRow
 */
/**
 * A folder's section: the names its images share, its access, Update previews, its tags and its rows
 * @typedef {{ id: string, name: string, shared: { name: string, count: number }[], storeLink: string, storeName: string, repeatHelp: string,
 *   access: { key: string, text: string, help: string }, rows: ImageRow[], updatable: boolean, updateHelp: string, tags: string[],
 *   inherited: GivenTag[], msg: Said | null }} FolderSection
 */
/**
 * A folder in the rail, with its progress
 * @typedef {{ id: string, name: string, images: number, locked: number, repeated: boolean, repeatHelp: string }} RailFolder
 */
/**
 * What the person did in the list
 * @typedef {{ open(id: string): void, tag(target: TagTarget, text: string, input: HTMLInputElement): void, untag(target: TagTarget, tag: string): void,
 *   describe(id: string, text: string): void, update(folderId: string, button: HTMLButtonElement): void, folder(id: string): void, chip(name: Chip): void }} ListActions
 */

const NONE = "—";
const dash = (/** @type {unknown} */ v) => (v == null || v === "" ? NONE : String(v));
// the chips, in the order they show: what each lists
/** @type {[Chip, string][]} */
export const CHIPS = [["all", "All"], ["locked", "Locked"], ["unlocked", "Unlocked"], ["none", "No model"]];
/** @type {(row: Pick<ImageRow, "model">) => Chip} */
export const lockState = (row) => (row.model ? row.model.lock : "none");

// ctx: $, esc, sizeText; on: {open(id), tag(target, text), untag(target, tag), describe(id, text), update(folderId, button), folder(id), chip(name)}
/**
 * @param {Pick<Lent, "$" | "esc" | "sizeText" | "status"> & { on: ListActions }} ctx
 */
export function imagesList({ $, esc, sizeText, status, on }) {
  const rowsEl = $("#images-rows"), chipsEl = $("#images-chips"), rail = $("#rail-folders");
  // a thumbnail's address once it is known, by the image's id and SHA-256: null for none
  /** @type {Map<string, string | null>} */
  const pictures = new Map();
  const day = (/** @type {string | null} */ iso) => { const d = new Date(/** @type {string} */ (iso)); return Number.isNaN(+d) ? iso : d.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" }); };

  // the thumbnail: the picture, once it is read, and over it the model's drawing, or the mark that it has one
  /** @param {ImageRow} row */
  function pic(row) {
    const box = el("span", { className: "pic" + (row.preview === "none" || pictures.get(row.pictureKey) === null ? " none" : "") });
    const show = (/** @type {string | null} */ src) => {
      const here = rowsEl.querySelector(`.img-row[data-id="${CSS.escape(row.id)}"] .pic`);
      if (!here) return;
      const img = here.querySelector("img");
      if (src) { if (!img) here.prepend(Object.assign(new Image(), { alt: "", src })); else if (img.getAttribute("src") !== src) img.src = src; return; }
      img?.remove(); here.classList.add("none"); const line = /** @type {HTMLElement} */ (here.closest(".img-row")); if (line.dataset.preview === "ok") line.dataset.preview = "none";
    };
    // while its picture is read again, the one on show stays
    const showing = pictures.has(row.pictureKey) ? null : rowsEl.querySelector(`.img-row[data-id="${CSS.escape(row.id)}"] .pic img`)?.getAttribute("src");
    if (pictures.get(row.pictureKey) || showing) box.append(Object.assign(new Image(), { alt: "", src: pictures.get(row.pictureKey) || showing }));
    else if (!pictures.has(row.pictureKey) && row.picture) row.picture().then((src) => { pictures.set(row.pictureKey, src || null); show(src); }, () => { pictures.set(row.pictureKey, null); show(null); });
    const drawing = row.entry?.drawing;
    if (drawing?.size) {
      const [W, H] = drawing.size, r = Math.max(W, H) / 70;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "drawing"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("aria-hidden", "true");
      for (const [x, y] of drawing.dots || []) {
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("cx", String(x)); c.setAttribute("cy", String(y)); c.setAttribute("r", r.toFixed(2)); svg.append(c);
      }
      box.append(svg);
    } else if (row.entry) {
      const mark = el("span", { className: "model-mark" }); mark.dataset.help = "It has a model";
      box.append(mark);
    }
    return box;
  }

  /** @param {string} tag @param {string} [from] */
  const chipEl = (tag, from) => {
    const c = el("span", { className: "tag-chip" + (from ? " inherited" : "") }); c.textContent = tag; c.dataset.tag = tag;
    if (from) c.append(el("small", { className: "from", textContent: ` from folder ${from}` }));
    return c;
  };
  // a tag's chip with its button to take it off
  /** @param {string} tag @param {(tag: string) => void} untag */
  const ownChip = (tag, untag) => {
    const c = chipEl(tag), x = el("button", { className: "untag", type: "button" }, "×");
    x.dataset.help = `Take ${tag} off`; x.dataset.needsNetwork = ""; x.onclick = (e) => { e.stopPropagation(); untag(tag); };
    c.append(x);
    return c;
  };
  // the field a tag is typed in, and its button
  /** @param {(text: string, input: HTMLInputElement) => void} add */
  function tagAdder(add) {
    const wrap = el("div", { className: "tags-add-row" }), input = el("input", { className: "tags-add", type: "text", spellcheck: false, autocomplete: "off", placeholder: "Add a tag" });
    input.setAttribute("aria-label", "A tag to add"); input.dataset.needsNetwork = ""; input.dataset.logAs = "a tag typed to add";
    const go = el("button", { className: "tags-add-go", type: "button" }, "Add"); go.dataset.needsNetwork = "";
    // the field the event came from, the one standing on the page: a redraw keeps it and drops the one made here
    const field = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (/** @type {Element} */ (/** @type {Element} */ (e.currentTarget).closest(".tags-add-row")).querySelector(".tags-add"));
    go.onclick = (e) => { e.stopPropagation(); const i = field(e); add(i.value, i); };
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); const i = field(e); add(i.value, i); } };
    wrap.append(input, go);
    return wrap;
  }

  // a link to the image, or to the image with its model, copied by a click (req/setup/image)
  /** @param {string} href @param {boolean} withModel */
  function copyLink(href, withModel) {
    const a = el("a", { className: "copy-link", href, textContent: new URL(href, location.href).pathname + new URL(href, location.href).hash });
    a.dataset.logAs = withModel ? "the link to an image and its model" : "the link to an image";
    a.setAttribute("aria-label", withModel ? "Copy the link to the image with its model" : "Copy the link to the image");
    a.onclick = (e) => {
      e.preventDefault();
      navigator.clipboard.writeText(/** @type {HTMLAnchorElement} */ (e.currentTarget).href).then(() => status("Link copied."), () => status("Could not copy the link.", true));
    };
    return a;
  }

  /** @param {ImageRow} row @param {FolderSection} section */
  function facts(row, section) {
    const box = el("div", { className: "img-open" });
    const dl = (/** @type {[label: string, key: string, text: string | null][]} */ items) => {
      const d = el("dl");
      for (const [label, key, text] of items) { const dd = el("dd", {}, text); dd.dataset.fact = key; d.append(el("dt", {}, label), dd); }
      return d;
    };
    const image = el("div", { className: "facts-image" }), model = el("div", { className: "facts-model" });
    image.append(dl([["Folder", "folder", section.name], ["Size", "size", row.size == null ? NONE : sizeText(row.size)]]));
    const list = el("div", { className: "tags-list" }); list.dataset.logAs = "a tag of the image";
    list.append(...row.tags.map((t) => ownChip(t, (x) => on.untag({ kind: "image", id: row.id, folder: section.id }, x))), ...row.inherited.map((g) => chipEl(g.tag, g.from)));
    /** @type {TagTarget} */
    const target = { kind: "image", id: row.id, folder: section.id };
    const adder = tagAdder((text, input) => on.tag(target, text, input));
    const desc = el("textarea", { className: "desc", rows: 3, value: row.description || "" });
    desc.dataset.needsNetwork = ""; desc.dataset.logAs = "an image's description"; desc.setAttribute("aria-label", "Description");
    desc.onchange = (e) => on.describe(row.id, /** @type {HTMLTextAreaElement} */ (e.currentTarget).value.trim());
    const label = el("label", { className: "desc-row" }); label.append(el("span", { className: "hint" }, "Description"), desc);
    const says = el("p", { className: "tags-msg hint", role: "status" });
    if (row.msg) { says.textContent = row.msg.text; says.classList.toggle("err", !!row.msg.err); }
    image.append(list, adder, label, says);
    const cur = row.entry, m = row.model;
    const state = !m ? "No model" : m.lock === "locked" ? `Locked${m.by ? " by " + m.by : ""}` : "Unlocked";
    model.append(dl([
      ["State", "state", state], ["Made by", "maker", cur ? dash(cur.made_by) : NONE], ["Last saved", "saved", m ? day(m.modified) : NONE],
      ["Started", "started", cur ? dash(cur.started) : NONE], ["Reviewed", "reviewed", cur && typeof cur.reviewed === "boolean" ? (cur.reviewed ? "Yes" : "No") : NONE],
      ["History", "history", cur && Number.isInteger(cur.edits) ? `${cur.edits} ${cur.edits === 1 ? "edit" : "edits"}` : NONE],
    ]));
    if (row.address) {
      if (m) model.append(el("a", { className: "lock-link", href: row.modelAddress, target: "_blank", rel: "noopener" }, "Lock on the study page ↗"));
      image.append(copyLink(row.address, false), ...(m ? [copyLink(/** @type {string} */ (row.modelAddress), true)] : []));
    }
    box.append(image, model);
    return box;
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

  /** @param {ImageRow} row @param {FolderSection} section @param {boolean} opened */
  function rowEl(row, section, opened) {
    const r = el("div", { className: "img-row" }); r.dataset.id = row.id; r.dataset.preview = row.preview === "ok" && pictures.get(row.pictureKey) === null ? "none" : row.preview; r.setAttribute("role", "row"); r.tabIndex = 0;
    r.setAttribute("aria-expanded", String(opened));
    const pick = el("input", { className: "pick", type: "checkbox" });
    pick.dataset.id = row.id; pick.dataset.needsNetwork = ""; pick.setAttribute("aria-label", `Select ${row.name}`); pick.dataset.help = "Select it, to act on the images selected together";
    const name = el("span", { className: "name" }, row.name);
    const thumb = pic(row);
    if (row.repeated) thumb.append(repeatMark(section.repeatHelp));
    r.append(pick, thumb, name);
    const m = row.model;
    if (m) {
      const lock = el("span", { className: "lock" }); lock.dataset.state = m.lock;
      lock.dataset.help = m.lock === "locked" ? "Its model is locked by the study's owner" : "Its model is not locked";
      lock.innerHTML = lockIcon(m.lock === "locked");
      const time = el("time", { dateTime: m.modified }, day(m.modified));
      const when = el("span", { className: "edited" }); when.append(time);
      const count = el("span", { className: "count" }, row.entry ? dash(row.count) : NONE);
      r.append(lock, when, count);
    }
    if (row.address) {
      const open = el("a", { className: "open", href: row.address, target: "_blank", rel: "noopener" }, "Open ↗");
      open.dataset.logAs = "an image's link to the study page";
      r.append(open);
    }
    r.onclick = (e) => { if (!/** @type {Element} */ (e.target).closest(".pick, a, button")) on.open(row.id); };
    r.onkeydown = (e) => { if (e.key === "Enter" && e.target === e.currentTarget) on.open(row.id); };
    return r;
  }
  
  // a folder's head: its name, its access, Update previews, its tags and what it says of its work
  /** @param {FolderSection} section */
  function head(section) {
    const h = el("header"), name = el("h3", { className: "folder-name" }, section.name);
    const access = el("span", { className: "access" }, section.access.text); access.dataset.access = section.access.key; access.dataset.help = section.access.help;
    const update = el("button", { className: "update-previews", type: "button", disabled: !section.updatable }, "Update previews");
    update.dataset.needsNetwork = ""; update.dataset.help = section.updateHelp;
    update.onclick = (e) => on.update(section.id, /** @type {HTMLButtonElement} */ (e.currentTarget));
    const tags = el("div", { className: "folder-tags" }), list = el("div", { className: "tags-list" });
    /** @type {TagTarget} */
    const target = { kind: "folder", id: section.id };
    list.append(...section.tags.map((t) => ownChip(t, (x) => on.untag(target, x))), ...section.inherited.map((g) => chipEl(g.tag, g.from)));
    tags.append(list, tagAdder((text, input) => on.tag(target, text, input)));
    const msg = el("p", { className: "folder-msg hint", role: "status" });
    if (section.msg) { msg.textContent = section.msg.text; msg.classList.toggle("err", !!section.msg.err); }
    h.append(name, access, update, tags, msg);
    return h;
  }

  /** @type {string | null} */
  let shownOpen = null;
  const kept = () => [.../** @type {NodeListOf<HTMLInputElement>} */ (rowsEl.querySelectorAll(".tags-add"))].map(/** @returns {[id: string, kind: "image" | "folder", value: string, focus: boolean]} */ (i) => [/** @type {string} */ (/** @type {HTMLElement} */ (i.closest("section")).dataset.id), i.closest(".img-open") ? "image" : "folder", i.value, i === document.activeElement]);

  return {
    // sections: [{id, name, access, updatable, updateHelp, tags, inherited, msg, rows}]; opened the image id open, or null
    /** @param {{ sections: FolderSection[], opened: string | null, chip: Chip, counts: Record<Chip, number> }} shown */
    draw({ sections, opened, chip, counts }) {
      const was = kept(), coming = opened && opened !== shownOpen;
      shownOpen = opened;
      redraw(rowsEl, ...sections.map((s) => {
        const sec = el("section", { className: "folder-rows" }); sec.dataset.id = s.id;
        const rows = el("div", { className: "rows" });
        for (const row of s.rows) {
          rows.append(rowEl(row, s, row.id === opened));
          if (row.id === opened) rows.append(facts(row, s));
        }
        sec.append(head(s), ...s.shared.map((g) => banner(s, g)), rows);
        return sec;
      }));
      for (const [id, kind, value, focus] of was) {
        if (!value) continue;
        const scope = /** @type {HTMLInputElement | null} */ (kind === "folder" ? rowsEl.querySelector(`section[data-id="${CSS.escape(id)}"] > header .tags-add`) : rowsEl.querySelector(".img-open .tags-add"));
        if (scope) { scope.value = value; if (focus) scope.focus(); }
      }
      // what the row opened first, then the row, which stays in view where both do not fit
      if (coming) for (const shown of [rowsEl.querySelector(".img-open"), rowsEl.querySelector(`.img-row[data-id="${CSS.escape(/** @type {string} */ (opened))}"]`)]) shown?.scrollIntoView({ block: "nearest" });
      for (const [name] of CHIPS) {
        const b = /** @type {HTMLElement} */ (chipsEl.querySelector(`[data-chip="${name}"]`));
        /** @type {HTMLElement} */ (b.querySelector(".n")).textContent = String(counts[name]); b.setAttribute("aria-pressed", String(name === chip));
      }
    },
    // the rail's folders under Images & Models: [{id, name, locked, images}], the one chosen pressed
    /** @param {RailFolder[]} folders @param {string | null} chosen */
    drawRail(folders, chosen) {
      rail.hidden = !folders.length;
      redraw(rail, ...folders.map((f) => {
        const b = el("button", { type: "button" }); b.dataset.folder = f.id; b.setAttribute("aria-pressed", String(f.id === chosen));
        const bar = el("span", { className: "bar" }); bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0");
        bar.setAttribute("aria-valuenow", String(f.locked)); bar.setAttribute("aria-valuemax", String(f.images));
        bar.setAttribute("aria-label", `${f.name}: ${f.locked} of ${f.images} images have a locked model`);
        const fill = el("span"); fill.style.width = f.images ? `${(100 * f.locked) / f.images}%` : "0"; bar.append(fill);
        b.append(el("span", { className: "name" }, f.name), ...(f.repeated ? [repeatMark(f.repeatHelp)] : []), bar);
        return b;
      }));
    },
    // the chips' own clicks
    wire() {
      for (const [name] of CHIPS) /** @type {HTMLElement} */ (chipsEl.querySelector(`[data-chip="${name}"]`)).onclick = () => on.chip(name);
      rail.onclick = (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-folder]")); if (b) on.folder(/** @type {string} */ (b.dataset.folder)); };
    },
    clear() {
      rowsEl.replaceChildren(); rail.replaceChildren(); rail.hidden = true;
      for (const [name] of CHIPS) { const b = /** @type {HTMLElement} */ (chipsEl.querySelector(`[data-chip="${name}"]`)); /** @type {HTMLElement} */ (b.querySelector(".n")).textContent = "0"; b.setAttribute("aria-pressed", String(name === "all")); }
    },
    forget() { pictures.clear(); },
    esc,
  };
}
