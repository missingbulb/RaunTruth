// A made-up study for the thin path (thin_path_driver.mjs), run inside the sandboxed frame: it keeps marks, outlines and
// tubes, and answers the shell with each as the sandbox's messages carry it: SVG text, a mask's bytes, binary glTF.
import { tube } from "../../web/sandbox/inside/tube.js";
import { glb } from "../../web/sandbox/inside/glb.js";

// drawn from a seed alone, so every run draws the same
const drawnFrom = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const grid = (n, size) => { const across = Math.ceil(Math.sqrt(n)), cell = size / across; return Array.from({ length: n }, (_, i) => [(i % across + 0.5) * cell, (Math.floor(i / across) + 0.5) * cell]); };
const middle = (n) => { const across = Math.ceil(Math.sqrt(n)); return Math.floor(n / across / 2) * across + Math.floor(across / 2); };

// each mark a ring, a line across it whose end is dragged, and its number
const marks = {
  make({ count, size }) { const rand = drawnFrom(1); this.all = grid(count, size).map(([x, y], i) => ({ id: String(i), x, y, to: [x + 12, y + 6 * rand()] })); },
  drawn: ({ id, x, y, to }) => `<g data-id="${id}"><circle cx="${x}" cy="${y}" r="14" fill="none" stroke="#00e5ff"/><line x1="${x}" y1="${y}" x2="${to[0]}" y2="${to[1]}" stroke="#ffffff"/><text x="${x + 15}" y="${y}" font-size="11" fill="#00e5ff">${id}</text></g>`,
  layer() { return this.all.map(this.drawn).join(""); },
};
// a mask of the whole image, 1 inside an outline and 2 at its edge; the brush adds to it
const mask = {
  make({ count, size }) { this.size = size; this.on = new Uint8Array(size * size); for (const at of grid(count, size)) this.dab(at, 9); },
  dab([cx, cy], r) { for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(this.size - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(this.size - 1, cx + r); x++) if (Math.hypot(x - cx, y - cy) <= r) this.on[y * this.size + x] = 1; },
  // the box x, y, w, h of it
  box(x, y, w, h) {
    const bytes = new Uint8Array(w * h), at = (u, v) => (u >= 0 && v >= 0 && u < this.size && v < this.size ? this.on[v * this.size + u] : 0);
    for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) if (at(u, v)) bytes[(v - y) * w + u - x] = at(u - 1, v) && at(u + 1, v) && at(u, v - 1) && at(u, v + 1) ? 1 : 2;
    return { x, y, w, h, bytes };
  },
  stroked(points, whole) {
    const [a, b] = [points[0], points.at(-1)], steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) + 1;
    for (let k = 0; k <= steps; k++) this.dab([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps], 2);
    points.forEach((p) => this.dab(p, 2));
    if (whole) return this.box(0, 0, this.size, this.size);
    const lo = (k) => Math.max(0, Math.floor(Math.min(...points.map((p) => p[k]))) - 4), hi = (k) => Math.min(this.size, Math.ceil(Math.max(...points.map((p) => p[k]))) + 5);
    return this.box(lo(0), lo(1), hi(0) - lo(0), hi(1) - lo(1));
  },
};
// tubes in rows of points, each stretch between two of them a tube of its own
const tubes = {
  make({ across }) { const rand = drawnFrom(3); this.across = across; this.rows = Array.from({ length: Math.round(across / 100) }, (_, r) => Array.from({ length: 65 }, (_, k) => [k * across / 64, r * 100 + 50 + 30 * rand(), 30 * rand()])); },
  stretch(r, k) {
    const [a, b] = [this.rows[r][k], this.rows[r][k + 1]], line = Array.from({ length: 9 }, (_, i) => a.map((v, d) => v + (b[d] - v) * i / 8));
    return { id: `${r}-${k}`, colour: "#ffffff", opacity: 0.7, ...tube(line, line.map(() => 3), { depth: 2 }) };
  },
  drawn() { return glb(this.rows.flatMap((row, r) => row.slice(1).map((_, k) => this.stretch(r, k)))); },
  moved([r, k], to) { this.rows[r][k] = to; return glb([this.stretch(r, k - 1), this.stretch(r, k)]); },
};

let stack = null, planes = [];
const answers = {
  ping: (p) => p,
  // the stack: whole; in pieces put into one made for it; or in planes, kept as they came
  stack({ bytes, length, at, plane }) {
    if (length !== undefined) { stack = plane === undefined ? new Uint8Array(length) : null; planes = []; }
    if (plane !== undefined) { planes[plane] = bytes; const all = planes.reduce((n, p) => n + p.length, 0); return { length: all, last: bytes.at(-1) }; }
    if (bytes && at === undefined) stack = bytes; else if (bytes) stack.set(bytes, at);
    return { length: stack.length, last: stack.at(-1) };
  },
  "marks.make": (p) => { marks.make(p); const m = marks.all[middle(p.count)]; return { svg: marks.layer(), handle: { id: m.id, at: m.to } }; },
  "marks.move": ({ id, to, whole }) => { const m = marks.all[+id]; m.to = to; return whole ? { svg: marks.layer() } : { replace: { id, svg: marks.drawn(m) } }; },
  "mask.make": (p) => { mask.make(p); return { mask: mask.box(0, 0, p.size, p.size), handle: { id: "0", at: grid(p.count, p.size)[middle(p.count)] } }; },
  "mask.move": ({ points, whole }) => ({ mask: mask.stroked(points, whole) }),
  "tubes.make": (p) => { tubes.make(p); return { segments: tubes.rows.length * 64, handle: { id: [2, 30], at: tubes.rows[2][30] } }; },
  "tubes.draw": () => { const t = performance.now(), file = tubes.drawn(); return { file, built: performance.now() - t }; },
  "tubes.move": ({ id, to, whole }) => { const file = tubes.moved(id, to); return { file: whole ? tubes.drawn() : file }; },
  // Python in a worker of the frame's, every file handed over as bytes
  python: ({ worker, files }) => new Promise((ok, no) => {
    const w = new Worker(URL.createObjectURL(new Blob([worker], { type: "text/javascript" })));
    w.onmessage = (e) => ok(e.data);
    w.onerror = (e) => no(new Error(`the worker failed: ${e.message}`));
    w.postMessage(files, Object.values(files).filter((f) => f instanceof ArrayBuffer));
  }),
};

export function start(port) {
  port.onmessage = async ({ data: { id, t, p } }) => {
    try { const a = await answers[t](p); port.postMessage({ v: 1, re: id, ok: true, p: a }, [a?.mask?.bytes.buffer, a?.file].filter(Boolean)); }
    catch (e) { port.postMessage({ v: 1, re: id, ok: false, p: { message: String(e.stack || e) } }); }
  };
  port.postMessage({ v: 1, t: "hello" });
}
