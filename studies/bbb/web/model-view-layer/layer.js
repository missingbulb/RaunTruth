// The BBB Leakage study's model view layer (req/shell/study/parts): while viewing, the last run's maps over the image (V's
// edge, IgG inside V and IgG outside it, each its own colour); each fragment a thin ring at its centre, and each vessel
// the tagger added a magenta ring, drawn alone as it enters, changes or leaves; the walk's item ringed in magenta, the
// ring dashed while annotating where the run gave a hint on it; the Model menu's look of these; a click on an item; and
// a curated ground truth's vessels.
import * as G from "../model/gt_actions.js";
import { radius, item, itemAt, itemsOf } from "../model/fragments.js";
import { paint } from "../model/maps.js";
/** @import { PartHooks, Frozen } from "../../../../web/study/study_contract.js" */
/** @import { Item, Fragment } from "../model/gt_actions.js" */
/** @import { Maps, MapsLook } from "../model/maps.js" */
/** @import { BbbPartShell, BbbShared } from "../bbb.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

// the Model menu's rows (study.json's modelMenu), each the class the overlay takes while it is off
/** @type {Record<string, string>} */
const SHOW = { "bbb-show-vessels": "no-vessels", "bbb-show-igg-in": "no-igg-in", "bbb-show-igg-out": "no-igg-out", "bbb-show-fragments": "no-fragments",
  "bbb-show-gt-cands": "no-gt-cands", "bbb-show-gt-added": "no-gt-added", "show-gt-frame": "no-gt-frame" };
// the maps' pictures, each its class and what it shows
/** @type {[cls: string, look: MapsLook][]} */
const PICTURES = [
  ["bbb-igg-out", { vessels: false, inside: false, outside: true }],
  ["bbb-igg-in", { vessels: false, inside: true, outside: false }],
  ["bbb-vessels", { vessels: true, inside: false, outside: false }],
];

/** @param {BbbPartShell} shell @param {Frozen<BbbShared>} shared @returns {PartHooks<string>["model-view-layer"]} */
export function mount(shell, shared) {
  const { $ } = shell, st = shell.state, el = shell.svg, w = shell.watched;
  const drawing = () => shell.viewer.layer("bbb", "model");

  // an item's state as the overlay styles it: the tagger's verdict, or todo; added by the tagger, or a fragment
  const kind = /** @param {Item} c */ (c) => G.isAdded(c.id) ? "item added" :
    `item found ${/** @type {Fragment} */ (c).verdict === "yes" ? "yes" : /** @type {Fragment} */ (c).verdict === "no" ? "no" : "todo"}`;
  const make = /** @param {Item} c */ (c) => el("circle", { class: kind(c), "data-item": c.id, cx: c.x, cy: c.y, r: radius(c) });

  // the maps, three pictures laid over the image, made anew as a run brings others
  /** @type {SVGGElement | null} */
  let maps = null;
  /** @param {Maps | null} m */
  const drawMaps = (m) => {
    maps?.remove(); maps = null;
    if (!m) return;
    const c = document.createElement("canvas");
    c.width = m.W; c.height = m.H;
    const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
    maps = el("g", { class: "bbb-maps" });
    for (const [cls, look] of PICTURES) {
      ctx.putImageData(new ImageData(paint(m, look), m.W, m.H), 0, 0);
      maps.append(el("image", { class: cls, href: c.toDataURL(), x: 0, y: 0, width: m.W, height: m.H, preserveAspectRatio: "none" }));
    }
    drawing().prepend(maps);
  };
  shared.onFound(() => drawMaps(shared.found().maps));

  // the items shown, each its ring; a layer the viewer made anew (another image) is drawn whole
  /** @type {Map<string, SVGCircleElement>} */
  const drawn = new Map();
  /** @type {SVGGElement | null} */
  let into = null;
  w.watchEach("items", (s) => itemsOf(s.shown), (c) => c.id, {
    enter: (c) => { if (into?.isConnected) { const d = make(c); drawn.set(c.id, d); into.append(d); } },
    update: (c, was) => {
      const d = drawn.get(c.id);
      if (!d) return;
      if (kind(c) !== kind(was)) d.setAttribute("class", kind(c));
      if (c.x !== was.x || c.y !== was.y || radius(c) !== radius(was)) for (const [k, v] of Object.entries({ cx: c.x, cy: c.y, r: radius(c) })) d.setAttribute(k, String(v));
    },
    exit: (c) => { drawn.get(c.id)?.remove(); drawn.delete(c.id); },
    done: (items) => {
      if (into?.isConnected) return;
      drawn.clear();
      if (!items.length) { into = null; return; }
      into = el("g", { class: "bbb-items" });
      into.append(...items.map((c) => { const d = make(c); drawn.set(c.id, d); return d; }));
      drawing().append(into);
      if (maps && !maps.isConnected) drawing().prepend(maps);
    },
  });

  // the walk's item, or the one picked: a magenta ring round it
  /** @type {SVGCircleElement | null} */
  let ring = null;
  w.watch("ring", (s) => {
    // its place alone: a verdict on the item leaves its ring as it is
    const c = item(s.shown, s.ui.selected);
    return { x: c?.x ?? 0, y: c?.y ?? 0, r: c && radius(c), zoom: s.ui.zoom, hinted: !!s.model && s.ui.selected != null && !!G.hintOf(s.model, s.ui.selected) };
  }, ({ x, y, r, zoom, hinted }) => {
    if (r == null) { ring?.remove(); ring = null; return; }
    const next = el("circle", { class: hinted ? "bbb-ring hinted" : "bbb-ring", cx: x, cy: y, r: r + 4 / zoom });
    if (ring?.isConnected) ring.replaceWith(next); else drawing().append(next);
    ring = next;
  }, { same: w.shallow });

  // annotating, the overlay takes its look; the Model menu's rows turn each kind of mark on or off
  const applyShow = () => {
    for (const [id, cls] of Object.entries(SHOW)) { const inp = /** @type {HTMLInputElement | null} */ ($("#" + id)); /** @type {Element} */ ($("#overlay")).classList.toggle(cls, !!inp && !inp.checked); }
  };
  w.watch("look", (s) => s.ui.tagging, (tagging) => { /** @type {Element} */ ($("#overlay")).classList.toggle("bbb-gt", tagging); applyShow(); });
  for (const id of Object.keys(SHOW)) $("#" + id)?.addEventListener("input", applyShow, { signal: shell.signal });

  return {
    pickAt: (e) => itemAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom))?.id ?? null,
    // out of annotating, a click rings an item or lets it go; annotating, the tasks pick it (req/shell/ground-truth/selection)
    pick: (id) => w.set({ selected: id && w.get().ui.selected !== id ? id : null }),
    // a curated ground truth's final results (req/shell/ground-truth/view): each vessel it holds, ringed
    showTruth(doc) {
      /** @type {Element} */ ($("#overlay")).querySelector(".bbb-truth")?.remove();
      const m = G.load(doc), g = el("g", { class: "bbb-truth" });
      const vessels = [...m.fragments.filter((f) => f.verdict === "yes"), ...m.added];
      for (const c of vessels) g.append(el("circle", { cx: c.x, cy: c.y, r: radius(c) }));
      drawing().append(g);
      return `${vessels.length} vessel${vessels.length === 1 ? "" : "s"} (${m.added.length} added by hand)`;
    },
    dropTruth() { /** @type {Element} */ ($("#overlay")).querySelector(".bbb-truth")?.remove(); },
  };
}
