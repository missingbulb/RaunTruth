// An image drawn as a card, the same in the main page's Open Image and Study Setup's Images & Models (req/shell/image-cards,
// req/shell/drive/dialog): the Wanted strip's place at its left edge, the thumbnail, the tags over the name and description, and
// at its right edge the kept mark beside the size over when it was opened and the model's icon; the cards under their groups'
// heads, kept card by card from one listing to the next (req/shell/kept-lists) and filtered in place. A host adds to a card
// through slots (a leading node before the thumbnail, trailing ones after the side column) and to a group's head through
// head(); a card with slots holds controls, so it is a focusable row rather than a button, the list one tab stop.
"use strict";
import { sizeParts } from "../base/text.js";
import { html, attrs, setHTML, fragment } from "../base/dom.js";
import { keptChildren } from "../base/kept_children.js";
import { redraw, redrawHTML } from "../base/redrawn.js";

const CUBE = html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14 5v6L8 14.5 2 11V5z"/><path d="M2 5l6 3.5L14 5M8 8.5v6"/></svg>`;
const LOCKED_CUBE = html`<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 1.5 12.5 4.7v5.6"/><path d="M7 1.5 1.5 4.7v6.6L7 14.5"/><path d="M1.5 4.7 7 8l5.5-3.3M7 8v6.5"/><rect x="10" y="11.5" width="7" height="5.5" rx="1" class="fill"/><path d="M11.5 11.5V10a2 2 0 0 1 4 0v1.5"/></svg>`;
const CHEVRON = html`<svg class="chev" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>`;

// a card's file: marks are chips before its tags (a host's own words, a hidden image's mark); ago is markup a host made
// (when it was opened); disabled greys it, help saying why; a folder opens and is not an image
/**
 * @typedef {{ id: string, name: string, folder?: boolean, tags?: string[], marks?: { text: string, className?: string, help?: string }[],
 *   description?: string, size?: number | null, ago?: import("../base/dom.js").Markup | null, disabled?: boolean, help?: string }} CardFile
 * @typedef {{ key: string, label: string, flat: boolean, items: CardFile[] }} CardGroup
 * @typedef {{ key: string, head?: CardGroup, file?: CardFile }} Drawn
 * @typedef {(f: CardFile) => boolean} Pass
 */
/**
 * @typedef {{
 *   leading?: (f: CardFile) => Node | null,
 *   trailing?: (f: CardFile) => Node[],
 *   tagChip?: (tag: string, f: CardFile) => HTMLElement | null,
 *   head?: (g: CardGroup, headEl: HTMLElement) => void,
 *   folds?: boolean,
 *   select?: "one" | "many",
 *   onChoose?: (f: CardFile, cardEl: HTMLElement, event: MouseEvent) => void,
 *   onEnter?: (f: CardFile) => void,
 *   onFold?: (g: CardGroup, open: boolean) => void,
 * }} CardOptions
 */

/**
 * @param {HTMLElement} list
 * @param {CardOptions} [options]
 */
export function imageCards(list, { leading, trailing, tagChip, head, folds = true, select, onChoose, onEnter, onFold } = {}) {
  // the markup's own attributes left as they are: one set again is a change all the same
  const say = (/** @type {string} */ name, /** @type {string} */ value) => { if (list.getAttribute(name) !== value) list.setAttribute(name, value); };
  if (!list.classList.contains("image-cards")) list.classList.add("image-cards");
  const slotted = !!(leading || trailing);
  if (select) {
    say("role", "grid");
    say("aria-multiselectable", String(select === "many"));
  }
  // the file and group each node stands for now, a kept node taking the newer
  const /** @type {Map<string, CardFile>} */ files = new Map(), /** @type {Map<string, HTMLElement>} */ cards = new Map();
  let /** @type {{ g: CardGroup, head: HTMLElement | null, ids: string[] }[]} */ groups = [];
  let /** @type {Pass} */ pass = () => true, /** @type {Set<string>} */ unfolded = new Set();
  const role = attrs({ role: select ? "gridcell" : null });
  const cell = (/** @type {string} */ cls, /** @type {unknown} */ inner) => html`<span class="${cls}" ${role}>${inner}</span>`;
  // a card's label and size, made once per file the listing gave: a card drawn again compares them with the last ones
  /** @type {WeakMap<CardFile, import("../base/dom.js").Markup>} */
  const labels = new WeakMap(), metas = new WeakMap();
  /** @param {CardFile} f */
  const labelOf = (f) => {
    let m = labels.get(f);
    if (m) return m;
    const chips = [...(f.marks || []).map((m) => html`<span ${attrs({ class: m.className ? "tag-chip " + m.className : "tag-chip", "data-help": m.help || null })}>${m.text}</span>`),
      ...(f.tags || []).map((t) => html`<span class="tag-chip" data-id="tag:${t}">${t}</span>`)];
    m = html`${chips.length ? html`<span class="tags">${chips}</span>` : ""}<span class="name">${f.name}</span>${f.description ? html`<span class="desc">${f.description}</span>` : ""}`;
    labels.set(f, m);
    return m;
  };
  /** @param {CardFile} f */
  const metaOf = (f) => {
    let m = metas.get(f);
    if (m) return m;
    const [n, unit] = f.size == null ? ["", ""] : sizeParts(f.size);
    m = html`${n}${unit ? html`<span class="unit">${unit}</span>` : ""}`;
    metas.set(f, m);
    return m;
  };
  // the host's chip in place of each tag's, keyed by its tag as the plain one is, so that a card drawn again keeps the chips that stay
  /** @type {(f: CardFile, label: ParentNode) => void} */
  const chipsFor = (f, label) => {
    const box = label.querySelector(".tags");
    if (!tagChip || !box) return;
    const own = /** @type {HTMLElement[]} */ ([...box.children]).slice((f.marks || []).length);
    (f.tags || []).forEach((t, i) => { const c = tagChip(t, f); if (c) { c.dataset.id = own[i].dataset.id; own[i].replaceWith(c); } });
  };
  /** @type {(f: CardFile, card: HTMLElement) => void} */
  const slots = (f, card) => {
    const lead = card.querySelector(":scope > .lead"), trail = card.querySelector(":scope > .trail");
    if (lead) redraw(lead, ...[leading?.(f)].filter(/** @returns {n is Node} */ (n) => !!n));
    if (trail) redraw(trail, ...(trailing?.(f) || []));
  };
  /** @param {CardFile} f */
  const makeCard = (f) => {
    const card = document.createElement(slotted ? "div" : "button");
    if (card instanceof HTMLButtonElement) card.type = "button";
    else { card.tabIndex = -1; if (select) card.setAttribute("role", "row"); }
    card.className = "item" + (f.folder ? " folder" : "") + (slotted ? " slotted" : "");
    card.setAttribute("aria-selected", "false");
    if (!f.folder) card.dataset.id = f.id;
    setHTML(card, html`<span class="strip" aria-hidden="true"></span>${slotted ? cell("lead", "") : ""}${cell("pic", "")}${cell("label", labelOf(f))}${
      cell("side", html`<span class="line"><span class="kept"></span><span class="meta">${metaOf(f)}</span></span><span class="line">${f.ago}<span class="model"></span></span>`)}${
      slotted ? cell("trail", "") : ""}`);
    chipsFor(f, /** @type {HTMLElement} */ (card.querySelector(":scope > .label"))); slots(f, card); able(f, card);
    const now = () => /** @type {CardFile} */ (files.get(f.id));
    // a click on a host's control in a slot is the control's, not the card's
    const inSlot = (/** @type {Event} */ e) => !!(/** @type {Element} */ (e.target).closest?.(".lead, .trail"));
    card.onclick = (e) => { if (!inSlot(e)) onChoose?.(now(), card, e); };
    card.ondblclick = (e) => { if (!inSlot(e)) onEnter?.(now()); };
    card.onkeydown = (e) => { if (e.key === "Enter" && e.target === card) { e.preventDefault(); onEnter?.(now()); } };
    return card;
  };
  /** @type {(f: CardFile, card: HTMLElement) => void} */
  const able = (f, card) => {
    if (card instanceof HTMLButtonElement) card.disabled = !!f.disabled;
    else if (f.disabled) card.setAttribute("aria-disabled", "true"); else card.removeAttribute("aria-disabled");
    if (f.help) card.dataset.help = f.help; else delete card.dataset.help;
  };
  /** @type {(card: HTMLElement, f: CardFile, was: CardFile) => void} */
  const refreshCard = (card, f, was) => {
    const label = /** @type {HTMLElement} */ (card.querySelector(":scope > .label"));
    if (labelOf(f).text !== labelOf(was).text) {
      const t = fragment(labelOf(f));
      chipsFor(f, t);
      redraw(label, ...t.childNodes);
    }
    const meta = /** @type {HTMLElement} */ (card.querySelector(".meta"));
    if (metaOf(f).text !== metaOf(was).text) redrawHTML(meta, metaOf(f));
    if ((f.ago?.text ?? "") !== (was.ago?.text ?? "")) {
      const model = /** @type {HTMLElement} */ (card.querySelector(".model")), line = /** @type {HTMLElement} */ (model.parentElement);
      redraw(line, ...(f.ago ? fragment(f.ago).childNodes : []), model);
    }
    able(f, card); slots(f, card);
  };
  /** @param {CardGroup} g */
  const makeHead = (g) => {
    const h = document.createElement(folds ? "button" : "div");
    if (h instanceof HTMLButtonElement) h.type = "button";
    else if (select) h.setAttribute("role", "row");
    h.className = "group";
    setHTML(h, html`${folds ? CHEVRON : ""}<span class="group-name">${g.label}</span><span class="group-count"></span>`);
    if (folds) h.onclick = () => { const now = groups.find((x) => x.head === h)?.g || g; onFold?.(now, h.getAttribute("aria-expanded") === "true"); };
    head?.(g, h);
    return h;
  };
  const kept = keptChildren(list, (/** @type {Drawn} */ d) => (d.file ? makeCard(d.file) : makeHead(/** @type {CardGroup} */ (d.head))), {
    refresh: (node, d, was) => {
      const el = /** @type {HTMLElement} */ (node);
      if (d.file && was.file) refreshCard(el, d.file, was.file);
      else if (d.head) {
        const name = /** @type {HTMLElement} */ (el.querySelector(".group-name"));
        if (name.textContent !== d.head.label) name.textContent = d.head.label;
        head?.(d.head, el);
      }
    },
  });
  /** @param {HTMLElement} card one tab stop for the list: this card's */
  const roving = (card) => { for (const c of cards.values()) c.tabIndex = c === card ? 0 : -1; };
  const api = {
    // the groups listed, each card standing for its file's id kept the same node
    /** @param {CardGroup[]} next */
    set(next) {
      /** @type {Drawn[]} */
      const drawn = [];
      files.clear();
      for (const g of next) {
        if (!g.flat) drawn.push({ key: "g\u0000" + g.key, head: g });
        for (const f of g.items) { drawn.push({ key: "f\u0000" + f.id, file: f }); files.set(f.id, f); }
      }
      kept.set(drawn);
      cards.clear();
      const nodes = /** @type {HTMLElement[]} */ ([...list.children]);
      let i = 0;
      groups = next.map((g) => {
        const h = g.flat ? null : nodes[i++], ids = g.items.map((f) => { cards.set(f.id, nodes[i++]); return f.id; });
        return { g, head: h, ids };
      });
      if (slotted && cards.size && ![...cards.values()].some((c) => c.tabIndex === 0)) roving(/** @type {HTMLElement} */ (cards.values().next().value));
      api.filter(pass, { unfolded });
    },
    // in place: a card its file does not pass is hidden, as is a group none of whose cards passes; a group folds unless it is
    // flat, the only one with a card passing, or unfolded. -> the files passing, in order, folded or not
    /** @type {(p?: Pass, o?: { unfolded?: Set<string> }) => CardFile[]} */
    filter(p = () => true, { unfolded: open = new Set() } = {}) {
      pass = p; unfolded = open;
      const live = groups.map((x) => ({ ...x, passing: x.ids.filter((id) => pass(/** @type {CardFile} */ (files.get(id)))) }));
      const lone = live.filter((x) => x.passing.length).length === 1;
      for (const { g, head: h, ids, passing } of live) {
        const shown = !folds || g.flat || lone || unfolded.has(g.key);
        if (h) {
          h.hidden = !passing.length; /** @type {HTMLElement} */ (h.querySelector(".group-count")).textContent = `(${passing.length})`;
          if (folds) h.setAttribute("aria-expanded", String(shown));
        }
        const set = new Set(passing);
        for (const id of ids) /** @type {HTMLElement} */ (cards.get(id)).hidden = !(set.has(id) && shown);
      }
      return live.flatMap((x) => x.passing.map((id) => /** @type {CardFile} */ (files.get(id))));
    },
    /** @param {string} id */
    card: (id) => cards.get(id) || null,
    /** @param {string} id */
    pic: (id) => /** @type {HTMLElement | null} */ (cards.get(id)?.querySelector(":scope > .pic") ?? null),
    // the model's icon (locked or not), its hover help, and the Wanted strip; what is left out stays as it is
    /** @type {(id: string, m: { model?: "model" | "locked" | null, help?: string, wanted?: boolean }) => void} */
    mark(id, { model, help, wanted }) {
      const card = cards.get(id);
      if (!card) return;
      if (wanted !== undefined) {
        card.classList.toggle("wanted", wanted); card.classList.toggle("shine", wanted);
        /** @type {HTMLElement} */ (card.querySelector(".strip")).textContent = wanted ? "Wanted" : "";
      }
      if (model === undefined) return;
      const icon = /** @type {HTMLElement} */ (card.querySelector(".model"));
      if (!model) {
        icon.replaceChildren(); delete icon.dataset.state; delete icon.dataset.help; icon.removeAttribute("role"); icon.removeAttribute("aria-label");
        return;
      }
      if (icon.dataset.state !== model) { setHTML(icon, model === "locked" ? LOCKED_CUBE : CUBE); icon.dataset.state = model; }
      if (help) icon.dataset.help = help; else delete icon.dataset.help;
      icon.setAttribute("role", "img"); icon.setAttribute("aria-label", model === "locked" ? "Locked model" : "Model");
    },
    // the card the keyboard is on: the list's one tab stop, focused
    /** @param {string} id */
    focus(id) { const c = cards.get(id); if (!c) return; if (slotted) roving(c); c.focus(); },
    clear() { api.set([]); },
  };
  return api;
}
