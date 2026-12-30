// The shell's side of the thin path (thin_path_driver.mjs), in the page: the sandboxed frame made and its study's
// modules handed over, its drawings checked and put on the image, a drag both ways, and the times each took.
import { SANDBOX, bootDocument } from "/web/sandbox/boot_document.js";

// ---------- the frame ----------
// modules: {boot, link, files, entry}, the texts. Returns ask(type, payload, transfer), answered by the study.
export async function frame({ boot, link, files, entry }) {
  const f = document.createElement("iframe"), { port1: port, port2 } = new MessageChannel(), waiting = new Map();
  f.setAttribute("sandbox", SANDBOX); f.srcdoc = await bootDocument(boot);
  f.style.cssText = "position: fixed; width: 1px; height: 1px; border: 0; left: 0; bottom: 0";
  await new Promise((ok) => { f.onload = ok; document.body.append(f); });
  let n = 0;
  await new Promise((ok, no) => {
    port.onmessage = ({ data: { t, re, ok: well, p } }) => {
      if (t === "hello") return ok();
      if (t === "fault") return no(new Error(p.stack || p.message));
      const { done, failed } = waiting.get(re);
      waiting.delete(re);
      well ? done(p) : failed(new Error(p.message));
    };
    f.contentWindow[0].postMessage({ link, files, entry, start: null }, "*", [port2]);
  });
  return { element: f, ask: (t, p, transfer = []) => new Promise((done, failed) => { waiting.set(++n, { done, failed }); port.postMessage({ v: 1, id: n, t, p }, transfer); }) };
}

// ---------- a drawing, checked and drawn ----------
const SVG = "http://www.w3.org/2000/svg";
const ELEMENTS = new Set(["g", "path", "circle", "ellipse", "line", "polyline", "polygon", "rect", "text", "tspan", "title"]);
const ATTRIBUTES = new Set(["d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "points", "transform", "fill", "stroke", "stroke-width", "stroke-dasharray",
  "stroke-linecap", "stroke-linejoin", "opacity", "fill-opacity", "stroke-opacity", "font-size", "text-anchor", "dominant-baseline", "pointer-events", "vector-effect", "data-id"]);
// a study's SVG read inert and built anew from what is allowed: nothing it parsed to is put in the page
export function svgBuilt(text) {
  const read = new DOMParser().parseFromString(`<svg xmlns="${SVG}">${text}</svg>`, "image/svg+xml").documentElement, out = document.createDocumentFragment();
  const build = (from, into) => {
    for (const n of from.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) { into.append(n.data); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE || n.namespaceURI !== SVG || !ELEMENTS.has(n.localName)) continue;
      const made = document.createElementNS(SVG, n.localName);
      for (const a of n.attributes) if (ATTRIBUTES.has(a.name) && !/url\s*\(/i.test(a.value)) made.setAttribute(a.name, a.value);
      build(n, made); into.append(made);
    }
  };
  build(read, out);
  return out;
}
const PALETTE = [[0, 0, 0, 0], [255, 0, 220, 31], [255, 0, 220, 255]];
const maskDrawn = (g, { x, y, w, h, bytes }) => {
  const im = g.createImageData(w, h), px = new Uint32Array(im.data.buffer), looks = PALETTE.map((c) => new Uint32Array(new Uint8Array(c).buffer)[0]);
  for (let i = 0; i < bytes.length; i++) px[i] = looks[bytes[i]];
  g.putImageData(im, x, y);
};

// ---------- times ----------
const sorted = (xs) => [...xs].sort((a, b) => a - b);
export const spread = (xs) => { const s = sorted(xs); return { n: s.length, median: s[s.length >> 1], worst: s.at(-1) }; };
// once the page's next frame has been drawn: a task after its frame callbacks, which the frame's painting comes before
export const afterFrame = () => new Promise((ok) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(performance.now()); }; c.port2.postMessage(0); }));

// A drag's meter: each pointer move, and the frame that shows it or a later one, and the page's frames meanwhile.
export function meter() {
  const moves = [], frames = [];
  let on = true, first = 0;
  const tick = () => { frames.push(performance.now()); if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return {
    moved(e) { moves.push({ at: e.timeStamp, shown: null }); return moves.length - 1; },
    // the drawing now holds move k
    async applied(k) { const t = await afterFrame(); for (; first <= k; first++) moves[first].shown ??= t; },
    end() {
      on = false;
      const lag = moves.filter((m) => m.shown !== null).map((m) => m.shown - m.at), span = (moves.at(-1).at - moves[0].at) / 1000;
      const during = frames.filter((t) => t >= moves[0].at && t <= moves.at(-1).at).length, drawn = new Set(moves.map((m) => m.shown).filter((t) => t && t <= moves.at(-1).at)).size;
      return { moves: moves.length, unseen: moves.length - lag.length, seconds: span, lag: spread(lag), fps: during / span, shownPerSecond: drawn / span };
    },
  };
}

// A drag on `target` from its next press: way "glyph" moves the shell's own glyph, asking the study once as it is let go;
// "model" asks at every move, one ask at a time, the newest move going next. place(e): the point under the pointer;
// glyph(point): the shell's glyph put there; ask(point, first, points): the study's answer; show(answer): drawn. Resolves as the
// drag's last drawing shows, with the meter's reading and how long from letting go to that.
export function dragged(target, way, { place, glyph, ask, show }) {
  return new Promise((done, failed) => {
    target.addEventListener("pointerdown", (down) => {
      down.preventDefault(); down.stopPropagation(); target.setPointerCapture(down.pointerId);
      const m = meter(), path = [place(down)];
      let busy = null, sent = 0, first = true;
      const next = () => {
        if (busy || sent === path.length - 1) return;
        const upTo = path.length - 1, since = path.slice(sent, upTo + 1);
        busy = ask(path[upTo], first, since).then(async (a) => { await show(a); m.applied(upTo - 1); busy = null; sent = upTo; next(); }, failed);
        first = false;
      };
      const move = (e) => {
        const k = m.moved(e), p = place(e);
        path.push(p); glyph(p);
        if (way === "glyph") m.applied(k); else next();
      };
      target.addEventListener("pointermove", move);
      target.addEventListener("pointerup", async (up) => {
        target.removeEventListener("pointermove", move);
        try {
          if (way === "glyph") await show(await ask(path.at(-1), true, path));
          else while (busy) await busy;
          const settled = await afterFrame();
          done({ way, ...m.end(), dropToShown: settled - up.timeStamp });
        } catch (e) { failed(e); }
      }, { once: true });
    }, { once: true, capture: true });
  });
}

// ---------- the measures ----------
export async function messages(study, n) {
  const times = [];
  const began = performance.now();
  for (let i = 0; i < n; i++) { const t = performance.now(); await study.ask("ping", { i, at: [1, 2] }); times.push(performance.now() - t); }
  // the mean too: a browser's clock may be coarser than one of them
  return { ...spread(times), mean: (performance.now() - began) / n };
}
// A stack handed to the frame while the page keeps its own: whole, left to postMessage to copy; copied first and moved;
// in pieces, each copied and moved into the one the frame made for it; or in planes, each copied and moved and kept so
export const makeStack = (length) => { const s = new Uint8Array(length); for (let i = 0; i < length; i += 512) s[i] = i >> 9; s[length - 1] = 77; return s; };
export async function handStack(study, stack, way, planes = 30) {
  const t = performance.now(), part = Math.ceil(stack.length / planes);
  let got;
  if (way === "copied") got = await study.ask("stack", { bytes: stack });
  else if (way === "moved") { const own = stack.slice(); got = await study.ask("stack", { bytes: own }, [own.buffer]); }
  else for (let k = 0; k < planes; k++) {
    const own = stack.slice(k * part, (k + 1) * part), length = k ? undefined : stack.length;
    got = await study.ask("stack", way === "planes" ? { bytes: own, length, plane: k } : { bytes: own, length, at: k * part }, [own.buffer]);
  }
  const took = performance.now() - t;
  if (got.length !== stack.length || got.last !== 77) throw new Error(`the frame holds another stack: ${JSON.stringify(got)}`);
  return took;
}

// The study's marks, SVG on the shell's own image in the 2D viewer the page has open, the one to drag under the shell's
// own handle
const shell = () => window.shellForTests;
let dragId = null;
const looksAt = ([x, y], zoom) => shell().viewer.lookAt(x, y, zoom);
export async function marksShown(study, { count, size }) {
  const t = performance.now(), { svg, handle } = await study.ask("marks.make", { count, size }), answered = performance.now();
  const layer = shell().viewer.layer("thin-marks", "model"), built = svgBuilt(svg), checked = performance.now();
  layer.replaceChildren(built);
  const shown = await afterFrame(), glyph = document.createElementNS(SVG, "circle");
  shell().viewer.layer("thin-over", "model").replaceChildren(glyph);
  for (const [k, v] of Object.entries({ id: "thin-handle", cx: handle.at[0], cy: handle.at[1], r: 1.6, fill: "#ffe600", "pointer-events": "all" })) glyph.setAttribute(k, v);
  dragId = handle.id; looksAt(handle.at, 4);
  return { id: dragId, bytes: svg.length, elements: layer.querySelectorAll("*").length, marks: layer.querySelectorAll(":scope > [data-id]").length, answered: answered - t, checked: checked - answered, drawn: shown - checked };
}
export function marksDrag(study, way, whole = false) {
  const glyph = document.querySelector("#thin-handle"), layer = shell().viewer.layer("thin-marks", "model");
  let last = "";
  return dragged(glyph, way, {
    place: (e) => shell().viewer.toImage(e),
    glyph: ([x, y]) => { glyph.setAttribute("cx", x); glyph.setAttribute("cy", y); },
    ask: (to, first) => study.ask("marks.move", { id: dragId, to, first, whole }),
    show({ svg, replace }) {
      if (svg) layer.replaceChildren(svgBuilt(svg));
      else if (replace.svg !== last) layer.querySelector(`[data-id="${replace.id}"]`).replaceWith(svgBuilt(last = replace.svg));
    },
  });
}
// its outlines, a mask painted on a canvas over the image, and a brush on the one nearest the middle
export async function maskShown(study, { count, size }) {
  const { mask, handle } = await study.ask("mask.make", { count, size }), cv = document.createElement("canvas");
  cv.width = cv.height = size; cv.id = "thin-mask";
  // under the SVG over the image, not in it: WebKit draws no canvas a foreignObject holds
  cv.style.cssText = "position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; pointer-events: none";
  document.querySelector("#overlay").before(cv);
  maskDrawn(cv.getContext("2d"), mask);
  const [pad, trail, ring] = ["rect", "path", "circle"].map((k) => document.createElementNS(SVG, k));
  for (const [e, look] of [[pad, { id: "thin-brush", width: size, height: size, fill: "transparent", "pointer-events": "all" }], [trail, { fill: "none", stroke: "#ff00dc", "stroke-width": 2.5, "stroke-linecap": "round" }], [ring, { r: 1.3, fill: "none", stroke: "#fff" }]])
    for (const [k, v] of Object.entries(look)) e.setAttribute(k, v);
  shell().viewer.layer("thin-over", "model").replaceChildren(pad, trail, ring);
  dragId = handle.id; looksAt(handle.at, 4);
  await afterFrame();
  return { outlines: count, lit: litNow() };
}
export function maskDrag(study, way, whole = false) {
  const [pad, trail, ring] = shell().viewer.layer("thin-over", "model").children, g = document.querySelector("#thin-mask").getContext("2d");
  let line = "";
  return dragged(pad, way, {
    place: (e) => shell().viewer.toImage(e),
    // the brush, and while the study is not asked, the stroke so far as the shell's own line
    glyph: ([x, y]) => { ring.setAttribute("cx", x); ring.setAttribute("cy", y); if (way === "glyph") { line += `${line ? "L" : "M"}${x} ${y}`; trail.setAttribute("d", line); } },
    ask: (to, first, points) => study.ask("mask.move", { id: dragId, points, whole }),
    show: ({ mask }) => { maskDrawn(g, mask); trail.removeAttribute("d"); },
  });
}
export function litNow() {
  const cv = document.querySelector("#thin-mask"), copy = new OffscreenCanvas(cv.width, cv.height).getContext("2d", { willReadFrequently: true });
  copy.drawImage(cv, 0, 0);
  const { data } = copy.getImageData(0, 0, cv.width, cv.height);
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) n++;
  return n;
}
// its tubes as one binary glTF, and a point of them moved
export async function tubesSent(study, across) {
  const { handle, ...size } = await study.ask("tubes.make", { across }), t = performance.now(), { file, built } = await study.ask("tubes.draw"), sent = performance.now() - t, head = new DataView(file), moves = [];
  const nodes = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, head.getUint32(12, true)))).nodes.length;
  for (let k = 0; k < 40; k++) { const t = performance.now(); await study.ask("tubes.move", { id: handle.id, to: [handle.at[0] + k / 4, handle.at[1], handle.at[2]] }); moves.push(performance.now() - t); }
  return { ...size, bytes: file.byteLength, nodes, glTF: head.getUint32(0, true) === 0x46546c67 && head.getUint32(8, true) === file.byteLength, built, builtAndSent: sent, aPointMoved: spread(moves) };
}
