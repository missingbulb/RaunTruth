// The vascular study's model view layer: the vessel model over the stack or beside it, in the shell's 3D viewer, in the
// stack's own camera (model_canvas.js), its widths as a layer of the 2D viewer (widths_look.js), what the pointer is over
// and what a click on it does, and the curated ground truth's final results drawn as a model is. Everything it draws, it
// draws from the shell's watched state (req/shell/study/watched): the model whatever the shell's log holds, a drag's
// preview over it, and the walk the ground-truth tasks keep.
//
// The review narrows the stack to what the model accounts for: Detected keeps only the signal around
// the model's vessels, to check and measure them; Missed keeps only the signal away from them, to find
// vessels the extractor did not draw, which can then be drawn in a click at a time. While the owner tags ground
// truth, the current task's item and area are marked on the view, and the area being worked is framed alone.
import * as Mo from '../model/model.js';
import { FLAT, HANDLES_ZOOM, cameraOf, doubtAt, pick, projection, ref, screenOf, taskDots, viewMode, visible, waiting } from '../model/drawing.js';
import { modelOf, shownOf, truthModel } from '../model/seen.js';
import { focusOf, taskMark } from '../model/walk.js';
import { coverage } from './coverage.js';
import { modelCanvas } from './model_canvas.js';
import { widthsLook } from './widths_look.js';
/** @import { PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { Model, ModelFile, UmBox } from "../model/model.js" */
/** @import { SegmentId } from "../model/gt_actions.js" */
/** @import { Hit } from "../model/drawing.js" */
/** @import { MarkWidth } from "../model/walk.js" */
/** @import { Thing, VascularPart, VascularSnapshot } from "../vascular.js" */

/** @typedef {'all' | 'detected' | 'missed'} Review */
/** @typedef {[m: Model, reach: number, zStep: number, review: Review, focused: boolean, tagging: boolean]} MaskKey */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = true;
// the 2D viewer's layer the widths are drawn in
const LAYER = "vessel-widths";
// a press moved further than this on the 2D viewer is its pan, no click
const DRAG_PX = 4;
// each step's view opens with none of the shell's keys on, in 3D
/** @type {{ content: 'alone' | null, flat: boolean }} */
const BASE3D = { content: null, flat: false };
// the area filling the view from straight above, the rest of the stack cut away, as the shell's view frames a box
const FILL = 1 / 1.05;
const REVIEW_HELP = {
  all: 'The whole stack.',
  detected: 'Only the signal within reach of the model’s vessels: check them and measure their widths (hover a vessel).',
  missed: 'Only the signal away from the model’s vessels: whatever bright line is left is a vessel the model does not have.',
};

/**
 * @param {VascularPart} shell
 * @returns {PartHooks<Thing, ModelFile>['model-view-layer']}
 */
export function mount(shell) {
  const viewer = shell.viewer, V = viewer.three, w = shell.watched, signal = shell.signal, $ = (/** @type {string} */ id) => document.getElementById(id);
  const on = () => ({ areas: shell.tasks.areas, zum: V.S.zs, pixels: V.pixels() });
  const cv = document.createElement('canvas'); cv.id = 'mcv';
  V.controls(cv);
  // the 2D viewer: shown for a flat image, and for a stack while the page's flat is on or where it cannot show in 3D
  const in2d = () => !!shell.page.get("flat") || !viewer.can3d;
  // the 2D image's pixels per µm of the model, whose field is the whole image, as it is the whole stack in 3D
  const pxPerUm = (/** @type {Model} */ m) => shell.state.W / (m.size_px[0] * m.um_per_px);

  // ---------- what a snapshot of the watched state shows ----------
  const modeOf = (/** @type {VascularSnapshot} */ s) => viewMode(modelOf(s), s.page, viewer.can3d);
  const focusIn = (/** @type {VascularSnapshot} */ s) => focusOf(modelOf(s), s.study.walk, s.ui.tagging, shell.area.framed, on());
  const markIn = (/** @type {VascularSnapshot} */ s) => taskMark(modelOf(s), s.study.walk, s.ui.tagging, s.study.rimDrag, on());
  // points are handles, and picked, only while the owner tags ground truth: in an area of the tasks and once zoomed in
  const handlesIn = (/** @type {VascularSnapshot} */ s) => s.ui.tagging && (!!focusIn(s) || V.S.dist <= V.FIT_DIST / HANDLES_ZOOM);
  // whether the model is edited now: in edit mode alone (req/shell/image/edits), while the owner tags
  const editing = (/** @type {VascularSnapshot} */ s) => shell.makesTruth && s.ui.tagging;
  // the view takes no click where it shows the stack alone, outside an area, or the widths in 2D
  const deaf = (/** @type {VascularSnapshot} */ s) => (modeOf(s) === 'image' && !focusIn(s)) || FLAT.has(modeOf(s));
  modelCanvas(shell, cv, (s) => ({ m: shownOf(s), mode: modeOf(s), hot: s.study.lit ?? s.ui.hover, showWidths: s.study.showWidths,
    editing: editing(s), vessel: markIn(s).item?.segments?.join() ?? null, analysis: s.page.analysis, area: markIn(s).box, focused: focusIn(s) }));

  // ---------- what is under the pointer ----------
  // the frame's camera and projection of the model shown, or null where the canvas shows none
  function seen(s = w.get()) {
    const m = shownOf(s);
    if (!m || !V.meta || !cv.clientWidth) return null;
    const cam = cameraOf(V, cv.clientWidth, cv.clientHeight);
    return { m, cam, view: projection(m, cam) };
  }
  /**
   * @param {MouseEvent} e
   * @param {{ segmentsOnly?: boolean, except?: number | null }} [options]
   */
  function pickAt(e, { segmentsOnly = false, except = null } = {}) {
    const s = w.get(), at = seen(s);
    if (!at) return null;
    const r = cv.getBoundingClientRect();
    return pick(at.m, at.view, at.cam, e.clientX - r.left, e.clientY - r.top, { segmentsOnly, except, handles: handlesIn(s) });
  }
  // the vessel or junction a click picks for the tasks while the study makes ground truth, where the view lets one be
  // picked; null elsewhere
  const taskPick = (/** @type {MouseEvent} */ e) => { const s = w.get(); return (editing(s) && shownOf(s) && !deaf(s) && pickAt(e)) || null; };
  // the menu closed, the vessel it was open on no longer lit
  let moved = false;
  function closeMenu() {
    if (V.menuOpen) V.closeMenu();
    if (w.get().study.lit) w.set({ lit: null });
  }
  // the menu let go of the vessel it was open on: nothing under the pointer until it moves, unless it was the pointer
  // moving off the closed menu that let go
  w.watch('lit', (s) => s.study.lit, (lit, was) => {
    if (!lit && was && !moved) w.set({ hover: null });
    moved = false;
  });
  // A left click on a doubt still waiting for a verdict asks for it, on the view's menu.
  /** @param {MouseEvent} e */
  function clicked(e) {
    const s = w.get();
    if (!shownOf(s) || deaf(s)) return;
    const h = pickAt(e, { segmentsOnly: true });
    if (doubtAt(/** @type {Model} */ (shownOf(s)), h) && editing(s)) { w.set({ menuFor: Object.freeze(h) }); V.menu(e); w.set({ menuFor: null }); }
  }
  cv.addEventListener('pointermove', (e) => {
    const s = w.get();
    if (!shownOf(s) || e.buttons || s.study.rubber) return;
    const h = pickAt(e, { except: s.study.drawing?.from?.node ?? null });
    cv.classList.toggle('over-point', !!h);
    if (s.study.lit && !V.menuOpen) { moved = true; w.set({ lit: null, hover: h && Object.freeze(h) }); return; }
    if (JSON.stringify(h) !== JSON.stringify(s.ui.hover) && !V.menuOpen) w.set({ hover: h && Object.freeze(h) });
  }, { signal });
  cv.addEventListener('pointerleave', () => { if (w.get().ui.hover && !V.menuOpen) w.set({ hover: null }); }, { signal });
  document.addEventListener('keydown', (e) => {
    const s = w.get(), m = shownOf(s);
    if (!m || /** @type {Element} */ (e.target).closest('input, textarea, select')) return;
    if (e.key === 'Escape') closeMenu();
    if (s.study.drawing && (e.key === 'Escape' || e.key === 'Enter')) return;
    const k0 = e.key.toLowerCase(), h = s.ui.hover;
    if (!(e.ctrlKey || e.metaKey || e.altKey) && (k0 === 'a' || k0 === 'd') && editing(s) && waiting(m, h)) {
      closeMenu(); w.set({ hover: null }); shell.gt.act({ type: 'review', segment: /** @type {SegmentId} */ (ref(m, /** @type {Hit} */ (h)).segment), verdict: k0 === 'a' ? 'accepted' : 'rejected' });
    }
  }, { signal });
  document.addEventListener('pointerdown', (e) => { if (!/** @type {Partial<Pick<Element, 'closest'>>} */ (e.target).closest?.('[role="menu"]') && e.target !== cv) closeMenu(); }, { signal });

  // ---------- the model on show ----------
  // the model the view shows: placed over the stack while there is one; a new one (a run's, one loaded, the curated
  // ground truth) says where it does not fit the stack
  /** @type {ModelFile | null} */
  let truthShown = null;
  w.watch('model', (s) => modelOf(s), (m, was, s) => {
    const fresh = !!m && (!was || s.why === 'run' || s.why === 'load' || s.study.truth !== truthShown);
    if (s.study.truth !== truthShown && s.study.truth && !m) shell.failed("Ground truth not read", truthModel(s.study.truth).error);
    truthShown = s.study.truth;
    V.place(m ? cv : null);
    if ($('vm-review')) /** @type {HTMLElement} */ ($('vm-review')).hidden = !m;
    if (!m) { focused = null; outside = { ...BASE3D }; return; }
    if (fresh && V.meta && m.slices !== V.meta.shape[0]) shell.status(`Model has ${m.slices} slices, stack has ${V.meta.shape[0]}: wrong stack?`, true, { full: `This model has ${m.slices} slices and the stack has ${V.meta.shape[0]}: they are probably not the same stack.` });
  });

  // ---------- the area alone in view ----------
  // One area of the ground-truth tasks alone in the main view, a box in µm: opening from straight above, the lines over
  // the stack with a handle on every point, turning freely. None shows the whole stack again, in the view kept for it
  // (outside). Framed anew each time the walk asks.
  let focused = /** @type {UmBox | null} */ (null), outside = { ...BASE3D };
  function frameFocus() {
    const b = /** @type {UmBox} */ (focused), k = pxPerUm(/** @type {Model} */ (modelOf(w.get())));
    V.frame([b.x0, b.y0, b.x1, b.y1], FILL);
    if (in2d()) viewer.frame([b.x0 * k, b.y0 * k, b.x1 * k, b.y1 * k], FILL);
  }
  w.watch('focus', (s) => ({ box: focusIn(s), reframe: s.study.walk.reframe }), ({ box, reframe }, was) => {
    if (!modelOf(w.get())) return;
    if (!box) {
      if (!focused) return;
      focused = null; shell.views.set(outside);
      V.fit(); if (in2d()) viewer.fit();
      return;
    }
    if (focused === box && reframe === was?.reframe) return;
    if (!focused) outside = shell.views.get();
    focused = box; shell.views.set(BASE3D);
    frameFocus();
  }, { same: w.shallow });
  V.onReset(() => { if (!focused || !modelOf(w.get())) return false; frameFocus(); return true; }, signal);

  // ---------- the widths in 2D ----------
  const look = widthsLook({ layer: (make) => (make ? viewer.layer(LAYER, "model") : viewer.overlay.querySelector(`g[data-layer="${LAYER}"]`)), el: shell.svg, replaceChanged: shell.replaceChanged,
    pxPerUm, zoom: () => shell.state.zoom || 1, toImage: (e) => viewer.toImage(e), look: (key) => shell.look(key).colour ?? '' });
  // the field the widths show in 2D: the area alone in view, else the whole stack
  /** @type {UmBox | null} */
  let field = null;
  const fieldOf = (/** @type {Model} */ m) => {
    const b = { x0: 0, y0: 0, x1: m.size_px[0] * m.um_per_px, y1: m.size_px[1] * m.um_per_px };
    if (JSON.stringify(field) !== JSON.stringify(b)) field = b;
    return field;
  };
  const flatIn = (/** @type {VascularSnapshot} */ s) => {
    const mode = modeOf(s), m = FLAT.has(mode) ? shownOf(s) : null;
    return { m, box: m ? focusIn(s) ?? fieldOf(m) : null, bare: mode === 'wbare', hover: m ? s.study.hover2d : null, zoom: m ? s.ui.zoom : 0 };
  };
  w.watch('widths', flatIn, (now) => look.draw(now), { same: w.shallow });
  // on the 2D viewer the widths hear the pointer
  const sc = viewer.scroller;
  sc.addEventListener('pointermove', (/** @type {PointerEvent} */ e) => {
    const s = w.get(), at = flatIn(s);
    if (!at.m || e.buttons) return;
    const n = look.under(at, e);
    if (n !== s.study.hover2d) w.set({ hover2d: n });
  }, { signal });
  sc.addEventListener('pointerleave', () => { if (w.get().study.hover2d != null) w.set({ hover2d: null }); }, { signal });

  // ---------- the review: detected or missed ----------
  let review = /** @type {Review} */ ('all'), reach = .5, maskKey = /** @type {{ key: MaskKey, mask: Uint8Array, side: string } | null} */ (null);
  // Detected keeps the stack inside the tubes of the model's vessels still to decide; Missed keeps it outside every
  // vessel shown; Everything keeps all of it. The mask follows the model, the vessels shown, the reach and the slice
  // spacing, recomputed a moment after the last change so a run of edits paints it once.
  const masked = (/** @type {MaskKey} */ key) => {
    const [m, reachOf, zs, which] = key, o = { zStepUm: zs, reachOfWidth: reachOf, which: visible };
    if (!V.meta) return;
    const mask = coverage(m, V.meta.shape, o), side = which === 'detected' ? 'inside' : 'outside';
    maskKey = { key, mask, side }; V.setMask(mask, side);
  };
  const soon = shell.settle(0, masked), later = shell.settle(150, masked);
  signal.addEventListener('abort', () => { soon.cancel(); later.cancel(); });
  /** @param {boolean} [now] */
  function refreshMask(now) {
    soon.cancel(); later.cancel();
    if (!V.meta) return;
    const s = w.get(), m = modelOf(s);
    if (!m || review === 'all') { maskKey = null; return V.setMask(null); }
    const key = /** @type {MaskKey} */ ([m, reach, V.S.zs, review, !!focusIn(s), s.ui.tagging]);
    if (maskKey && key.every((v, k) => v === /** @type {{ key: MaskKey }} */ (maskKey).key[k])) return V.setMask(maskKey.mask, maskKey.side);
    (now ? soon : later)(key);
  }
  w.watch('mask', (s) => ({ m: modelOf(s), focused: !!focusIn(s), tagging: s.ui.tagging }), (now, was) => {
    if (!now.m) maskKey = null;
    refreshMask(!was?.m || !now.m || now.focused !== was.focused || now.tagging !== was.tagging);
  }, { same: w.shallow });
  /** @param {Review} r */
  function setReview(r) {
    review = r;
    for (const b of /** @type {HTMLElement} */ ($('review-mode')).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === r));
    /** @type {HTMLElement} */ ($('review-mode')).dataset.help = REVIEW_HELP[r];
    /** @type {HTMLElement} */ ($('reach-row')).hidden = r === 'all';
    refreshMask(true);
  }
  /** @type {HTMLElement} */ ($('review-mode')).addEventListener('click', (e) => { const b = /** @type {Element} */ (e.target).closest('button'); if (b) setReview(/** @type {Review} */ (b.dataset.v)); }, { signal });
  const reachOut = () => { /** @type {HTMLOutputElement} */ ($('reach-o')).value = `${Math.round(reach * 100)}% of its width`; };
  /** @type {HTMLInputElement} */ ($('reach')).addEventListener('input', (e) => { reach = +/** @type {HTMLInputElement} */ (e.target).value / 100; reachOut(); refreshMask(); }, { signal });
  reachOut();
  V.onSpacing(() => refreshMask(), signal);
  /** @type {HTMLInputElement} */ ($('m-widths')).onchange = (e) => w.set({ showWidths: /** @type {HTMLInputElement} */ (e.target).checked });

  // ---------- the keys: the states the study's declared actions (study.json) wait on, told the shell as they change ----------
  w.watch('keys', (s) => ({ model: !!modelOf(s), focused: !!focusIn(s), truthTagging: editing(s), analysis: s.page.analysis }),
    ({ model, focused: f, truthTagging }) => shell.actions.report({ model, focused: f, truthTagging }), { same: w.shallow });

  // The model as it stands and where each of its points was last drawn, for scripts driving the page.
  // at: each point in µm; kinds: each point's kind of vessel (Mo.kind) and whether it is a curve point inside one vessel or an end
  // handles: the points are handles to drag now; drawing: while a missed vessel is drawn, where the line ends on screen and
  // what a click there joins it to
  const inspect = () => {
    const s = w.get(), m = shownOf(s), at = seen(s), item = markIn(s).item, drawing = s.study.drawing, hover = s.ui.hover;
    const end = at && drawing?.from && drawing.to ? (hover ? screenOf(/** @type {Model} */ (m), at.view, at.cam, hover) : drawing.to) : null;
    return { model: m && Mo.toJSON(m), points: at && Object.fromEntries(at.view.pts), edits: shell.gt.count(), widths: look.inspect(flatIn(s)), view: modeOf(s),
      rim: item?.width?.points ?? null, selected: null, handles: handlesIn(s),
      dots: at && item?.width ? taskDots(/** @type {Model} */ (m), at.view, at.cam, item).map((d) => ({ id: d.id, at: d.at, chosen: d.id === /** @type {MarkWidth} */ (item.width).chosen })) : [],
      drawing: drawing && { end, onto: hover },
      at: m && Object.fromEntries([...m.nodes].map(([id, n]) => [id, { x: n.x, y: n.y, z: n.z }])),
      kinds: m && Object.fromEntries([...m.nodes.keys()].map((id) => {
        const lines = m.segments.filter((x) => Mo.live(x) && (x.a === id || x.b === id)), st = new Set(lines.map(Mo.kind));
        return [id, `${st.size === 1 ? [...st][0] : 'mixed'}-${lines.length === 2 ? 'curve' : 'end'}`];
      })) };
  };
  window.vascular = { ...window.vascular, model: inspect };
  signal.addEventListener('abort', () => { V.place(null); look.draw({ m: null }); });

  return {
    // what a press on the view hands the shell to pick (req/shell/ground-truth/selection): while the study makes ground
    // truth, the vessel or junction under it, which the tasks take; else the press itself, for pick; nothing for a press
    // the view takes as its own click, one while a missed vessel is drawn
    pickAt: (e) => {
      if (e.target !== cv || w.get().study.drawing) return null;
      return editing(w.get()) ? taskPick(e) : e;
    },
    // a click let go where it was pressed (req/shell/study/parts)
    pick: (e) => { if (e) clicked(/** @type {MouseEvent} */ (e)); },
    // a curated ground truth's final results (req/shell/ground-truth/view): the corrected model drawn as a model is,
    // with none of the tasks' marks
    showTruth(doc) {
      w.set({ truth: doc });
      const m = truthModel(doc).m;
      return m ? `${m.segments.length} vessel segments` : "a vessel model that could not be read";
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { w.set({ truth: null }); },
  };
}
