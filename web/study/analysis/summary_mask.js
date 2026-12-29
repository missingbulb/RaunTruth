// The summary's mask (req/shell/summary/mask): areas lassoed on the image, combined by exclusive or, that limit what the
// study's summary counts. The shell draws, keeps and shows it; the study reads its outlines and decides what lies
// inside. Only a study whose study.json says it can count inside a mask (summary.mask) is offered it. On a flat image the
// lasso is drawn on the image; on a stack shown in 3D, on the stack seen from straight above, through every slice.
// Outlines are [[x, y], ...] in the image's pixels. The study's areas of the image (req/shell/data/damaged,
// req/shell/data/area-of-interest) are drawn here too, whoever views it: its damaged areas, which no summary counts,
// and its area of interest, which the summary starts from; a mask of the viewer's own in its place is warned of.
import { svgEl } from "../../base/svg.js";
import { redraw } from "../../base/redrawn.js";
/** @import { PageImage, StudyManifest, StudyViewer } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { drag as dragFn } from "../../base/drag.js" */
/** @typedef {[x: number, y: number]} Point */
/** @typedef {StudyViewer} MaskViewer */
/** @typedef {StudyViewer["three"]} MaskThree */
/** @typedef {{pts: Point[] | null, was?: {rot: unknown, held: boolean}, done?: ((pts: Point[]) => void) | null}} Lasso */
/** @typedef {"damaged" | "interest"} AreaKind */

// whether x, y lies inside one polygon: a ray from it crosses the border an odd number of times
/**
 * @param {readonly (readonly [number, number])[]} poly
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inPolygon(poly, x, y) {
  let k = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k;
  }
  return k;
}
// whether x, y lies inside the mask, the areas combined by exclusive or; everywhere is inside no mask
/** @type {(mask: readonly (readonly (readonly [number, number])[])[], x: number, y: number) => boolean} */
export const insideMask = (mask, x, y) => !mask.length || mask.reduce((k, p) => k !== inPolygon(p, x, y), false);

// whether any two areas overlap or one holds another: only then is the inside tinted, to show the holes
/** @param {Point[][]} mask */
function complex(mask) {
  /** @type {(p: Point, q: Point, r: Point) => number} */
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  /** @type {(e: [Point, Point], f: [Point, Point]) => boolean} */
  const crosses = ([a, b], [c, d]) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
  /** @type {(p: Point[]) => [Point, Point][]} */
  const edges = (p) => p.map((q, i) => [q, p[(i + 1) % p.length]]);
  for (let i = 0; i < mask.length; i++) for (let j = i + 1; j < mask.length; j++) {
    const A = mask[i], B = mask[j];
    if (inPolygon(B, ...A[0]) || inPolygon(A, ...B[0])) return true;
    const eb = edges(B);
    if (edges(A).some((e) => eb.some((f) => crosses(e, f)))) return true;
  }
  return false;
}

// $: the page's lookup; viewer(): the viewer on show; image(): the image open ({W, H, Z}); study(): its study.json;
// shows(): whether the summary shows now; drag, readJSON and writeJSON: the shell's
/**
 * @param {object} deps
 * @param {Query} deps.$
 * @param {() => MaskViewer | null} deps.viewer
 * @param {() => PageImage | null} deps.image
 * @param {() => string} deps.fileName
 * @param {() => StudyManifest | null} deps.study
 * @param {() => boolean} deps.shows
 * @param {typeof dragFn} deps.drag
 * @param {(key: string, fallback?: unknown) => unknown} deps.readJSON
 * @param {(key: string, value: unknown) => void} deps.writeJSON
 * @param {() => void} [deps.restated]
 * @param {(text: string | null, giveUp?: (() => void) | null) => void} deps.hint
 */
export function summaryMask({ $, viewer, image, fileName, study, shows, drag, readJSON, writeJSON, restated, hint }) {
  // owned: the study's areas of the image open; mine: whether the mask is the viewer's own, kept on this device
  let mask = /** @type {Point[][]} */ ([]), key = /** @type {string | null} */ (null), lasso = /** @type {Lasso | null} */ (null), over3d = /** @type {SVGSVGElement | null} */ (null), listening = false, owned = /** @type {{damaged: Point[][], interest: Point[][]}} */ ({ damaged: [], interest: [] }), mine = false;
  // which of the study's areas are drawn (req/shell/data/annotations): hiding one draws it no more, and counts as before
  const drawn = { damaged: true, interest: true };
  /** @type {((mask: Point[][]) => void)[]} */
  const heard = [];
  const offered = () => study()?.summary?.mask === true;
  const three = () => viewer()?.three;
  const stack = () => (image()?.Z || 1) > 1 && !!three() && !/** @type {MaskThree} */ (three()).stage.hidden;
  const stage = () => (stack() ? /** @type {MaskThree} */ (three()).stage : /** @type {MaskViewer} */ (viewer()).scroller);
  /** @param {PointerEvent} e */
  const at = (e) => (stack() ? /** @type {MaskThree} */ (three()).toImage(e) : /** @type {MaskViewer} */ (viewer()).toImage(e));

  function controls() {
    const on = offered();
    $("#mask-row").hidden = !on;
    /** @type {HTMLButtonElement} */ ($("#mask-add")).disabled = !on || !image();
    $("#mask-clear").hidden = !mine || (!mask.length && !owned.interest.length);
    $("#mask-clear").textContent = owned.interest.length ? "Use the study's area" : "Clear mask";
    $("#mask-warning").hidden = !(on && mine && image() && shows());
    restated?.();
  }
  function changed() { controls(); draw(); for (const fn of heard) fn(mask); }
  /** @param {Point[][]} next */
  function set(next) { mask = next; mine = true; if (key) writeJSON(key, mask); changed(); }
  // the viewer's own mask let go: the study's area of interest again, else the whole image
  function unset() { mine = false; mask = owned.interest.map((p) => p.map((q) => [...q])); if (key) try { localStorage.removeItem(key); } catch { /* the mask stays as it is shown */ } changed(); }

  // ---------- drawing: on the flat image in its own pixels, over the 3D view following it as it turns ----------
  function draw() {
    const v = viewer(); if (!v) return;
    // each layer only while there is something to draw on it, so a page with no mask is as it was; drawn again, each
    // changes only what differs (req/shell/rendering/no-rebuild)
    const areas = drawAreas(v), live = lasso?.pts;
    const none = !image() || (!mask.length && !live) || (!shows() && !live);
    if (stack()) {
      v.overlay?.querySelector('g[data-layer="summary-mask"]')?.remove();
      if (none && !areas) { over3d?.replaceChildren(); return; }
      if (!over3d) over3d = svgEl("svg", { id: "mask-3d" });
      if (!listening) { listening = true; /** @type {MaskThree} */ (three()).onDraw(draw); }
      if (over3d.parentNode !== /** @type {MaskThree} */ (three()).stage) /** @type {MaskThree} */ (three()).stage.append(over3d);
      /** @param {Point[]} p */
      const screen = (p) => p.map((q) => /** @type {MaskThree} */ (three()).toScreen(...q));
      /** @type {(pts: Point[], closed: boolean) => string} */
      const path = (pts, closed) => { const q = screen(pts); return q.every(Boolean) ? "M" + /** @type {Point[]} */ (q).map((v) => v.join(" ")).join("L") + (closed ? "Z" : "") : ""; };
      const marks = svgEl("g", { class: "mask-marks" });
      if (!none) {
        if (mask.length && complex(mask)) marks.append(svgEl("path", { class: "fill", d: mask.map((p) => path(p, true)).join(""), "fill-rule": "evenodd" }));
        for (const p of mask) { const d = path(p, true); marks.append(svgEl("path", { class: "edge under", d }), svgEl("path", { class: "edge", d })); }
        if (live) marks.append(svgEl("path", { class: "lasso-live", d: path(live, false) }));
      }
      redraw(over3d, ...(areas ? [areas] : []), ...(none ? [] : [marks]));
      return;
    }
    over3d?.replaceChildren();
    if (none) { v.overlay?.querySelector('g[data-layer="summary-mask"]')?.remove(); return; }
    const d = /** @param {Point[]} p */ (p) => "M" + p.map((q) => q.join(" ")).join("L") + "Z";
    const marks = svgEl("g", { class: "mask-marks" });
    if (mask.length && complex(mask)) marks.append(svgEl("path", { class: "fill", d: mask.map(d).join(""), "fill-rule": "evenodd" }));
    for (const p of mask) marks.append(svgEl("path", { class: "edge under", d: d(p) }), svgEl("path", { class: "edge", d: d(p) }));
    const g = v.layer("summary-mask", "tools");
    redraw(g, marks, ...(live ? [svgEl("polyline", { class: "lasso-live", points: live.map((q) => q.join(",")).join(" ") })] : []));
    // the areas lie under the mask
    const under = v.overlay?.querySelector('g[data-layer="study-areas"]');
    if (under && g.compareDocumentPosition(under) & Node.DOCUMENT_POSITION_FOLLOWING) g.before(under);
  }

  // the study's areas, whether the summary shows or not: damaged ones darkened, the area of interest outlined. On the
  // flat image they are drawn on their own layer; on a stack, the group to put in the 3D view's overlay is returned
  /**
   * @param {MaskViewer} v
   * @returns {SVGGElement | null}
   */
  function drawAreas(v) {
    const interest = drawn.interest ? owned.interest : [], damaged = drawn.damaged ? owned.damaged : [];
    if (!image() || (!damaged.length && !interest.length)) { v.overlay?.querySelector('g[data-layer="study-areas"]')?.remove(); return null; }
    /** @param {(p: Point[]) => string} path */
    const shapes = (path) => {
      const g = svgEl("g", { class: "study-areas" });
      for (const p of interest) { const d = path(p); g.append(svgEl("path", { class: "interest under", d }), svgEl("path", { class: "interest", d })); }
      for (const p of damaged) g.append(svgEl("path", { class: "damaged", d: path(p) }));
      return g;
    };
    if (stack()) {
      v.overlay?.querySelector('g[data-layer="study-areas"]')?.remove();
      /** @param {Point[]} pts */
      const path = (pts) => { const q = pts.map((p) => /** @type {MaskThree} */ (three()).toScreen(...p)); return q.every(Boolean) ? "M" + /** @type {Point[]} */ (q).map((x) => x.join(" ")).join("L") + "Z" : ""; };
      return /** @type {SVGGElement} */ (shapes(path));
    }
    redraw(v.layer("study-areas", "tools"), shapes((p) => "M" + p.map((q) => q.join(" ")).join("L") + "Z"));
    return null;
  }

  // ---------- Add mask: the whole image in view, from straight above on a stack, then a lasso by dragging ----------
  // done(points): a lasso drawn for one of the image's areas, in place of the summary's mask
  const HINT = "Drag around the area to count";
  /**
   * @param {(pts: Point[]) => void} [done]
   * @param {string} [said]
   */
  function start(done, said) {
    if ((!done && !offered()) || !image()) return;
    if (stack()) {
      const S = /** @type {MaskThree} */ (three()).S;
      lasso = { pts: null, was: { rot: S.rot, held: S.held } };
      Object.assign(S, { rot: /** @type {MaskThree} */ (three()).facing(0, 0), held: true }); /** @type {MaskThree} */ (three()).redraw();
    } else { lasso = { pts: null }; /** @type {MaskViewer} */ (viewer()).fit(); }
    lasso.done = done || null;
    stage().classList.add("lassoing"); hint(done ? /** @type {string} */ (said) : HINT, end);
  }
  function end() {
    if (!lasso) return;
    if (lasso.was && three()) { Object.assign(/** @type {MaskThree} */ (three()).S, lasso.was); /** @type {MaskThree} */ (three()).redraw(); }
    for (const el of [three()?.stage, viewer()?.scroller]) el?.classList.remove("lassoing");
    lasso = null; hint(null); draw();
  }
  // before the viewer's own: a press while the lasso is armed draws it rather than pans or turns the view
  addEventListener("pointerdown", (e) => {
    if (!lasso || e.button !== 0 || !/** @type {Element} */ (e.target).closest("#v3-stage, #stage, #scroller")) return;
    const p = at(e); if (!p) return;
    e.preventDefault(); e.stopImmediatePropagation();
    lasso.pts = [p];
    drag(stage(), e, {
      move(ev) {
        if (!lasso) return;
        const q = at(ev), last = /** @type {Point[]} */ (lasso.pts)[/** @type {Point[]} */ (lasso.pts).length - 1];
        if (!q || Math.hypot(q[0] - last[0], q[1] - last[1]) < 0.5) return;
        /** @type {Point[]} */ (lasso.pts).push(/** @type {Point} */ (q.map((v) => Math.round(v * 10) / 10))); draw();
      },
      drop() {
        const im = /** @type {PageImage} */ (image()), pts = (lasso?.pts || []).map(/** @type {(p: Point) => Point} */ ([x, y]) => [Math.min(Math.max(x, 0), im.W), Math.min(Math.max(y, 0), im.H)]);
        const area = Math.abs(pts.reduce((a, [x, y], i) => { const [p, q] = pts[(i + 1) % pts.length]; return a + x * q - p * y; }, 0)) / 2;
        // a lasso a few pixels across, or a line, is a slip, not an area: the lasso stays armed for another try
        if (!(pts.length >= 3 && area >= 25)) { if (lasso) { lasso.pts = null; draw(); } return; }
        const done = lasso?.done;
        end();
        if (done) done(pts); else set([...mask, pts]);
      },
      cancel: end,
    });
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && lasso && !lasso.pts) end(); });
  $("#mask-add").onclick = () => start();
  $("#mask-clear").onclick = unset;

  return {
    // what the study reads: the outlines, whether a point is inside, and a listener for every change until signal ends it
    api: {
      /** @type {() => Point[][]} */
      polygons: () => mask.map((p) => p.map((q) => [...q])),
      // inside the mask and in no damaged area (req/shell/data/damaged)
      /** @type {(x: number, y: number) => boolean} */
      inside: (x, y) => insideMask(mask, x, y) && !owned.damaged.some((p) => inPolygon(p, x, y)),
      // the study's damaged areas of the image open
      /** @type {() => Point[][]} */
      damaged: () => owned.damaged.map((p) => p.map((q) => [...q])),
      /**
       * @param {(mask: Point[][]) => void} fn
       * @param {AbortSignal} [signal]
       */
      on(fn, signal) { heard.push(fn); signal?.addEventListener("abort", () => heard.splice(heard.indexOf(fn), 1)); },
    },
    // an image opened: its own mask, as this device kept it for this study
    opened() {
      end(); owned = { damaged: [], interest: [] };
      key = offered() && fileName() ? `${/** @type {StudyManifest} */ (study()).id}-mask-v1:${fileName()}` : null;
      const own = key ? readJSON(key, null) : null;
      mine = Array.isArray(own); mask = mine ? /** @type {Point[][]} */ (own) : []; changed();
    },
    // the study's areas of the image open, as its areas file gives them: the area of interest is the mask
    // while the viewer has none of their own
    /** @param {{damaged?: Point[][], interest?: Point[][]}} [areas] */
    areas({ damaged = [], interest = [] } = {}) {
      owned = { damaged, interest };
      if (!mine) mask = interest.map((p) => p.map((q) => [...q]));
      changed();
    },
    // a lasso for one of the study's areas: done(points) once it is drawn
    /** @type {(done: (pts: Point[]) => void, hint: string) => void} */
    lassoFor: (done, hint) => start(done, hint),
    // the study's damaged areas or area of interest (kind) drawn on the image or not
    /**
     * @param {AreaKind} kind
     * @param {boolean} on
     */
    show(kind, on) { drawn[kind] = !!on; draw(); },
    /** @param {AreaKind} kind */
    shown: (kind) => drawn[kind],
    // the study left, or the summary came or went
    left() { end(); key = null; mask = []; mine = false; owned = { damaged: [], interest: [] }; controls(); viewer()?.overlay?.querySelector('g[data-layer="study-areas"]')?.remove(); over3d?.remove(); over3d = null; },
    redraw: () => { controls(); draw(); },
    // a stored key that is a summary mask: the study it is kept for and the image's name, else null
    /** @param {string} k */
    keyOf(k) { const m = /^([a-z0-9-]+)-mask-v1:(.*)$/.exec(k); return m && { study: m[1], image: m[2] }; },
  };
}
