// The NoR Finder's cards (req/shell/study/parts, the ground-truth tasks): one per candidate, as a task's item and, in view mode,
// as the selected candidate's card over the image's corner, its measuring lines' ends dragged on its crop
// (req/nor/cards/adjusters), and the cards' Options menu, remembered in this browser. Each card is drawn from the shell's
// watched state; a line's drag stays on its card until it is dropped, one GT action.
import * as C from "../model/candidates.js";
import * as W from "../model/walk.js";
import { dragLines, movedLines } from "../model/lines.js";
/** @import { CardOptions, NorPartShell, NorShared, NorSnapshot, ShowSettings } from "../nor.js" */
/** @import { Cand, CandIndex } from "../model/candidates.js" */
/** @import { LineKey, Lines, Point } from "../model/gt_actions.js" */
/** @import { Frozen } from "../../../../web/study/study_contract.js" */
/** @import { Stringifying, SetsAnyAttribute } from "../dom_strings.js" */
/**
 * @typedef {{ s: number, u0: number, v0: number, uw: number, vw: number, toUV: (p: readonly number[]) => Point, toXY: (p: readonly number[]) => Point, ax: number[] }} Turned a crop's turned coordinates
 */

/** @param {NorPartShell} shell @param {Frozen<NorShared>} shared @returns {{ stepSelected: (dir: number) => void }} */
export function cards(shell, { CARDS, CARD_DEFAULTS }) {
  const { $, writeJSON } = shell, w = shell.watched, st = shell.state, el = shell.svg;
  const walked = () => { const s = w.get(); return { s, ...W.walkOf(s, shell.tasks.areas) }; };

  // ---------- cards: one per candidate, as the selection and as a task's item ----------
  // The crop, turned so the NoR lies level when "align to horizon" is on, with its outlines, bars and
  // length handles drawn over it. Cached for the run until the options or the candidate's lengths change.
  let /** @type {Map<string, { key: string, node: HTMLDivElement }>} */ crops = new Map(), /** @type {NorSnapshot["study"]["run"]} */ cropsOf = null;
  /** @param {Cand} c @param {number} size @param {NorSnapshot} s */
  function crop(c, size, s) {
    if (cropsOf !== s.study.run) { crops = new Map(); cropsOf = s.study.run; }
    const m = s.model, o = /** @type {Readonly<CardOptions>} */ (s.study.opt), show = /** @type {Readonly<ShowSettings>} */ (s.study.show), r = C.result(m, c.i);
    const key = JSON.stringify([size, o, (c.added ? c.lines : C.edits(m).get(c.i)) || null, show.passC, show.failC, r === null]);
    const hit = crops.get(c.i + "|" + size);
    if (hit && hit.key === key) return hit.node;
    const L = C.linesOf(m, c), pad = o.pad;
    let th = 0, cx = (c.bb[0] + c.bb[2]) / 2, cy = (c.bb[1] + c.bb[3]) / 2;
    if (L) {
      const [[a, b], [p, q]] = L.length; cx = (a + p) / 2; cy = (b + q) / 2;
      if (o.align) { th = Math.atan2(q - b, p - a); if (Math.cos(th) < 0) th += Math.PI; }
    }
    const ax = [Math.cos(th), Math.sin(th)], nv = [-Math.sin(th), Math.cos(th)];
    /** @type {Turned["toUV"]} */
    const toUV = ([x, y]) => [(x - cx) * ax[0] + (y - cy) * ax[1], (x - cx) * nv[0] + (y - cy) * nv[1]];
    /** @type {Turned["toXY"]} */
    const toXY = ([u, v]) => [cx + u * ax[0] + v * nv[0], cy + u * ax[1] + v * nv[1]];
    // extent: every pixel of the candidate, and its lines
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    /** @param {readonly number[]} p */
    const take = (p) => { const [u, v] = toUV(p); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); };
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.blk[y * c.w + x]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) take([c.x0 + x + dx, c.y0 + y + dy]);
    if (!c.blk.length) for (const p of [[c.bb[0], c.bb[1]], [c.bb[2], c.bb[1]], [c.bb[0], c.bb[3]], [c.bb[2], c.bb[3]]]) take(p);
    if (L) for (const k of /** @type {LineKey[]} */ (["length", "red", "width"])) L[k].forEach(take);
    u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
    const uw = u1 - u0, vw = v1 - v0, sc = Math.max(2, Math.min(size / 10, size / Math.max(uw, vw))), dpr = devicePixelRatio || 1;
    const cv = document.createElement("canvas"); cv.width = Math.round(uw * sc * dpr); cv.height = Math.round(vw * sc * dpr);
    cv.style.width = uw * sc + "px";
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0); ctx.translate(-u0, -v0);
    ctx.transform(ax[0], nv[0], ax[1], nv[1], 0, 0); ctx.translate(-cx, -cy);
    const R = Math.ceil(Math.hypot(uw, vw) / 2) + 2, sx = Math.max(0, Math.floor(cx - R)), sy = Math.max(0, Math.floor(cy - R));
    const sw = Math.min(st.W, Math.ceil(cx + R)) - sx, sh = Math.min(st.H, Math.ceil(cy + R)) - sy;
    ctx.drawImage(/** @type {HTMLCanvasElement} */ (st.plain), sx, sy, sw, sh, sx, sy, sw, sh);
    if (o.borders) {
      ctx.lineWidth = 1 / sc; ctx.strokeStyle = r === null ? show.passC : show.failC;
      for (const [val, alpha] of [[1, 0.5], [2, 0.7]]) { ctx.globalAlpha = alpha; ctx.stroke(new Path2D(C.outline(c, c.blk, val))); }
      ctx.globalAlpha = 1;
    }
    const node = document.createElement("div"); node.className = "crop"; node.append(cv);
    if (L && (o.bars || o.lenImg || o.adjust)) node.append(cropMarks(c, L, { s: sc, u0, v0, uw, vw, toUV, toXY, ax }, o, r));
    crops.set(c.i + "|" + size, { key, node }); return node;
  }

  // bars, length labels and draggable ends over a crop, in its own turned coordinates; a handle dragged moves the lines
  // on this crop alone, and its drop is the one GT action
  /** @param {Cand} c @param {Lines} L @param {Turned} g @param {Readonly<CardOptions>} o @param {string | null} r */
  function cropMarks(c, L, g, o, r) {
    const f = st.um || 1, svg = el("svg", { class: "marks", viewBox: `${g.u0} ${g.v0} ${g.uw} ${g.vw}`, width: g.uw * g.s, height: g.vw * g.s });
    const px = 1 / g.s, line = /** @param {LineKey} k @param {string} cls */ (k, cls) => { const [[a, b], [p, q]] = L[k].map(g.toUV); return el("line", { x1: a, y1: b, x2: p, y2: q, class: cls }); };
    const draw = () => {
      /** @type {Element[]} */
      const out = [];
      if (o.bars) out.push(line("length", "bar"), line("width", "bar"), line("red", "bar r"));
      if (o.lenImg) {
        for (const [k, cls, dy] of /** @type {[LineKey, string, number][]} */ ([["length", "", -5], ["red", "r", 11]])) {
          const [[a, b], [p, q]] = L[k].map(g.toUV), t = el("text", { x: (a + p) / 2, y: Math.min(b, q) + dy * px, class: cls, "font-size": 10 * px, "stroke-width": 2 * px });
          t.textContent = C.fmt(C.dist(L[k]) * f, 1); out.push(t);
        }
      }
      if (o.adjust && (shell.makesTruth || r === null)) for (const k of /** @type {LineKey[]} */ (["length", "red", "width"])) L[k].forEach((p, j) => {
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
        if (Object.keys(moved).length) shell.gt.act({ type: "set-lines", cand: c.id, lines: moved });
      };
      shell.drag(svg, e, { move, drop, cancel: () => { L = from; draw(); } });
    });
    return svg;
  }

  // settings (Lucide, ISC licence)
  const COG = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`;
  // after a verdict on a task's card, the walk's next step not done
  const moveOn = () => { const { s, w: steps, p } = walked(); w.set(W.moveOn(steps, p, s.study)); };
  // thumbing an added NoR down removes it, as its card's Remove does
  /** @param {string} id */
  const removeAdded = (id) => { if (w.get().ui.selected === id) w.set({ selected: null }); shell.gt.act({ type: "delete", cand: id }); };
  /** @param {{ cx: number, cy: number }} c */
  const focusOn = (c) => shell.viewer.focus(c.cx, c.cy);
  // a fixed part of a card, from the part's templates
  /** @param {string} name */
  const part = (name) => /** @type {HTMLElement} */ (shell.template(name).firstElementChild);
  /** @param {Cand} c @param {"task" | "selected"} where @param {NorSnapshot} s */
  function card(c, where, s) {
    const m = s.model, run = s.study.run, r = C.result(m, c.i), f = C.verdictOf(m, c), d = part("nor-card"), no = C.numOf(run, c);
    d.className = "card " + (r === null ? "pass" : "fail") + (f === "in" ? " approved" : f === "out" ? " byyou" : "") + (c.added ? " added" : "");
    /** @type {Stringifying<"i">} */ (d.dataset).i = c.i;
    const num = /** @type {HTMLElement} */ (d.querySelector(".num"));
    num.textContent = `#${no}`;
    if (c.added) { num.classList.add("added"); num.dataset.help = "Added by you"; num.setAttribute("aria-label", `Added by you, #${no}`); num.prepend(part("nor-added")); }
    /** @type {Element} */ (d.querySelector(".state")).textContent = r === null ? "Finalist" : "Rejected by you";
    const acts = /** @type {Element} */ (d.querySelector(".verdict"));
    const btn = /** @param {string} cls @param {boolean} on @param {string} title @param {"approve" | "reject" | null} d_ */ (cls, on, title, d_) => {
      const b = /** @type {HTMLElement & SetsAnyAttribute} */ (part("nor-thumb")); b.className = cls + (on ? " on" : "");
      b.dataset.help = title; b.setAttribute("aria-label", title); b.setAttribute("aria-pressed", on);
      // on a task's card, a verdict moves on to the task's next candidate
      b.onclick = (e) => {
        e.stopPropagation(); w.set({ selected: c.i });
        const run = w.get().study.run, cc = C.candOf(w.get().model, run, c.i);
        if (cc) shell.gt.act(C.verdictAction(cc, d_));
        const m = w.get().model, now = C.candOf(m, run, c.i);
        if (where === "task" && now && C.verdictOf(m, now)) moveOn();
      }; acts.append(b);
    };
    btn("up", f === "in", f === "in" ? "You said this is a NoR. Click to undo" : "A NoR: keep it, with its lengths as shown (saved as ground truth)",
      f === "in" ? null : "approve");
    btn("down", f === "out", f === "out" ? "You said this is not a NoR. Click to undo" : c.added ? "Not a NoR: remove it" : "Not a NoR: reject it (saved as ground truth)",
      f === "out" ? null : "reject");
    if (c.added) {
      acts.append(part("nor-remove"));
      /** @type {HTMLElement} */ (acts.lastChild).onclick = (e) => { e.stopPropagation(); removeAdded(c.id); };
    }
    const wrap = document.createElement("div"); wrap.className = "crop-wrap";
    // a task's crop takes the box's whole width
    wrap.append(crop(c, where === "task" ? Math.max(160, Math.round($("#gt-tasks").clientWidth || 280)) : 320, s));
    if (where !== "task") {
      wrap.append(part("nor-goto"));
      /** @type {HTMLElement} */ (wrap.querySelector(".goto")).onclick = () => { w.set({ selected: c.i }); focusOn(c); };
    }
    d.append(wrap);
    // a task's card: the crop, the thumbs under it; no number or state
    if (where === "task") {
      const row = document.createElement("div"), side = document.createElement("div");
      row.className = "task-row"; side.className = "side"; side.append(acts);
      /** @type {Element} */ (d.querySelector(".head")).remove(); row.append(wrap, side); d.prepend(row); d.classList.add("task");
    }
    if (/** @type {Readonly<CardOptions>} */ (s.study.opt).lenCard && c.m) {
      const t = document.createElement("table");
      t.innerHTML = C.measures(m, c, st.um).map(([l, v]) => `<tr><td>${l}</td><td>${C.fmt(v)}</td></tr>`).join("");
      d.append(t);
    }
    return d;
  }
  // a card's look: the candidate, the model's own of it, its number, the options and the colours
  /** @param {NorSnapshot} s @param {Cand | null} c */
  const looks = (s, c) => ({ c, mc: c && !c.added ? C.modelCand(s.model, c.i) : null, n: c ? C.numOf(s.study.run, c) : null,
    opt: s.study.opt, passC: /** @type {Readonly<ShowSettings>} */ (s.study.show).passC, failC: /** @type {Readonly<ShowSettings>} */ (s.study.show).failC });

  // ---------- selection ----------
  // the selected candidate's card over the image's corner, shown only while one is selected and the study does not make
  // ground truth, its previous and next buttons over the bottom of its crop
  w.watch("selected", (s) => {
    const { p } = W.walkOf(s, shell.tasks.areas), c = s.ui.tagging ? null : C.candOf(s.model, s.study.run, p.sel);
    return { ...looks(s, c), some: !!s.study.run?.order.length || !!s.model?.added.length };
  }, ({ c, some }, _was, s) => {
    $("#selected-box").hidden = !c;
    $("#selected-box").append($("#sel-step")); // out of the card it is in before that card goes
    $("#selected").replaceChildren(...(c ? [card(c, "selected", s)] : []));
    if (c) $("#selected .crop-wrap").append($("#sel-step"));
    /** @type {HTMLButtonElement} */ ($("#sel-prev")).disabled = /** @type {HTMLButtonElement} */ ($("#sel-next")).disabled = !some;
  }, { same: w.shallow });
  // the next candidate by number among those on show
  /** @param {number} dir */
  function stepSelected(dir) {
    const s = w.get(), m = s.model, show = /** @type {Readonly<ShowSettings>} */ (s.study.show), run = s.study.run;
    const list = [...C.addedCands(m), ...(run?.order ?? [])].filter((c) => (C.result(m, c.i) === null ? show.pass : show.fails));
    if (!list.length) return;
    const k = list.findIndex((c) => c.i === s.ui.selected);
    const c = list[k < 0 ? (dir > 0 ? 0 : list.length - 1) : (k + dir + list.length) % list.length];
    w.set({ selected: c.i }); focusOn(c);
  }

  // ---------- the task's card ----------
  // the open step's candidate on its card, sliding in over the last one's, which slides out the other way
  w.watch("card", (s) => {
    const { p } = W.walkOf(s, shell.tasks.areas), c = s.study.run && s.ui.tagging && p.sel != null ? C.candOf(s.model, s.study.run, p.sel) : null;
    return { ...looks(s, c), went: s.study.went };
  }, ({ c, went }, was, s) => {
    $("#card-menu").hidden = !c; $("#task-now").hidden = !c;
    const old = $("#task-card .card"), fresh = c ? card(c, "task", s) : null;
    $("#task-card").replaceChildren(...(fresh ? [fresh] : []));
    if (old && fresh && old.dataset.i !== fresh.dataset.i) slideIn(old, fresh, went !== was?.went ? s.study.dir : 1);
  }, { same: w.shallow });
  /** @param {HTMLElement} was @param {HTMLElement} fresh @param {number} dir */
  function slideIn(was, fresh, dir) {
    if (shell.still()) return;
    $("#task-stage").querySelectorAll(".leaving").forEach((e) => e.remove());
    const out = document.createElement("div"); out.className = "leaving"; out.setAttribute("aria-hidden", "true"); out.inert = true;
    out.append(was); $("#task-stage").append(out);
    const t = shell.timing("slide");
    out.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-dir * 60}%)`, opacity: 0 }], t).finished.then(() => out.remove(), () => out.remove());
    fresh.animate([{ transform: `translateX(${dir * 60}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], t);
  }

  // ---------- the cards' Options menu, remembered in this browser ----------
  {
    /** @type {{ [id: string]: Exclude<keyof CardOptions, "pad"> }} */
    const opts = { "opt-align": "align", "opt-borders": "borders", "opt-bars": "bars", "opt-len-img": "lenImg", "opt-len-card": "lenCard", "opt-adjust": "adjust" };
    /** @param {keyof CardOptions} k @param {number | boolean} v */
    const changed = (k, v) => {
      const o = Object.freeze({ .../** @type {Readonly<CardOptions>} */ (w.get().study.opt), [k]: v });
      writeJSON(CARDS, { pass: Object.fromEntries(/** @type {[keyof CardOptions, number | boolean][]} */ (Object.entries(o)).filter(([key, x]) => x !== CARD_DEFAULTS[key])) });
      w.set({ opt: o });
    };
    const o = /** @type {Readonly<CardOptions>} */ (w.get().study.opt);
    for (const [id, k] of Object.entries(opts)) { const inp = /** @type {HTMLInputElement} */ ($("#" + id)); inp.checked = o[k]; inp.onchange = () => changed(k, inp.checked); }
    // an empty box puts the default padding back
    const pad = /** @type {HTMLInputElement} */ ($("#opt-pad"));
    /** @type {Stringifying<"value">} */ (pad).value = o.pad; /** @type {Stringifying<"placeholder">} */ (pad).placeholder = CARD_DEFAULTS.pad;
    pad.oninput = () => { const v = parseInt(pad.value, 10); changed("pad", isFinite(v) && v >= 0 ? v : CARD_DEFAULTS.pad); };
    // the options open from a cogwheel
    const sum = $("#card-menu summary");
    sum.innerHTML = COG; sum.dataset.help = "Card options"; sum.setAttribute("aria-label", "Card options");
  }

  // for the study's page tests, which drive it from outside: a candidate's card as the page makes it
  if (window.nor) window.nor.card = /** @param {Cand} c @param {"task" | "selected"} where */ (c, where) => card(c, where, w.get());
  return { stepSelected };
}
