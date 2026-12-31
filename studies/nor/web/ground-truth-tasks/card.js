// The card of the walk's node in the tasks' panel (req/nor/nodes/decide): its crop, turned so the NoR lies level, with its outlines,
// bars, lengths and the ends of its lines to drag (req/nor/cards/adjusters), the thumbs under it, and the options of what
// it shows, kept in this browser. A line's drag stays on the card until it is dropped, one GT action.
import * as C from "../model/nodes.js";
import { dragLines, movedLines } from "../model/lines.js";
/** @import { NorPanel, NorSnapshot } from "../nor_shell.js" */
/** @import { NodeItem, Run } from "../model/nodes.js" */
/** @import { LineKey, Lines, Point } from "../model/gt_actions.js" */
/** @import { SetsAnyAttribute, Stringifying } from "../dom_strings.js" */
/** @typedef {{ pad: number, align: boolean, borders: boolean, bars: boolean, lenImg: boolean, lenCard: boolean, adjust: boolean }} CardOptions */
/**
 * @typedef {{ s: number, u0: number, v0: number, uw: number, vw: number, turn: string, toUV: (p: readonly number[]) => Point, toXY: (p: readonly number[]) => Point }} Turned a crop's turned coordinates
 */

/** @type {Readonly<CardOptions>} */
const DEFAULTS = Object.freeze({ pad: 4, align: true, borders: true, bars: true, lenImg: true, lenCard: false, adjust: true });
/** @type {LineKey[]} */
const LINES = ["length", "red", "width"];

/** @param {NorPanel} shell @param {{ runOf(s: NorSnapshot): Run | null, decide(id: string, way: "up" | "down" | "remove"): void }} deps */
export function nodeCard(shell, { runOf, decide }) {
  const { $, svg: el } = shell;
  let opt = /** @type {Readonly<CardOptions>} */ (Object.freeze({ ...DEFAULTS, .../** @type {{ pass?: Partial<CardOptions> }} */ (shell.settings.get()).pass }));

  // ---------- what is drawn of the image round a node, asked for once ----------
  /** @type {Map<string, ImageBitmap | null>} */
  let pictures = new Map(), /** @type {NorSnapshot["page"]["image"]} */ picturesOf = null;
  /** @param {number[]} box @param {(picture: ImageBitmap) => void} paint */
  function pictured(box, paint) {
    const key = box.join(), had = pictures.get(key), of = pictures;
    if (had) return paint(had);
    shell.work.during(shell.crop(box, { w: box[2] - box[0], h: box[3] - box[1], smooth: false }).then((picture) => { of.set(key, picture); if (picture) paint(picture); }));
  }

  /** @param {NodeItem} c @param {number} size @param {NorSnapshot} s */
  function crop(c, size, s) {
    const m = s.model, r = C.result(m, c.i), im = /** @type {NonNullable<NorSnapshot["page"]["image"]>} */ (s.page.image);
    if (picturesOf !== im) { pictures = new Map(); picturesOf = im; }
    const L = C.linesOf(m, c), pad = opt.pad;
    let th = 0, cx = (c.bb[0] + c.bb[2]) / 2, cy = (c.bb[1] + c.bb[3]) / 2;
    if (L) {
      const [[a, b], [p, q]] = L.length; cx = (a + p) / 2; cy = (b + q) / 2;
      if (opt.align) { th = Math.atan2(q - b, p - a); if (Math.cos(th) < 0) th += Math.PI; }
    }
    const ax = [Math.cos(th), Math.sin(th)], nv = [-Math.sin(th), Math.cos(th)];
    /** @type {Turned["toUV"]} */
    const toUV = ([x, y]) => [(x - cx) * ax[0] + (y - cy) * ax[1], (x - cx) * nv[0] + (y - cy) * nv[1]];
    /** @type {Turned["toXY"]} */
    const toXY = ([u, v]) => [cx + u * ax[0] + v * nv[0], cy + u * ax[1] + v * nv[1]];
    // extent: every pixel of the node, and its lines
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    /** @param {readonly number[]} p */
    const take = (p) => { const [u, v] = toUV(p); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); };
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.blk[y * c.w + x]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) take([c.x0 + x + dx, c.y0 + y + dy]);
    if (!c.blk.length) for (const p of [[c.bb[0], c.bb[1]], [c.bb[2], c.bb[1]], [c.bb[0], c.bb[3]], [c.bb[2], c.bb[3]]]) take(p);
    if (L) for (const k of LINES) L[k].forEach(take);
    u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
    const uw = u1 - u0, vw = v1 - v0, sc = Math.max(2, Math.min(size / 10, size / Math.max(uw, vw))), dpr = devicePixelRatio || 1;
    const cv = document.createElement("canvas"); cv.width = Math.round(uw * sc * dpr); cv.height = Math.round(vw * sc * dpr);
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0); ctx.translate(-u0, -v0);
    ctx.transform(ax[0], nv[0], ax[1], nv[1], 0, 0); ctx.translate(-cx, -cy);
    const R = Math.ceil(Math.hypot(uw, vw) / 2) + 2, sx = Math.max(0, Math.floor(cx - R)), sy = Math.max(0, Math.floor(cy - R));
    const box = [sx, sy, Math.min(im.W, Math.ceil(cx + R)), Math.min(im.H, Math.ceil(cy + R))];
    if (box[2] > sx && box[3] > sy) pictured(box, (picture) => { ctx.drawImage(picture, sx, sy); cv.dataset.drawn = ""; });
    const node = document.createElement("div"); node.className = "crop"; node.append(cv);
    const turn = `matrix(${ax[0]} ${nv[0]} ${ax[1]} ${nv[1]} ${-(cx * ax[0] + cy * ax[1])} ${-(cx * nv[0] + cy * nv[1])})`;
    if (opt.borders || (L && (opt.bars || opt.lenImg || opt.adjust))) node.append(marks(c, L, { s: sc, u0, v0, uw, vw, turn, toUV, toXY }, r, im.um));
    return node;
  }

  // the outlines, bars, length labels and draggable ends over a crop, in its own turned coordinates; a handle dragged moves
  // the lines on this crop alone, and its drop is the one GT action
  /** @param {NodeItem} c @param {Lines | null} given @param {Turned} g @param {string | null} r @param {number | null} um */
  function marks(c, given, g, r, um) {
    const f = um || 1, svg = el("svg", { class: "marks", viewBox: `${g.u0} ${g.v0} ${g.uw} ${g.vw}` }), px = 1 / g.s;
    let L = /** @type {Lines} */ (given);
    const line = /** @param {LineKey} k @param {string} cls */ (k, cls) => { const [[a, b], [p, q]] = L[k].map(g.toUV); return el("line", { x1: a, y1: b, x2: p, y2: q, class: cls }); };
    const draw = () => {
      /** @type {Element[]} */
      const out = [];
      if (opt.borders) for (const val of [1, 2]) { const d = C.outline(c, c.blk, val); if (d) out.push(el("path", { d, transform: g.turn, class: `border ${r === null ? "pass" : "fail"} v${val}` })); }
      if (L && opt.bars) out.push(line("length", "bar"), line("width", "bar"), line("red", "bar r"));
      if (L && opt.lenImg) {
        for (const [k, cls, dy] of /** @type {[LineKey, string, number][]} */ ([["length", "", -5], ["red", "r", 11]])) {
          const [[a, b], [p, q]] = L[k].map(g.toUV), t = el("text", { x: (a + p) / 2, y: Math.min(b, q) + dy * px, class: cls, "font-size": 10 * px, "stroke-width": 2 * px });
          t.textContent = C.fmt(C.dist(L[k]) * f, 1); out.push(t);
        }
      }
      if (L && opt.adjust) for (const k of LINES) L[k].forEach((p, j) => {
        const [u, v] = g.toUV(p), h = el("circle", { cx: u, cy: v, r: 4 * px, class: "handle" + (k === "red" ? " r" : k === "width" ? " w" : ""), "stroke-width": px });
        h.dataset.k = k; /** @type {Stringifying<"j">} */ (h.dataset).j = j; out.push(h);
      });
      shell.replaceChanged(svg, ...out);
    };
    draw();
    // a handle goes wherever it is dragged; the result is kept in image coordinates
    svg.addEventListener("pointerdown", (e) => {
      const h = /** @type {SVGCircleElement | null} */ (/** @type {Element} */ (e.target).closest(".handle")); if (!h) return;
      e.preventDefault(); e.stopPropagation();
      const k = /** @type {LineKey} */ (h.dataset.k), j = +/** @type {string} */ (h.dataset.j), from = L;
      /** @param {PointerEvent} ev */
      const move = (ev) => {
        const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const q = pt.matrixTransform(/** @type {DOMMatrix} */ (svg.getScreenCTM()).inverse());
        L = dragLines(from, k, j, g.toXY([q.x, q.y])); draw();
      };
      const drop = () => {
        if (L === from) return;
        // only the lines that moved are the action's
        const moved = movedLines(from, L);
        if (Object.keys(moved).length) shell.work.during(shell.gt.act({ type: "set-lines", cand: c.id, lines: moved }));
      };
      shell.drag(svg, e, { move, drop, cancel: () => { L = from; draw(); } });
    });
    return svg;
  }

  // a fixed part of a card, from the panel's templates
  /** @param {string} name */
  const part = (name) => /** @type {HTMLElement} */ (shell.template(name).firstElementChild);
  /** @param {NodeItem} c @param {NorSnapshot} s */
  function card(c, s) {
    const m = s.model, r = C.result(m, c.i), f = C.verdictOf(m, c), d = part("nor-card"), id = /** @type {string} */ (c.id);
    d.className = "card task " + (r === null ? "pass" : "fail") + (f === "in" ? " approved" : f === "out" ? " byyou" : "") + (c.added ? " added" : "");
    d.dataset.node = id;
    const acts = /** @type {Element} */ (d.querySelector(".verdict"));
    const btn = /** @param {"up" | "down"} cls @param {boolean} on @param {string} title */ (cls, on, title) => {
      const b = /** @type {HTMLElement & SetsAnyAttribute} */ (part("nor-thumb")); b.className = cls + (on ? " on" : ""); b.dataset.log = `verdict.${cls}`;
      b.dataset.help = title; b.setAttribute("aria-label", title); b.setAttribute("aria-pressed", on);
      b.onclick = () => decide(id, cls);
      acts.append(b);
    };
    btn("up", f === "in", f === "in" ? "You said this is a NoR. Click to undo" : "A NoR: keep it, with its lengths as shown (saved as ground truth)");
    btn("down", f === "out", f === "out" ? "You said this is not a NoR. Click to undo" : c.added ? "Not a NoR: remove it" : "Not a NoR: reject it (saved as ground truth)");
    if (c.added) { const x = part("nor-remove"); x.onclick = () => decide(id, "remove"); acts.append(x); }
    // its crop takes the panel's whole width
    /** @type {Element} */ (d.querySelector(".crop-wrap")).append(crop(c, Math.max(160, document.documentElement.clientWidth || 280), s));
    if (opt.lenCard && c.m) {
      const t = document.createElement("table");
      shell.redrawHTML(t, shell.html`${C.measures(m, c, s.page.image?.um ?? null).map(([l, v]) => shell.html`<tr><td>${l}</td><td>${C.fmt(v)}</td></tr>`)}`);
      d.append(t);
    }
    return d;
  }

  /** @type {{ c: NodeItem | null, went: number }} */
  let on = { c: null, went: 0 };
  // another node's slides in over the last one's
  /** @param {NodeItem | null} c @param {NorSnapshot} s */
  function draw(c, s) {
    const was = on;
    on = { c, went: s.study.went };
    $("#card-options").hidden = $("#task-now").hidden = !c;
    if (!c) opened(false);
    const old = $("#task-card .card"), fresh = c ? card(c, s) : null;
    // redrawn whole: only when the node or its looks change, and the card leaving slides out as it was
    $("#task-card").replaceChildren(...(fresh ? [fresh] : []));
    if (old && fresh && old.dataset.node !== fresh.dataset.node) slideIn(old, fresh, on.went !== was.went ? s.study.dir : 1);
  }
  /** @param {HTMLElement} was @param {HTMLElement} fresh @param {number} dir */
  function slideIn(was, fresh, dir) {
    if (document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stage = $("#task-stage"), out = document.createElement("div");
    stage.querySelectorAll(".leaving").forEach((e) => e.remove());
    out.className = "leaving"; out.setAttribute("aria-hidden", "true"); out.inert = true;
    out.append(was); stage.append(out);
    for (const e of [out, fresh]) e.style.setProperty("--way", String(dir));
    fresh.classList.add("coming");
    out.onanimationend = out.onanimationcancel = () => out.remove(); // ends with animations off: none starts then, as above, and one turned off on the way is canceled
    fresh.onanimationend = fresh.onanimationcancel = () => fresh.classList.remove("coming"); // ends with animations off: as the one leaving does
  }
  // a card's look: the node, the model's own of it, and the options
  /** @param {NorSnapshot} s */
  const looks = (s) => {
    const c = s.ui.tagging ? C.nodeOf(s.model, runOf(s), s.ui.selected) : null;
    return { c, mc: c && !c.added ? C.modelNode(s.model, c.i) : null, image: s.page.image };
  };
  shell.watched.watch("card", looks, ({ c }, _was, s) => draw(c, s), { same: shell.watched.shallow });

  // ---------- the options, open under their cogwheel ----------
  /** @param {boolean} is */
  function opened(is) { $("#card-pop").hidden = !is; /** @type {SetsAnyAttribute} */ ($("#card-options")).setAttribute("aria-expanded", is); }
  $("#card-options").onclick = () => opened($("#card-pop").hidden);
  document.addEventListener("pointerdown", (e) => { if (!/** @type {Element} */ (e.target).closest("#card-pop, #card-options")) opened(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") opened(false); });
  /** @param {Partial<CardOptions>} o */
  const changed = (o) => {
    opt = Object.freeze({ ...opt, ...o });
    // only what the user changed is kept
    shell.settings.set({ pass: Object.fromEntries(/** @type {[keyof CardOptions, number | boolean][]} */ (Object.entries(opt)).filter(([k, v]) => v !== DEFAULTS[k])) });
    const s = shell.watched.get(); draw(looks(s).c, s);
  };
  /** @type {[id: string, key: Exclude<keyof CardOptions, "pad">][]} */
  const boxes = [["opt-align", "align"], ["opt-borders", "borders"], ["opt-bars", "bars"], ["opt-len-img", "lenImg"], ["opt-len-card", "lenCard"], ["opt-adjust", "adjust"]];
  for (const [id, k] of boxes) { const inp = /** @type {HTMLInputElement} */ ($("#" + id)); inp.checked = opt[k]; inp.onchange = () => changed({ [k]: inp.checked }); }
  // an empty box puts the default padding back
  const pad = /** @type {HTMLInputElement} */ ($("#opt-pad"));
  /** @type {Stringifying<"value">} */ (pad).value = opt.pad; /** @type {Stringifying<"placeholder">} */ (pad).placeholder = DEFAULTS.pad;
  pad.oninput = () => { const v = parseInt(pad.value, 10); changed({ pad: isFinite(v) && v >= 0 ? v : DEFAULTS.pad }); };
}
