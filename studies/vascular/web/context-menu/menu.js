// The vascular study's right-click menu in its 3D view (req/vascular/truth/menu), the shell's menu (req/shell/image/menu):
// on a vessel or a point, the same options in one order (menu_items.js), the vessel lit while the menu is open; on the image
// in an area of the tasks, Draw a missed vessel there.
import { FLAT, HANDLES_ZOOM, cameraOf, fromWorld, pick, projection, ref, sideView, waiting, viewMode } from "../model/drawing.js";
import { modelOf, shownOf } from "../model/seen.js";
import { focusOf, ioOf, menuAnswers, onOf } from "../model/walk.js";
import { menuItems } from "../model/menu_items.js";
/** @import { MenuItem, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { AtSegment, ModelFile } from "../model/model.js" */
/** @import { SegmentId, VascularAction } from "../model/gt_actions.js" */
/** @import { Thing, VascularPart, VascularSnapshot } from "../vascular.js" */

// a segment split in two leaves its two new tips this far apart on screen, so both read as ends
const SPLIT_GAP_PX = 12;
// a junction looked at from the side opens in 3D
const BASE3D = { content: null, flat: false };

/**
 * @param {VascularPart} shell
 * @returns {PartHooks<Thing, ModelFile>['context-menu']}
 */
export function mount(shell) {
  const V = shell.viewer.three, w = shell.watched, viewer = shell.viewer, io = ioOf(shell);
  const canvas = /** @returns {HTMLCanvasElement | null} */ () => V.stage.querySelector("canvas#mcv");
  const modeOf = (/** @type {VascularSnapshot} */ s) => viewMode(modelOf(s), s.page, viewer.can3d);
  const focusIn = (/** @type {VascularSnapshot} */ s) => focusOf(modelOf(s), s.study.walk, s.ui.tagging, shell.area.framed, onOf(shell));
  const handlesIn = (/** @type {VascularSnapshot} */ s) => s.ui.tagging && (!!focusIn(s) || V.S.dist <= V.FIT_DIST / HANDLES_ZOOM);
  const editing = (/** @type {VascularSnapshot} */ s) => shell.makesTruth && s.ui.tagging;
  /** @param {VascularSnapshot} s */
  function seen(s) {
    const m = shownOf(s), cv = canvas();
    if (!m || !V.meta || !cv?.clientWidth) return null;
    const cam = cameraOf(V, cv.clientWidth, cv.clientHeight);
    return { m, cam, view: projection(m, cam), cv };
  }
  function closeMenu() {
    if (V.menuOpen) V.closeMenu();
    if (w.get().study.lit) w.set({ lit: null });
  }
  const act = (/** @type {VascularAction} */ a) => { closeMenu(); return shell.gt.act(a); };

  // The junction from the side, cut out of the stack: two vessels that only cross sit apart in depth. The view looks
  // across the straightest pair of branches through it, the vessel running on.
  /** @param {number} id */
  function lookAt(id) {
    const s = w.get(), at = seen(s);
    if (!at) return;
    const { at: p, across, along } = sideView(at.m, at.cam, id);
    V.focus(p, across, along);
    if (modeOf(s) !== "overlay" && !focusIn(s)) shell.views.set(BASE3D);
    shell.status("Junction seen from the side. Top shows the whole stack", false, { full: "Showing this junction from the side. Top, Tilted, Side or Front shows the whole stack again." });
  }
  // The segment under the pointer cut in two there, its two new tips set SPLIT_GAP_PX apart along it on screen, or less
  // on a segment too short on screen for that.
  /** @param {AtSegment} h */
  function splitAt(h) {
    const at = seen(w.get()), line = at?.view.curves.get(h.segment);
    if (!line) return;
    let L = 0;
    for (let k = 1; k < line.length; k++) L += Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]);
    const d = Math.min(SPLIT_GAP_PX / 2 / (L || 1), h.t / 2, (1 - h.t) / 2);
    act({ type: "cut", segment: /** @type {SegmentId} */ (ref(/** @type {NonNullable<typeof at>} */ (at).m, h).segment), ta: h.t - d, tb: h.t + d });
  }
  // A right-click on the image in an area seen from straight above offers to draw a missed vessel, its first point there:
  // the menu's item, none where the pointer meets no signal.
  /**
   * @param {MouseEvent} e
   * @param {VascularSnapshot} s
   * @param {NonNullable<ReturnType<typeof seen>>} at
   * @returns {MenuItem[]}
   */
  function offerDrawing(e, s, at) {
    if (!shell.makesTruth || !focusIn(s) || s.study.drawing) return [];
    const r = at.cv.getBoundingClientRect();
    const p = V.brightestOnRay((e.clientX - r.left) / at.view.W * 2 - 1, 1 - (e.clientY - r.top) / at.view.H * 2, at.view.W / at.view.H);
    if (!p) return [];
    const from = { point: fromWorld(at.m, at.cam, p) };
    return [{ label: "Draw a missed vessel", run: () => w.set({ drawing: Object.freeze({ from, to: null }) }) }];
  }

  // an item chosen: the menu's vessel no longer lit, then what it does
  const acting = (/** @type {MenuItem} */ it) => (/** @type {Partial<{ run(): void }>} */ (it).run ? { ...it, run: () => { closeMenu(); /** @type {{ run(): void }} */ (it).run(); } } : it);
  return {
    menuAt(e) {
      const s = w.get(), mode = modeOf(s), at = seen(s);
      if (e.target !== canvas() || !at || FLAT.has(mode) || (mode === "image" && !focusIn(s))) return [];
      let h = s.study.menuFor;
      if (!h) {
        const r = at.cv.getBoundingClientRect();
        h = pick(at.m, at.view, at.cam, e.clientX - r.left, e.clientY - r.top, { handles: handlesIn(s) });
      }
      if (!h) return offerDrawing(e, s, at);
      const items = menuItems(h, { model: at.m, zScale: V.S.zs, editing: () => editing(s),
        waiting: (x) => waiting(at.m, x), act, ref: (x) => ref(at.m, x), lookAt, splitAt,
        answers: (x) => menuAnswers(io, onOf(shell), x) }).map(acting);
      if (items.length) w.set({ lit: Object.freeze(h) });
      return items;
    },
  };
}
