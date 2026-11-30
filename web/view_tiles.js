// The pictures on the keys legend's tiles (req/shell/image/keys): each numbered view's tile shows the image open as that
// key would show it, redrawn a moment after the image, its markings or the view change. The viewer on show hands over
// its parts(): picture, the image as drawn now without markings; marks, what is drawn over it (the 2D overlay, an SVG, or
// a 3D study's canvas in the stack's camera); and, in 3D, other, the stack as key 5 would turn it (from above while in
// 3D, the last 3D frame while flat).
import { KINDS, kindsShown } from "./image_layers.js";
import { settle } from "./pacing.js";

const SIZE = 52;
// what of the overlay a tile copies, per element: its paint, the stroke thinned to a hairline at the tile's size
const PAINT = ["fill", "fill-opacity", "stroke", "stroke-opacity", "opacity", "display", "visibility", "stroke-dasharray"];

// the overlay's groups of the kinds asked for, as an image of w × h, every element painted as the page paints it
function rasterSvg(svg, kinds, w, h) {
  const box = svg.getAttribute("viewBox");
  if (!box) return Promise.resolve(null);
  const out = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  out.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  Object.entries({ viewBox: box, width: w, height: h, preserveAspectRatio: "xMidYMid meet" }).forEach(([k, v]) => out.setAttribute(k, v));
  const copy = (from) => {
    if (from.nodeType !== 1 || from.tagName === "text") return null;
    const cs = getComputedStyle(from);
    if (cs.display === "none") return null;
    const to = from.cloneNode(false);
    to.removeAttribute("class"); to.removeAttribute("style");
    to.setAttribute("style", PAINT.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";") + ";stroke-width:1px;vector-effect:non-scaling-stroke");
    for (const c of from.children) { const k = copy(c); if (k) to.append(k); }
    return to;
  };
  for (const k of kinds) {
    const g = svg.querySelector(`:scope > g[data-kind="${k}"]`);
    if (!g) continue;
    const c = g.cloneNode(false); c.removeAttribute("style");
    for (const ch of g.children) { const x = copy(ch); if (x) c.append(x); }
    out.append(c);
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)], { type: "image/svg+xml" }));
  const img = new Image(w, h);
  img.src = url;
  return img.decode().then(() => img, () => null).finally(() => URL.revokeObjectURL(url));
}

// the box a picture of w × h takes letterboxed in [x, y, bw, bh]
function fitIn(w, h, [x, y, bw, bh]) {
  const k = Math.min(bw / w, bh / h), dw = w * k, dh = h * k;
  return [x + (bw - dw) / 2, y + (bh - dh) / 2, dw, dh];
}
const dims = (p) => [p.naturalWidth || p.width, p.naturalHeight || p.height];

export function viewTiles({ page, viewer }) {
  // one pane: the picture, or black, and over it the markings of the kinds named, in the box [x, y, w, h] of c
  async function pane(c, parts, { picture = true, kinds = [] }, box) {
    const pic = parts.picture, [pw, ph] = pic ? dims(pic) : [0, 0];
    const at = pw && ph ? fitIn(pw, ph, box) : box;
    if (picture && pw && ph) c.drawImage(pic, ...at);
    if (!kinds.length || !parts.marks) return;
    if (parts.marks instanceof SVGSVGElement) {
      const r = c.getTransform().a, img = await rasterSvg(parts.marks, kinds, Math.round(at[2] * r), Math.round(at[3] * r));
      if (img) c.drawImage(img, ...at);
    } else if (dims(parts.marks)[0]) c.drawImage(parts.marks, ...at);
  }
  // each tile's picture, by the key it shows
  const heard = new WeakSet();
  async function draw() {
    const v = viewer();
    // the 3D view draws its frames on a canvas, which no change to the page tells of
    if (v?.three && !heard.has(v)) { heard.add(v); v.three.onDraw(later, new AbortController().signal); }
    const parts = page.get("image") && v?.parts ? v.parts() : null;
    // the model alone shows every layer the model would; the Area its view as it stands
    const shown = kindsShown(page), model = KINDS.filter((k) => k !== "edit" || page.get("analysis") === "edit");
    const now = KINDS.filter((k) => shown[k]);
    const plans = {
      "alone-key": [{ picture: false, kinds: model }],
      "markings-key": [{ kinds: ["tools"] }],
      // the image with the model, and beside it the image alone (req/shell/image/views-2d)
      "side-key": [{ kinds: model }, { kinds: [] }],
      "area-key": [{ kinds: now }],
      "swap-key": [{ other: true }],
    };
    for (const [id, panes] of Object.entries(plans)) {
      const tile = document.querySelector(`#key-${id} .key-thumb, #${id} .key-thumb`);
      if (!tile) continue;
      // a tile not shown, or with no image to picture, holds no picture, as on a fresh load
      if (!parts || tile.closest("[hidden]")) { tile.querySelector("canvas")?.remove(); continue; }
      let cv = tile.querySelector("canvas");
      if (!cv) { cv = document.createElement("canvas"); tile.append(cv); }
      const dpr = Math.max(1, Math.round(devicePixelRatio || 1));
      if (cv.width !== SIZE * dpr) { cv.width = cv.height = SIZE * dpr; }
      const c = cv.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#000"; c.fillRect(0, 0, SIZE, SIZE);
      const w = SIZE / panes.length;
      for (const [i, p] of panes.entries()) {
        if (p.other) { if (parts.other) await pane(c, { picture: parts.other }, {}, [0, 0, SIZE, SIZE]); continue; }
        await pane(c, parts, p, [i * w, 0, w, SIZE]);
      }
      if (panes.length > 1) { c.fillStyle = "#9aa0a8"; c.fillRect(SIZE / 2 - 0.5, 0, 1, SIZE); }
    }
  }
  // the tiles follow a moment after the changes stop, one drawing at a time
  let drawing = null;
  const later = settle(250, async () => {
    while (drawing) await drawing;
    drawing = draw().finally(() => { drawing = null; });
    return drawing;
  });
  for (const key of ["image", "imageView", "flat", "modelShown", "analysis"]) page.watch(key, later);
  new MutationObserver(later).observe(document.querySelector("#stage"), { subtree: true, childList: true, attributes: true });
  return { later };
}
