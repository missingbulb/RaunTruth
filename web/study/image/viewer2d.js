// The 2D viewer: the opened image on a canvas, the study's drawing over it in an SVG in image
// coordinates, zoom (buttons, the wheel), pan (dragging), the minimap that shows and moves the part in view,
// each channel's row (shown or not, its black and white points) and the ruler. It draws from the
// page's state: the image open, and the minimap's mode and opacity. A study reaches it as shell.viewer; another
// viewer (3D, say) is a module with the same interface.
//
// The study's hooks it calls: pickAt(event) -> what was clicked, or null; pick(it) when a click, not a
// drag, landed on it, pick(null) when it landed on nothing; open(it) when a double click did; step(dir) on a sideways swipe; capturesPointer() while the study's own tool (a
// lasso, say) takes the pointer; press(event) -> what a gesture of the study's does with that press ({move, up, cancel},
// up answering true for one let go in place, a click of the view's still), or null for a press of the view's, clicked(event)
// whether a click is a gesture's, and follows() while one follows the pointer from click to click; zoomed() after
// every zoom; menuAt(event) -> the items of the right-click menu at that point,
// each {label, run()}, {label, why} greyed saying why it does not apply there, or {note} a plain line; none for no menu,
// or a promise of them (req/shell/image/menu). openMenu(event) opens that menu at the event's point, as a right-click does, and closeMenu() closes it. A study's press listener that calls preventDefault()
// takes that press, which then never pans the view nor picks.
//
// layer(name, kind) is a group of the overlay for a study to draw into, inside its kind's group (req/shell/image/layers):
// "tools", "model" or "edit", bottom to top, which the shell shows or hides; a layer with no kind, or another, is refused.
// ring(box | null, {pan}) rings a box of the image, [x0, y0, x1, y1] in its pixels, in a tools layer of its own that no zoom
// thins below two screen pixels (the Edit History window's hover, req/shell/ground-truth/history); pan scrolls to it when
// its middle is out of view (inView(box) says so); null takes the ring away. The 3D viewer's ring sits at the stack's middle depth and never pans.
// frame(box, fill) brings a box into view, the zoom changed only to fill that much of the view when more than half again away
// from it (req/shell/image/frame).
import { resolve, ramp } from "../../formats/channels.js";
import { channelRows } from "../../formats/channel_rows.js";
import { channelKeys } from "./channel_keys.js";
import { asLoaded } from "../../base/as_loaded.js";
import { actionsOwn } from "../actions.js";
import { drag } from "../../base/drag.js";
import { areaMap } from "./gt_area_map.js";
import { svgEl } from "../../base/svg.js";
import { popup } from "../../base/placement.js";
import { el } from "../../base/dom.js";
import { KINDS, kindOf, kindsShown } from "./image_layers.js";
import { put, redraw as drawAgain } from "../../base/redrawn.js";
/** @import { Query } from "../../shell/page.js" */
/** @import { StudyChannel } from "../../formats/channels.js" */
/** @import { RowChannel } from "../../formats/channel_rows.js" */
/** @import { Box, MenuItem, PageImage, PageState, PartHooks, ShellState, StudyActions, StudyManifest } from "../study_contract.js" */
/** @import { AreaMap } from "./gt_area_map.js" */
/** @import { Held } from "./gestures.js" */
/** @import { LayerKind } from "./image_layers.js" */

// what the viewers need of the shell: its lookup, its own fields, the page's state and the study on show
/** @typedef {{ $: Query, state: ShellState, page: Pick<PageState, "get" | "watch">, study: StudyManifest | null, actions: Pick<StudyActions, "add" | "refresh"> }} ViewerShell */
// the study's hooks the viewers call
/**
 * @typedef {PartHooks["model-view-layer"] & PartHooks["model-edit-layer"] & PartHooks["context-menu"]
 *   & Pick<PartHooks["ground-truth-tasks"], "step"> & GestureHooks} ViewerHooks
 */
/** @typedef {{ press(e: PointerEvent): Held | null, clicked(e: PointerEvent): boolean, follows(): boolean }} GestureHooks a study's gestures in the sandbox (gestures.js) */
// a channel's row as the viewers draw from it, in plane order
/** @typedef {RowChannel} ViewChannel */
// where the view looks: the image point at its middle, and its zoom
/** @typedef {{ x: number, y: number, zoom: number }} Look */
// a row another viewer adds under a channel's: given the channel, its place, its row, its colour picker and a redraw
/** @typedef {(channel: ViewChannel, k: number, parts: { row: HTMLDivElement, pick: HTMLInputElement, redraw: () => void }) => Node[] | null | undefined} RowsWith */
// the marks a ruler draws under its line, made with the SVG maker, its length on the screen given
/** @typedef {(make: typeof svgEl, len: number) => SVGElement[]} RulerUnder */
// a press on the view, until it moves far enough to be a pan or is let go as a click
/** @typedef {{ x: number, y: number, l: number, t: number, c: unknown, down: PointerEvent }} Press */
// an item of the right-click menu, as it is drawn
/** @typedef {{ readonly label?: string, run?(): void, readonly why?: string, readonly note?: string }} MenuLine */

// the viewer's tools a study may hide, by the names its study.json's view.hide gives them; "channels" there hides the
// channel rows
const HIDEABLE = { ruler: "#ruler-btn" };

const make = svgEl;

// a ruler's length as it reads: d in µm when the unit is "µm", else in pixels
/**
 * @param {number} d
 * @param {"µm" | "px"} unit
 */
export function rulerText(d, unit) {
  return unit === "µm" ? `${d.toFixed(d < 10 ? 2 : d < 100 ? 1 : 0)} µm` : `${d.toFixed(d < 100 ? 1 : 0)} px`;
}
// a ruler drawn into svg, in its pixels: the line from a to b ([x, y]) with a tick across each end, the text above
// its middle clear of the line whatever its slant, and under it the marks under(make) gives
/**
 * @param {Element} svg
 * @param {number[]} a
 * @param {number[]} b
 * @param {string} text
 * @param {RulerUnder} [under]
 */
export function rulerMarks(svg, [x1, y1], [x2, y2], text, under = () => []) {
  const len = Math.hypot(x2 - x1, y2 - y1), nx = len ? (y1 - y2) / len : 0, ny = len ? (x2 - x1) / len : 1, t = 7;
  const d = `M${x1},${y1}L${x2},${y2}M${x1 - nx * t},${y1 - ny * t}L${x1 + nx * t},${y1 + ny * t}M${x2 - nx * t},${y2 - ny * t}L${x2 + nx * t},${y2 + ny * t}`;
  const drawn = make("text", { "text-anchor": "middle", "dominant-baseline": "central" });
  drawn.textContent = text;
  drawAgain(svg, ...under(make, len), make("path", { class: "halo", d }), make("path", { class: "mark", d }), drawn);
  const label = /** @type {SVGTextElement} */ (svg.lastElementChild);
  const { width: w, height: h } = label.getBBox(), s = ny > 0 ? -1 : 1, off = 6 + Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2;
  label.setAttribute("x", String((x1 + x2) / 2 + nx * off * s)); label.setAttribute("y", String((y1 + y2) / 2 + ny * off * s));
}

// zoomed(zoom): told each time the zoom changes
/**
 * @param {ViewerShell} shell
 * @param {{ zoomed?: (zoom: number) => void }} [opts]
 */
export function viewer(shell, { zoomed = () => {} } = {}) {
  const { $, state: st, page } = shell;
  // what an image changes on the page, as it loaded: put back when none is open
  const asBuilt = asLoaded(["#stage", "#minimap .mm-body", "#zoom-label"].map((s) => $(s)), actionsOwn);
  let /** @type {Partial<ViewerHooks>} */ hooks = {}, /** @type {StudyChannel[]} */ declared = [], /** @type {ViewChannel[]} */ chans = [], /** @type {number[] | null} */ ringAt = null;


  // ---------- the channels ----------
  // One row per channel of the image on show, or per channel the study names before one: what the study says
  // of it, else what the file says, else its place. Each row's checkbox shows or hides it, its
  // slider holds its black and white points and its colour picker recolours it; a double click on the slider
  // puts the points back. They start over with every image. Rows another viewer puts under them (rowsAfter) follow,
  // and another viewer may add to each channel's row (rowsWith: given the channel, its place, its row, its colour
  // picker and a redraw, it returns the rows to put under that one).
  let /** @type {Node[]} */ added = [], /** @type {RowsWith | null} */ withRow = null;
  // none before an image shows (req/shell/channels/rows)
  function rows() {
    channelRows({
      host: $("#channels"), channels: listed() && st.img ? chans : [], el, added,
      onChange: (_, { soon }) => { keys.draw(); if (soon) later(); else redraw(); },
      withRow: (c, k, { row, pick }) => withRow?.(c, k, { row, pick, redraw }),
    });
    keys.draw();
  }
  // whether the study lists its channels at all
  const listed = () => !(shell.study?.view?.hide || []).includes("channels");
  // the channels' keys, each ticking its row's own box, so row, key and picture never part
  const keys = channelKeys({ actions: shell.actions, channels: () => (listed() && st.img ? chans : []),
    flip: (c) => {
      const box = /** @type {HTMLInputElement} */ ($(`#show-${chans.indexOf(c)}`));
      box.checked = !c.on; box.onchange?.(new Event("change"));
    } });
  // the channels for n planes and what the file says of them, each with the points it starts from
  /**
   * @param {number} n
   * @param {PageImage["channels"] | null | undefined} file
   */
  function choose(n, file) {
    chans = resolve(declared, file, n).map((c) => ({ ...c, on: c.shown, base: { black: c.black, white: c.white } }));
    rows();
  }
  // the channels the study names; one that comes in brings its own
  /** @param {StudyChannel[]} list */
  function setChannels(list) {
    declared = list;
    choose(st.img ? st.img.n : list.length, st.img?.file);
    if (st.img) draw();
  }
  const shown = () => chans.map((c) => c.on);
  const redraw = () => { if (st.img) draw(); };
  // who hears each redraw of the channels: the 3D viewer, which draws from the same rows
  const /** @type {(() => void)[]} */ drawnHeard = [];
  let frame = 0;
  const later = () => { frame = frame || requestAnimationFrame(() => { frame = 0; redraw(); }); };

  // the image open, from the page's state: {W, H, planes, channels}, planes the channels' 8-bit pixels, H*W each,
  // one after another; channels what the file says of each, [{name, colour}], when the study's Python says it.
  // There are as many channels as those, else as the study names; bytes past them are the study's own.
  /** @param {PageImage} im */
  function show(im) {
    const held = Math.floor(im.planes.length / (im.W * im.H));
    const n = Math.min(held, im.channels ? im.channels.length : declared.length || held);
    st.W = im.W; st.H = im.H; st.img = { planes: im.planes, n, file: im.channels || null }; st.plain = null;
    choose(n, st.img.file);
    ruler.reset(); draw();
    $("#empty").hidden = true; $("#stage").hidden = false;
    fit();
    tools();
  }
  // no image: the page as before any
  function blank() {
    st.img = null; st.plain = null; st.W = st.H = 0;
    asBuilt();
    ruler.reset(); clear();
    const c = /** @type {HTMLCanvasElement} */ ($("#base")); c.width = c.height = 0; shrinkLater();
    $("#empty").hidden = false; $("#stage").hidden = true;
    choose(declared.length, null); tools(); showView();
  }
  // the channels added, each in its colour between its points: list [{on, colour, black, white}] in plane order
  /**
   * @param {ViewChannel[]} list
   * @returns {HTMLCanvasElement}
   */
  function composite(list) {
    const c = document.createElement("canvas"); c.width = st.W; c.height = st.H;
    const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")), im = ctx.createImageData(st.W, st.H), d = im.data, n = st.W * st.H;
    new Uint32Array(d.buffer).fill(0xff000000);
    list.forEach((ch, k) => {
      if (!ch.on || k >= /** @type {NonNullable<ShellState["img"]>} */ (st.img).n) return;
      const [R, G, B] = ramp(ch), p = /** @type {NonNullable<ShellState["img"]>} */ (st.img).planes.subarray(k * n, (k + 1) * n);
      for (let i = 0, j = 0; i < n; i++, j += 4) { const v = p[i]; d[j] += R[v]; d[j + 1] += G[v]; d[j + 2] += B[v]; }
    });
    ctx.putImageData(im, 0, 0);
    return c;
  }
  /** @param {(c: ViewChannel) => boolean} on */
  const atFirst = (on) => chans.map((c) => ({ ...c, ...c.base, on: on(c) }));
  function draw() {
    const c = /** @type {HTMLCanvasElement} */ ($("#base")); c.width = st.W; c.height = st.H;
    /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")).drawImage(composite(chans), 0, 0);
    // the channels the study shows at first, at their first points, whatever the rows say: an unmodified copy
    // for its own crops
    if (!st.plain) st.plain = composite(atFirst((ch) => ch.shown));
    minimap.draw(c);
    shrinkLater(); showView();
    for (const fn of drawnHeard) fn();
  }
  // Below 100% the screen shows the image averaged down to the pixels it has there, over the base: the browser's own
  // scaling of a canvas picks a few of the pixels under each screen pixel rather than averaging them all
  let shrinking = 0;
  function shrink() {
    shrinking = 0;
    const s = /** @type {HTMLCanvasElement} */ ($("#shrunk")), base = /** @type {HTMLCanvasElement} */ ($("#base"));
    s.hidden = !st.img || st.zoom >= 1;
    if (s.hidden) { s.width = s.height = 0; return; }
    const k = Math.min(1, st.zoom * devicePixelRatio);
    s.width = Math.max(1, Math.round(st.W * k)); s.height = Math.max(1, Math.round(st.H * k));
    // halved step by step until within twice the size wanted: a halving averages the four pixels under each one in
    // every browser, where one that scales in a single step whatever quality is asked reads only the nearest few
    let /** @type {HTMLCanvasElement | OffscreenCanvas} */ from = base, w = st.W, h = st.H;
    while (w >= 2 * s.width && h >= 2 * s.height) {
      w = Math.ceil(w / 2); h = Math.ceil(h / 2);
      const half = new OffscreenCanvas(w, h);
      /** @type {OffscreenCanvasRenderingContext2D} */ (half.getContext("2d")).drawImage(from, 0, 0, w, h);
      from = half;
    }
    const g = /** @type {CanvasRenderingContext2D} */ (s.getContext("2d")); g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, s.width, s.height);
    Object.assign(s.style, { width: base.style.width, height: base.style.height });
  }
  const shrinkLater = () => { shrinking ||= requestAnimationFrame(shrink); };
  // every channel at its first points, for a picture of the image
  const picture = () => composite(atFirst(() => true));

  // the toolbar's tools wait for an image
  // and the ones the study names in its view.hide are not shown
  function tools() {
    for (const id of ["#ruler-btn", "#zoom-in", "#zoom-out"]) /** @type {HTMLButtonElement} */ ($(id)).disabled = !st.img;
    const hide = shell.study?.view?.hide || [];
    for (const [name, id] of Object.entries(HIDEABLE)) $(id).hidden = hide.includes(/** @type {"ruler"} */ (name));
    minimap.place();
  }

  // ---------- the minimap ----------
  // In the Analysis Tasks, under their strip's head: the whole image, the part in view outlined, and the walk's areas over
  // it, each a button (req/shell/image/minimap). It shows only while the walk's areas are on it, and has no control of its own.
  // whether the user tags now: the minimap shows the walk's areas only then
  let tagging = false;
  const minimap = (() => {
    const box = $("#minimap"), cv = /** @type {HTMLCanvasElement} */ ($("#minimap-canvas"));
    // the areas of the walk over the picture while the user tags (req/shell/ground-truth/area-map), null for none
    let /** @type {AreaMap | null} */ walked = null;
    const grid = $("#minimap-areas");
    /** @param {AreaMap | null} [map] */
    function areas(map) {
      if (map !== undefined) walked = map;
      const on = !!walked && tagging;
      put(grid, { hidden: !on });
      if (on) areaMap(grid, /** @type {AreaMap} */ (walked)); else grid.replaceChildren();
      place();
    }
    function place() {
      put(box, { hidden: !st.img || grid.hidden });
      // its height known before its picture is drawn, so nothing under it in the tasks moves when the picture comes
      if (st.W && st.H) cv.style.aspectRatio = `${st.W} / ${st.H}`;
      view();
    }
    // the part of the image in view, outlined
    function view() {
      put($("#minimap-view"), { hidden: !!own });
      if (!st.W || box.hidden || own) return;
      const sc = $("#scroller"), k = cv.clientWidth / (st.W * st.zoom), v = $("#minimap-view");
      const w = Math.min(cv.clientWidth, sc.clientWidth * k), h = Math.min(cv.clientHeight, sc.clientHeight * k);
      Object.assign(v.style, { left: sc.scrollLeft * k + "px", top: sc.scrollTop * k + "px", width: w + "px", height: h + "px" });
    }
    // the picture under the areas: the image, or one the viewer on show makes of its own (the 3D view's stack from above)
    let /** @type {HTMLCanvasElement | null} */ base = null, /** @type {HTMLCanvasElement | null} */ own = null;
    /** @param {HTMLCanvasElement} [b] */
    function draw(b) {
      if (b) base = b;
      const pic = own || base;
      if (!pic?.width || !pic.height) return;
      const w = own ? own.width : 400; cv.width = w; cv.height = own ? own.height : Math.max(1, Math.round((w * pic.height) / pic.width));
      const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")); c.imageSmoothingQuality = "high"; c.drawImage(pic, 0, 0, cv.width, cv.height);
      view();
    }
    /** @param {HTMLCanvasElement | null} c */
    function picture(c) { if (c === own) return; own = c; draw(); }
    $("#scroller").addEventListener("scroll", view);
    addEventListener("resize", place);
    return { draw, view, place, areas, picture };
  })();

  // zoom keeps the image point under `at` (a pointer event) where it is; without one, the middle of the view
  /**
   * @param {number} z
   * @param {{ clientX: number, clientY: number }} [at]
   */
  function setZoom(z, at) {
    const sc = $("#scroller"), old = st.zoom, r = sc.getBoundingClientRect();
    st.zoom = Math.max(0.1, Math.min(16, z));
    zoomed(st.zoom);
    const ax = at ? at.clientX - r.left : sc.clientWidth / 2, ay = at ? at.clientY - r.top : sc.clientHeight / 2;
    const b = $("#base").getBoundingClientRect(), ix = (ax - b.left + r.left) / old, iy = (ay - b.top + r.top) / old;
    const w = st.W * st.zoom, h = st.H * st.zoom;
    Object.assign($("#base").style, { width: w + "px", height: h + "px" });
    const svg = $("#overlay"); svg.setAttribute("width", String(w)); svg.setAttribute("height", String(h));
    svg.style.fontSize = 12 / st.zoom + "px";
    sc.scrollLeft = ix * st.zoom - ax; sc.scrollTop = iy * st.zoom - ay;
    $("#zoom-label").textContent = Math.round(st.zoom * 100) + "%";
    ruler.draw(); ringDraw(); hooks.zoomed?.(); minimap.place(); shrinkLater(); showView();
  }
  // the whole image in view, at most at 100%; a view another one covers (the 3D view, say) has no size, and the
  // image is fitted once it has
  let /** @type {ResizeObserver | null} */ sized = null;
  function fit() {
    const sc = $("#scroller");
    sized?.disconnect(); sized = null;
    if (!sc.clientWidth || !sc.clientHeight) {
      setZoom(1);
      sized = new ResizeObserver(() => { if (sc.clientWidth && sc.clientHeight && st.W) fit(); });
      return sized.observe(sc);
    }
    setZoom(Math.min(1, sc.clientWidth / st.W, sc.clientHeight / st.H));
    sc.scrollTo(0, 0);
  }
  /**
   * @param {Box} box
   * @param {number} fill
   */
  function frameBox([x0, y0, x1, y1], fill) {
    const sc = $("#scroller"), fit = Math.min(8, fill * Math.min(sc.clientWidth / (x1 - x0 || 1), sc.clientHeight / (y1 - y0 || 1)));
    if (st.zoom > fit * 1.5 || st.zoom < fit / 1.5) setZoom(fit);
    focus((x0 + x1) / 2, (y0 + y1) / 2);
  }
  // where the view looks: the image point at its middle, and its zoom; lookAt(x, y, zoom) puts it there (req/shell/image/views-2d)
  function middle() {
    const sc = $("#scroller");
    return [sc.clientWidth / 2, sc.clientHeight / 2];
  }
  /** @returns {Look | null} */
  function look() {
    if (!st.W) return null;
    const r = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect(), [ax, ay] = middle();
    return { x: (r.left + ax - b.left) / st.zoom, y: (r.top + ay - b.top) / st.zoom, zoom: st.zoom };
  }
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} zoom
   */
  function lookAt(x, y, zoom) {
    if (!st.W) return;
    sized?.disconnect(); sized = null;
    setZoom(zoom);
    const sc = $("#scroller"), r = sc.getBoundingClientRect(), b = $("#base").getBoundingClientRect(), [ax, ay] = middle();
    sc.scrollTo({ left: sc.scrollLeft + b.left - (r.left + ax - x * st.zoom), top: sc.scrollTop + b.top - (r.top + ay - y * st.zoom), behavior: "instant" });
  }
  /**
   * @param {number} x
   * @param {number} y
   */
  function focus(x, y) {
    const sc = $("#scroller");
    sc.scrollTo({ left: x * st.zoom - sc.clientWidth / 2, top: y * st.zoom - sc.clientHeight / 2, behavior: "instant" });
  }
  // the ring round a box of the image, drawn again at every zoom
  function ringDraw() {
    const svg = $("#overlay");
    if (!ringAt) { svg.querySelector('g[data-layer="ring"]')?.remove(); return; }
    const g = layer("ring", "tools"),[x0, y0, x1, y1] = ringAt, pad = 8 / st.zoom;
    g.dataset.box = ringAt.join(",");
    /** @param {Record<string, string | number>} attrs */
    const one = (attrs) => make("ellipse", { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: (x1 - x0) / 2 * 1.2 + pad, ry: (y1 - y0) / 2 * 1.2 + pad, fill: "none", "vector-effect": "non-scaling-stroke", ...attrs });
    drawAgain(g, one({ "stroke-opacity": 0.3, "stroke-width": 7 }), one({ "stroke-width": 2 }));
  }
  // whether the middle of a box of the image is in view
  /** @param {readonly number[]} box */
  function inView(box) {
    const r = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect();
    const x = b.left + ((box[0] + box[2]) / 2) * st.zoom, y = b.top + ((box[1] + box[3]) / 2) * st.zoom;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  /**
   * @param {Box | null} box
   * @param {{ pan?: boolean }} [opts]
   */
  function ring(box, { pan = false } = {}) {
    ringAt = box && st.img ? box.slice(0, 4) : null;
    ringDraw();
    if (ringAt && pan && !inView(ringAt)) focus((ringAt[0] + ringAt[2]) / 2, (ringAt[1] + ringAt[3]) / 2);
  }
  // a pointer event's place on the image, in its pixels
  /**
   * @param {{ clientX: number, clientY: number }} e
   * @returns {[x: number, y: number]}
   */
  function toImage(e) {
    const r = $("#base").getBoundingClientRect();
    return [(e.clientX - r.left) / st.zoom, (e.clientY - r.top) / st.zoom];
  }
  // each kind's group of the overlay, all three made in their order the first time any is asked for
  /** @returns {Record<LayerKind, SVGGElement>} */
  function kindGroups() {
    const svg = $("#overlay"), groups = KINDS.map((k) => /** @type {SVGGElement | null} */ (svg.querySelector(`:scope > g[data-kind="${k}"]`)));
    if (groups.some((g) => !g)) {
      KINDS.forEach((k, i) => { if (!groups[i]) { groups[i] = make("g"); groups[i].dataset.kind = k; } });
      svg.append(.../** @type {SVGGElement[]} */ (groups));
      showKinds();
    }
    return /** @type {Record<LayerKind, SVGGElement>} */ (Object.fromEntries(KINDS.map((k, i) => [k, groups[i]])));
  }
  // each kind shown or hidden, as the shell says
  function showKinds() {
    const on = kindsShown(page);
    for (const g of /** @type {NodeListOf<SVGGElement>} */ ($("#overlay").querySelectorAll(":scope > g[data-kind]"))) g.toggleAttribute("hidden", !on[/** @type {LayerKind} */ (g.dataset.kind)]);
  }
  page.watch(["modelShown", "analysis"], showKinds);
  // the shell's view over the image (req/shell/image/views-2d): the model alone hides the image under it
  function showView() {
    const v = st.img ? page.get("imageView") : null, stage = $("#stage");
    if (v) stage.dataset.view = v; else delete stage.dataset.view;
  }
  page.watch("imageView", showView);
  // a group of the overlay for the study to draw into, inside its kind's, made the first time it is asked for
  /**
   * @param {string} name
   * @param {LayerKind} kind
   * @returns {SVGGElement}
   */
  function layer(name, kind) {
    const parent = kindGroups()[kindOf(kind)], svg = $("#overlay");
    svg.setAttribute("viewBox", `0 0 ${st.W} ${st.H}`);
    let g = /** @type {SVGGElement | null} */ (svg.querySelector(`g[data-layer="${name}"]`));
    if (g && g.parentNode !== parent) throw new Error(`the layer ${name} is a ${/** @type {SVGGElement} */ (g.parentNode).dataset.kind} layer, not ${kind}`);
    if (!g) { g = make("g"); g.dataset.layer = name; parent.append(g); }
    return g;
  }

  let menuHeld = false;
  // drag to move, scroll up and down to zoom, sideways to step
  {
    // a press, until it moves far enough to be a pan or is let go as a click
    const sc = $("#scroller"); let /** @type {Press | null} */ press = null;
    // a press let go where it was, on it
    const click = (/** @type {PointerEvent} */ e, /** @type {unknown} */ it) => { if (!hooks.clicked?.(e)) hooks.pick?.(it); };
    sc.addEventListener("pointerdown", (e) => {
      menuHeld = false;
      const g = st.img && (!ruler.armed || hooks.capturesPointer?.()) ? hooks.press?.(e) : null;
      if (g) {
        const it = hooks.pickAt?.(e) ?? null;
        // the menu of a right press a gesture may be comes where it is let go, as over a stack in 3D
        menuHeld = e.button === 2; press = null;
        e.preventDefault();
        drag(sc, e, { move: g.move, cancel: g.cancel, drop: (ev) => { if (g.up(ev)) { if (e.button === 2) openMenu(ev); else click(ev, it); } } });
        return;
      }
      if (e.button !== 0 || !st.img || hooks.capturesPointer?.() || ruler.armed) return;
      press = { x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop, c: hooks.pickAt?.(e) ?? null, down: e };
    });
    // a press the study's own listener took (a glyph of its drawing grabbed) is not the view's: it neither pans nor picks
    const taken = () => { if (press?.down.defaultPrevented) press = null; return !press; };
    sc.addEventListener("pointermove", (e) => {
      if (taken() || e.pointerId !== /** @type {Press} */ (press).down.pointerId || Math.hypot(e.clientX - /** @type {Press} */ (press).x, e.clientY - /** @type {Press} */ (press).y) <= 4) return;
      const p = /** @type {Press} */ (press); press = null;
      /** @param {PointerEvent} ev */
      const to = (ev) => { sc.scrollLeft = p.l - (ev.clientX - p.x); sc.scrollTop = p.t - (ev.clientY - p.y); };
      const over = () => sc.classList.remove("dragging");
      sc.classList.add("dragging"); $("#tip").hidden = true;
      drag(sc, p.down, { move: to, drop: over, cancel: () => { over(); sc.scrollTo(p.l, p.t); }, view: true });
      to(e);
    });
    sc.addEventListener("pointerup", (e) => { if (!taken()) click(e, /** @type {Press} */ (press).c); press = null; });
    sc.addEventListener("pointercancel", () => { press = null; });
    sc.addEventListener("dblclick", (e) => {
      if (!st.img || hooks.capturesPointer?.() || hooks.follows?.() || ruler.armed) return;
      const it = hooks.pickAt?.(e);
      if (it != null) hooks.open?.(it);
    });
    let acc = 0, quietUntil = 0;
    sc.addEventListener("wheel", (e) => {
      if (!st.img) return;
      e.preventDefault();
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        // a trackpad swipe sends many small steps: one step per swipe-length, then a pause
        if (performance.now() < quietUntil) return;
        acc += e.deltaX * k;
        if (Math.abs(acc) >= 60) { hooks.step?.(Math.sign(acc)); acc = 0; quietUntil = performance.now() + 250; }
      } else setZoom(st.zoom * Math.exp(-e.deltaY * k * 0.0015), e);
    }, { passive: false });
  }

  // the study's menu at the point right-clicked (req/shell/image/menu); a move of the view of the page's own leaves it open, the user's
  // own wheel closes it
  const menu = $("#point-menu"), menuAt = popup(menu, { gap: 0 });
  // the items a study was asked for and has not answered yet: what closes a menu has them open none
  let /** @type {Promise<readonly MenuLine[]> | null} */ asked = null;
  const closeMenu = () => { asked = null; menu.hidden = true; menu.replaceChildren(); }, menuDue = () => !menu.hidden || !!asked;
  // the study's items at the event's point opened at the pointer; false where it offers none, true where they are still to come
  /** @param {MouseEvent} e */
  function openMenu(e) {
    closeMenu();
    const items = hooks.menuAt?.(e) || [];
    if (!(items instanceof Promise)) return showMenu(e, items);
    asked = items;
    items.then((list) => { if (asked === items) showMenu(e, list); });
    return true;
  }
  // the first that acts focused
  /** @param {MouseEvent} e @param {readonly MenuLine[]} items */
  function showMenu(e, items) {
    asked = null;
    if (!items.length) return false;
    menu.append(...items.map(({ label, run, why, note }) => {
      if (note != null) return el("div", { className: "note", textContent: note });
      const b = el("button", { type: "button", className: "item", textContent: label });
      b.setAttribute("role", "menuitem");
      if (run) b.onclick = () => { closeMenu(); run(); };
      else { b.disabled = true; if (why) b.dataset.help = why; }
      return b;
    }));
    menu.hidden = false;
    menuAt.at({ x: e.clientX, y: e.clientY });
    /** @type {HTMLElement | null} */ (menu.querySelector(".item:enabled"))?.focus();
    return true;
  }
  {
    const sc = $("#scroller");
    sc.addEventListener("contextmenu", (e) => {
      if (menuHeld && e.button === 2) return e.preventDefault();
      if (st.img ? openMenu(e) : (closeMenu(), false)) e.preventDefault();
    });
    document.addEventListener("pointerdown", (e) => { if (menuDue() && !menu.contains(/** @type {Node | null} */ (e.target))) closeMenu(); }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuDue()) closeMenu(); });
    sc.addEventListener("wheel", () => { if (menuDue()) closeMenu(); }, { passive: true });
  }
  // the ruler: its button arms it, a drag from a point shows the reach around it, and on release the ruler
  // stays between the two points with their distance, in µm when the file gives the pixel's width and height
  // (each axis its own), else in pixels; the button pressed again takes it away. It draws in its own layer,
  // in screen pixels, so a study redrawing its overlay keeps it. Another view may take the button over (rulerWith).
  const ruler = (() => {
    const btn = $("#ruler-btn"), svg = $("#ruler"), sc = $("#scroller");
    let armed = false, /** @type {number[] | null} */ from = null, /** @type {number[] | null} */ to = null, live = false, /** @type {(() => void) | null} */ takenBy = null;
    function length() {
      const dx = /** @type {number[]} */ (to)[0] - /** @type {number[]} */ (from)[0], dy = /** @type {number[]} */ (to)[1] - /** @type {number[]} */ (from)[1];
      return st.um && st.umY ? rulerText(Math.hypot(dx * st.um, dy * st.umY), "µm") : rulerText(Math.hypot(dx, dy), "px");
    }
    function draw() {
      if (!from) { svg.replaceChildren(); return; }
      svg.setAttribute("width", String(st.W * st.zoom)); svg.setAttribute("height", String(st.H * st.zoom));
      const a = from.map((v) => v * st.zoom);
      rulerMarks(svg, a, /** @type {number[]} */ (to).map((v) => v * st.zoom), length(), (mk, r) => live
        ? [mk("circle", { class: "halo reach", cx: a[0], cy: a[1], r }), mk("circle", { class: "mark reach", cx: a[0], cy: a[1], r })] : []);
    }
    /** @param {boolean} on */
    function set(on) {
      armed = on; from = to = null; live = false;
      btn.setAttribute("aria-pressed", String(on)); sc.classList.toggle("measuring", on); draw();
    }
    btn.onclick = () => (takenBy ? takenBy() : set(btn.getAttribute("aria-pressed") !== "true"));
    sc.addEventListener("pointerdown", (e) => {
      if (!armed || e.button !== 0 || !st.img || hooks.capturesPointer?.()) return;
      e.preventDefault();
      from = toImage(e); to = from; live = true; draw();
      drag(sc, e, { move: (ev) => { to = toImage(ev); draw(); }, drop, cancel: () => { if (live) { live = false; from = to = null; draw(); } } });
    });
    // a click with no drag measures nothing, and the ruler stays armed
    function drop() {
      if (!live) return;
      live = false;
      if (Math.hypot(/** @type {number[]} */ (to)[0] - /** @type {number[]} */ (from)[0], /** @type {number[]} */ (to)[1] - /** @type {number[]} */ (from)[1]) * st.zoom < 3) from = to = null;
      else { armed = false; sc.classList.remove("measuring"); }
      draw();
    }
    // the ruler as it stands, and one put back as it stood, for the same image opened again; none is null
    const held = () => (btn.getAttribute("aria-pressed") === "true" && !takenBy ? { armed, from, to } : null);
    /** @param {NonNullable<ReturnType<typeof held>>} was */
    const back = (was) => { set(true); ({ armed, from, to } = was); sc.classList.toggle("measuring", armed); draw(); };
    return { draw, held, back, reset: () => set(false), get armed() { return armed; }, take(/** @type {(() => void) | null} */ fn) { set(false); takenBy = fn; } };
  })();
  // the zoom buttons zoom this view, or the view that took them over (zoomWith)
  let /** @type {((factor: number) => void) | null} */ zoomer = null;
  $("#zoom-in").onclick = () => (zoomer ? zoomer(1.25) : setZoom(st.zoom * 1.25));
  $("#zoom-out").onclick = () => (zoomer ? zoomer(1 / 1.25) : setZoom(st.zoom / 1.25));

  function clear() { $("#overlay").replaceChildren(); ringAt = null; closeMenu(); minimap.areas(null); }


  page.watch("image", (im) => (im ? show(im) : blank()));

  return {
    /** @param {Partial<ViewerHooks> | null | undefined} h */
    use(h) { hooks = h || {}; closeMenu(); tools(); }, channels: setChannels, openMenu, closeMenu, menuOpen: () => !menu.hidden,
    // the study leaving, its image gone first: what it drew on the page goes too
    leave: blank,
    // the rows as they stand, [{on, colour, black, white}] in plane order, and a listener for every redraw of them
    levels: () => chans, onDrawn: (/** @type {() => void} */ fn) => drawnHeard.push(fn),
    // the image's flattened planes in place of those it opened with, laid out as those are: the 3D view's, from the
    // slices it shows
    /** @param {Uint8Array} planes */
    flatPlanes(planes) { if (!st.img) return; st.img.planes = planes; st.plain = null; draw(); },
    // another viewer's rows under the channels' rows, none to take them away, and the zoom buttons taken over by it
    // (fn(factor)) or given back (null)
    /** @param {Node[]} els */
    rowsAfter(els) { added = els; rows(); }, rowsWith(/** @type {RowsWith | null} */ fn) { withRow = fn; rows(); }, zoomWith(/** @type {((factor: number) => void) | null} */ fn) { zoomer = fn; if (!fn && st.img) $("#zoom-label").textContent = Math.round(st.zoom * 100) + "%"; },
    // the Ruler button taken over by another view (fn() on each press) or given back (null), this view's ruler gone
    rulerHeld: () => ruler.held(), rulerBack: (/** @type {Parameters<typeof ruler.back>[0]} */ was) => ruler.back(was),
    rulerWith: (/** @type {(() => void) | null} */ fn) => ruler.take(fn),
    // the shapes the tagger has decided, cut out of the image while they tag; and whether they tag now, from the shell
    /** @param {boolean} on */
    tagged(on) { tagging = !!on; minimap.areas(); },
    // the areas the study's ground truth is walked through, shown on the minimap while the user tags: {n, state(a), now,
    // pick(a)}, null for none
    /** @param {AreaMap | null} map */
    areaMap(map) { minimap.areas(map); },
    // the minimap's picture in place of the image, null for the image again
    /** @param {HTMLCanvasElement | null} c */
    minimapPicture(c) { minimap.picture(c); },
    draw, setZoom, fit, frame: frameBox, focus, look, lookAt, ring, inView, toImage, layer, channelList: () => chans.map(({ name, colour }) => ({ name, colour })), minimapView: () => minimap.place(), clear, shown, picture,
    get overlay() { return $("#overlay"); }, get scroller() { return $("#scroller"); },
  };
}
