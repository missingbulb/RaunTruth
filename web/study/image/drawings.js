// The page's side of what a study in the sandbox draws over the image (req/shell/study/sandbox/drawings): its layers, each
// checked against the list of what a drawing may hold before any of it is used and then built anew; which of their
// elements is under the pointer; and the mark round that one and round the one selected, the page's own, for which the
// study is asked nothing (req/shell/study/sandbox/picking). A layer refused keeps the drawing it had.
import { redraw } from "../../base/redrawn.js";
import { popup } from "../../base/placement.js";
import { svgEl } from "../../base/svg.js";
import { maskPixels } from "../../sandbox/mask_drawn.js";
import { refused, WHY } from "../../sandbox/plain_data.js";
import { svgElements, svgTree } from "../../sandbox/svg_allowed.js";
import { canvasOf } from "../sandboxed_state.js";
import { kindsShown } from "./image_layers.js";
/** @import { Mask } from "../../sandbox/mask_drawn.js" */
/** @import { PageState } from "../study_contract.js" */
/** @import { LayerKind } from "./image_layers.js" */

/** @typedef {{ kind: LayerKind, image: number, group: SVGGElement | null, canvas: HTMLCanvasElement | null, ids: Map<string, SVGElement>, fixed: Set<SVGElement>, near: Set<SVGElement> }} Layer near: the elements met by their distance */
/** @typedef {{ id: string, layer: string }} Hit an element under the pointer, and the layer it is in */
/** @typedef {{ id: string, svg: string, before?: string }} Changed before: the element a new one stands under, by its id; the last where none is named */

// the most layers a study has, and elements a layer has by its changes
const LAYERS = 40, MOST = 50000;
// how far from an element, in screen pixels, the pointer is still on it, and how much wider the mark round it is
const REACH = 6, HALO = 6;
const AROUND = [[0, 0]].concat(...[2, 4, REACH].map((r) => Array.from({ length: 8 }, (_, k) => [r * Math.cos(k * Math.PI / 4), r * Math.sin(k * Math.PI / 4)])));

/**
 * @param {object} deps
 * @param {() => { overlay: HTMLElement, layer(name: string, kind: LayerKind): SVGGElement, toImage(e: { clientX: number, clientY: number }): number[] } | null} deps.view
 * @param {Pick<PageState, "get" | "watch">} deps.page
 * @param {() => number} deps.zoom
 * @param {() => unknown} deps.selected   the id of the element selected
 * @param {(id: string | null) => void} deps.hears  told the id of the clear element under the pointer as it changes, which the page has nothing to mark of
 * @param {AbortSignal} deps.signal
 */
export function sandboxedDrawings({ view, page, zoom, selected, hears, signal }) {
  /** @type {Map<string, Layer>} */
  const layers = new Map();
  const overlay = () => /** @type {HTMLElement} */ (view()?.overlay);
  const imageNow = () => canvasOf(page.get("image"));

  // ---- the layers
  /** @param {Layer} layer */
  function empty(layer) {
    layer.group?.remove(); layer.canvas?.remove();
    layer.group = layer.canvas = null; layer.ids = new Map(); layer.fixed = new Set(); layer.near = new Set();
  }
  function clear() { for (const layer of layers.values()) empty(layer); layers.clear(); hovers(null); says(null); mark(); }
  // an element's title is said in the page's own box for help, so it is kept from the browser, which would say it again
  /** @param {ReturnType<typeof svgTree>} tree @returns {SVGElement[]} */
  function built(tree) {
    const els = svgElements(tree, document);
    for (const title of els.flatMap((el) => within(el, "title"))) { title.parentElement?.setAttribute("data-words", title.textContent ?? ""); title.remove(); }
    return els;
  }
  /** @param {string} name @param {Layer} layer */
  const groupOf = (name, layer) => (layer.group?.isConnected ? layer.group : (layer.group = /** @type {NonNullable<ReturnType<typeof view>>} */ (view()).layer(`study:${name}`, layer.kind)));
  // an element kept to its size on the screen about its point of the image
  /** @param {SVGElement} el */
  const place = (el) => el.setAttribute("transform", `translate(${el.dataset.fixed}) scale(${1 / zoom()})`);
  /** @param {SVGElement} el @param {string} sel @returns {SVGElement[]} */
  const within = (el, sel) => [...(el.matches(sel) ? [el] : []), .../** @type {NodeListOf<SVGElement>} */ (el.querySelectorAll(sel))];
  /** @param {Layer} layer @param {SVGElement} el */
  function index(layer, el) {
    for (const e of within(el, "[data-id]")) layer.ids.set(/** @type {string} */ (e.dataset.id), e);
    for (const e of within(el, "[data-fixed]")) { layer.fixed.add(e); place(e); }
    for (const e of within(el, "[data-id][data-near]")) layer.near.add(e);
  }
  /** @param {Layer} layer @param {SVGElement} el */
  function forget(layer, el) {
    for (const e of within(el, "[data-id]")) layer.ids.delete(/** @type {string} */ (e.dataset.id));
    for (const e of within(el, "[data-fixed]")) layer.fixed.delete(e);
    for (const e of within(el, "[data-near]")) layer.near.delete(e);
  }

  const takes = {
    /** @param {{ image: number, layer: string, kind: LayerKind, svg?: string, mask?: Mask }} p */
    draw({ image, layer: name, kind, svg, mask }) {
      const over = imageNow();
      if (over?.n !== image) return;
      const had = layers.get(name);
      if ((svg !== undefined && mask) || (had && had.kind !== kind)) throw refused(WHY.MALFORMED);
      if (!had && layers.size >= LAYERS) throw refused(WHY.LONG);
      const els = built(svgTree(svg ?? "")), pixels = mask && maskPixels(mask, over);
      const layer = had ?? { kind, image, group: null, canvas: null, ids: new Map(), fixed: new Set(), near: new Set() };
      layers.set(name, layer);
      layer.ids = new Map(); layer.fixed = new Set(); layer.near = new Set();
      if (els.length || layer.group) {
        const g = groupOf(name, layer);
        for (const el of els.flatMap((e) => within(e, "[data-fixed]"))) place(el);
        if (g.firstChild) redraw(g, ...els); else g.append(...els);
        for (const el of /** @type {SVGElement[]} */ ([...g.children])) index(layer, el);
      }
      if (pixels) picture(layer, name, pixels, over); else { layer.canvas?.remove(); layer.canvas = null; }
      mark();
    },
    /** @param {{ image: number, layer: string, replace: Changed[], remove: string[] }} p */
    "draw.patch"({ image, layer: name, replace, remove }) {
      if (imageNow()?.n !== image) return;
      const layer = layers.get(name);
      if (!layer) throw refused(WHY.EARLY);
      // all of it read before any of it is used: each one element, of its own id, no id twice in the layer after it, and
      // none but the layer's outermost named, so that a layer never grows deeper than one drawing may be
      const inside = (/** @type {string | undefined} */ id) => id !== undefined && layer.ids.has(id) && layer.ids.get(id)?.parentNode !== layer.group;
      if (remove.some(inside) || replace.some((r) => inside(r.id) || inside(r.before))) throw refused(WHY.MALFORMED);
      if ((layer.group?.getElementsByTagName("*").length ?? 0) + replace.length > MOST) throw refused(WHY.LONG);
      const gone = new Set(remove), ids = new Set(layer.ids.keys());
      for (const id of [...gone, ...replace.map((r) => r.id)]) { const el = layer.ids.get(id); if (el) for (const e of within(el, "[data-id]")) ids.delete(/** @type {string} */ (e.dataset.id)); }
      const els = replace.map(({ id, svg, before }) => {
        const tree = svgTree(svg), [el] = built(tree);
        if (tree.length !== 1 || el.dataset.id !== id || gone.has(id) || (before !== undefined && (gone.has(before) || !layer.ids.has(before)))) throw refused(WHY.MALFORMED);
        for (const e of within(el, "[data-id]")) { const own = /** @type {string} */ (e.dataset.id); if (ids.has(own)) throw refused(WHY.MALFORMED); ids.add(own); }
        return el;
      });
      const g = groupOf(name, layer);
      for (const id of gone) { const el = layer.ids.get(id); if (el) { forget(layer, el); el.remove(); } }
      replace.forEach(({ id, before }, k) => {
        const was = layer.ids.get(id), under = before === undefined ? null : layer.ids.get(before) ?? null;
        let el = els[k];
        for (const e of within(el, "[data-fixed]")) place(e);
        if (!was) g.insertBefore(el, under);
        else { forget(layer, was); el = brought(was, el); }
        index(layer, el);
      });
      mark();
    },
  };
  // an element brought to what the new one is, or the new one in its place where it is of another kind
  /** @param {SVGElement} was @param {SVGElement} now */
  function brought(was, now) {
    if (was.localName !== now.localName) { was.replaceWith(now); return now; }
    for (const { name } of [...was.attributes]) if (!now.hasAttribute(name)) was.removeAttribute(name);
    for (const { name, value } of now.attributes) if (was.getAttribute(name) !== value) was.setAttribute(name, value);
    if (was.firstChild || now.firstChild) redraw(was, .../** @type {ChildNode[]} */ ([...now.childNodes]));
    return was;
  }

  // ---- a picture of pixels: a canvas between the image and what is drawn over it
  /** @param {Layer} layer @param {string} name @param {Uint8ClampedArray<ArrayBuffer>} pixels @param {{ W: number, H: number }} image */
  function picture(layer, name, pixels, { W, H }) {
    if (!layer.canvas?.isConnected) {
      layer.canvas = Object.assign(document.createElement("canvas"), { className: "study-mask", width: W, height: H });
      layer.canvas.dataset.layer = `study:${name}`;
      overlay().before(layer.canvas);
      size(layer.canvas); show();
    }
    /** @type {CanvasRenderingContext2D} */ (layer.canvas.getContext("2d")).putImageData(new ImageData(pixels, W, H), 0, 0);
  }
  /** @param {HTMLCanvasElement} c */
  const size = (c) => { c.style.width = `${c.width * zoom()}px`; c.style.height = `${c.height * zoom()}px`; };
  function show() {
    const on = kindsShown(page);
    for (const { canvas, kind } of layers.values()) if (canvas) canvas.hidden = !on[kind];
    mark();
  }

  // ---- what is under the pointer: an element of these layers, or, none said, of any but the handles'. One that says how
  // near a point it is met (data-near) is found by that alone, the nearest of those the pointer is that near
  /** @param {string} id @param {string} [layer] */
  const elementOf = (id, layer) => { for (const [name, { ids, kind }] of layers) if ((layer === undefined ? kind !== "edit" : name === layer) && ids.has(id)) return ids.get(id); return undefined; };
  /** @param {{ clientX: number, clientY: number }} e @param {ReadonlySet<string> | null} [among] @param {string | null} [but] an element seen through @returns {Hit | null} */
  function hit({ clientX, clientY }, among = null, but = null) {
    if (!layers.size) return null;
    const over = overlay();
    for (const [dx, dy] of AROUND) {
      for (const under of document.elementsFromPoint(clientX + dx, clientY + dy)) {
        if (!over.contains(under)) continue;
        const el = /** @type {SVGElement | null} */ (under.closest("[data-id]")), id = el?.dataset.id;
        if (id === undefined || id === but || el?.dataset.near) continue;
        for (const [layer, { ids, kind }] of layers) if ((among ? among.has(layer) : kind !== "edit") && ids.get(id) === el) return { id, layer };
      }
    }
    return nearest({ clientX, clientY }, among, but);
  }
  /** @param {{ clientX: number, clientY: number }} e @param {ReadonlySet<string> | null} among @param {string | null} but @returns {Hit | null} */
  function nearest(e, among, but) {
    /** @type {Hit | null} */
    let best = null, near = Infinity, at = /** @type {number[] | null} */ (null);
    for (const [layer, { kind, near: met }] of layers) {
      if (!met.size || !(among ? among.has(layer) : kind !== "edit")) continue;
      at ??= /** @type {NonNullable<ReturnType<typeof view>>} */ (view()).toImage(e);
      for (const el of met) {
        const [x, y, within_, least] = /** @type {string} */ (el.dataset.near).trim().split(/[\s,]+/).map(Number);
        const d = Math.hypot(x - at[0], y - at[1]), id = /** @type {string} */ (el.dataset.id);
        if (id !== but && d <= within_ + Math.max(least, REACH / zoom()) && d < near) { best = { id, layer }; near = d; }
      }
    }
    return best;
  }

  // ---- the marks round it and round the one selected: under the study's own drawing, so its colours stay as they are
  /** @type {Hit | null} */
  let hovered = null;
  // what an element is drawn with, by what it and those round it say: read off the drawing itself, since asking the browser
  // for it would have the page laid out at every move of a drag
  /** @param {SVGElement} el @returns {SVGElement[]} it and those round it in its layer */
  function upFrom(el) {
    const all = [];
    for (let e = /** @type {Element | null} */ (el); e instanceof SVGElement && !e.dataset.layer; e = e.parentElement) all.push(e);
    return all;
  }
  /** @param {SVGElement} el @param {string} name */
  const said = (el, name) => upFrom(el).find((e) => e.hasAttribute(name))?.getAttribute(name) ?? null;
  /** @param {SVGElement} el how many screen pixels one of its units is */
  const scaleOf = (el) => upFrom(el).reduce((by, e) => { for (const { matrix: m } of /** @type {SVGGraphicsElement} */ (e).transform?.baseVal ?? []) by *= Math.hypot(m.a, m.b); return by; }, zoom());
  const isClear = (/** @type {SVGElement | undefined} */ el) => el?.getAttribute("opacity") === "0";
  /** @param {string} id @param {string} what @param {string} [layer] @returns {SVGElement | null} */
  function halo(id, what, layer) {
    const el = elementOf(id, layer);
    // nothing round one that draws nothing: a clear one, or one met by its distance
    if (!el || isClear(el) || (el.dataset.near && (said(el, "stroke") ?? "none") === "none" && (said(el, "fill") ?? "none") === "none")) return null;
    const copy = /** @type {SVGElement} */ (el.cloneNode(true)), own = within(el, "*");
    within(copy, "*").forEach((c, k) => {
      for (const { name } of [...c.attributes]) if (name.startsWith("data-") || name === "pointer-events" || name === "opacity" || name === "cursor") c.removeAttribute(name);
      const from = own[k], wide = (said(from, "stroke") ?? "none") === "none" ? 0 : Number(said(from, "stroke-width") ?? 1) * (from.getAttribute("vector-effect") === "non-scaling-stroke" ? 1 : scaleOf(from));
      Object.assign(c.style, { fill: "none", stroke: "var(--gt-ring, var(--mark))", strokeWidth: `${(wide + HALO).toFixed(1)}px`, strokeDasharray: "none", strokeOpacity: "1", vectorEffect: "non-scaling-stroke" });
    });
    for (const title of copy.querySelectorAll("title")) title.remove();
    /** @type {SVGElement} */
    let out = copy;
    for (let up = el.parentElement; up && !(/** @type {HTMLElement} */ (up).dataset.layer); up = up.parentElement) {
      const g = svgEl("g"), turn = up.getAttribute("transform");
      if (turn) g.setAttribute("transform", turn);
      g.append(out); out = g;
    }
    const g = svgEl("g");
    g.dataset.id = what; g.dataset.of = id;
    g.append(out);
    return g;
  }
  function mark() {
    const now = selected(), on = [typeof now === "string" ? halo(now, "selected") : null, hovered && hovered.id !== now ? halo(hovered.id, "hovered", hovered.layer) : null].filter((g) => g !== null);
    /** @type {SVGGElement | null} */
    let g = view()?.overlay.querySelector('g[data-layer="marked"]') ?? null;
    if (!on.length && !g?.firstChild) return;
    g ??= /** @type {NonNullable<ReturnType<typeof view>>} */ (view()).layer("marked", "model");
    if (g.previousSibling) /** @type {ParentNode} */ (g.parentNode).prepend(g);
    redraw(g, ...on);
  }
  // what the element under the pointer says, beside the pointer
  const tip = /** @type {HTMLElement} */ (document.querySelector("#tip"));
  let saying = "";
  /** @param {PointerEvent | null} e @param {Hit | null} [on] */
  function says(e, on) {
    const el = on && elementOf(on.id, on.layer), words = /** @type {HTMLElement | null | undefined} */ (el?.closest("[data-words]") ?? el?.querySelector("[data-words]"))?.dataset.words;
    if (!e || !words) { if (saying && tip.textContent === saying) tip.hidden = true; saying = ""; return; }
    saying = words;
    if (tip.textContent !== words) tip.textContent = words;
    tip.hidden = false;
    popup(tip, { anchor: { x: e.clientX, y: e.clientY }, gap: 14 }).place();
  }
  let frame = 0;
  /** @type {PointerEvent | null} */
  let pointer = null;
  /** @param {Hit | null} now */
  const hovers = (now) => {
    if (now?.id === hovered?.id && now?.layer === hovered?.layer) return;
    hovered = now;
    mark();
    const told = now && isClear(elementOf(now.id, now.layer)) ? now.id : null;
    if (told !== heard) { heard = told; hears(told); }
  };
  let heard = /** @type {string | null} */ (null);
  /** @type {(e: PointerEvent) => Hit | null} */
  let under = (e) => hit(e);
  /** @param {PointerEvent | null} e */
  function hover(e) {
    pointer = e;
    // nothing to look for, so nothing to wait for the frame for
    if (!e || e.buttons) { cancelAnimationFrame(frame); frame = 0; hovers(null); says(null); return; }
    frame ||= requestAnimationFrame(() => { frame = 0; const on = pointer && under(pointer); hovers(on); says(pointer, on); });
  }
  page.watch(["modelShown", "analysis"], show, { signal });
  page.watch("image", clear, { signal });
  signal.addEventListener("abort", () => { cancelAnimationFrame(frame); clear(); });

  return {
    takes, hit, clear, mark,
    /** @param {HTMLElement} over  what the image is seen in @param {(e: PointerEvent) => Hit | null} looks  what is marked as under the pointer */
    follows(over, looks) {
      under = looks;
      over.addEventListener("pointermove", hover, { signal });
      over.addEventListener("pointerleave", () => hover(null), { signal });
    },
    zoomed() {
      for (const { canvas, fixed } of layers.values()) { if (canvas) size(canvas); for (const el of fixed) place(el); }
      mark();
    },
  };
}
