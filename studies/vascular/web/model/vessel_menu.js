// The right-click menu over the vessels (req/vascular/truth/menu), in one order: the options that fit what was clicked, a
// line, a point or a junction, those that do not apply now greyed, saying why; on the image in an area of the tasks, Draw a
// missed vessel there.
import * as Mo from './model.js';
import { besideJunction, ref, samples, waiting } from './drawing.js';
import { hitAt, placeOf } from './drags.js';
import { menuItems } from './menu_items.js';
import { isOpen, menuAnswers } from './walk.js';
/** @import { VascularLogic } from "../vascular_shell.js" */
/** @import { VascularAction, SegmentId } from "./gt_actions.js" */
/** @import { AtSegment, Model } from "./model.js" */
/** @import { Io, On } from "./walk.js" */
/** @import { Shown } from "./shown.js" */

// a segment split in two leaves its two new tips this far apart on the screen, so both read as ends
const SPLIT_GAP_PX = 12;
// where along segment h it is cut, its tips no further apart than it is long on the screen
/** @param {Model} m @param {AtSegment} h @param {number} um how many µm a pixel of the screen covers */
export function cutAt(m, h, um) {
  const line = samples(m, h.segment);
  const long = line.slice(1).reduce((t, p, k) => t + Math.hypot(p.x - line[k].x, p.y - line[k].y), 0) / um;
  const d = Math.min(SPLIT_GAP_PX / 2 / (long || 1), h.t / 2, (1 - h.t) / 2);
  return { ta: h.t - d, tb: h.t + d };
}
/**
 * @param {Pick<VascularLogic, 'menu' | 'stack' | 'watched' | 'status'>} shell
 * @param {{ io: Io, on(): On, shown(): Shown | null, deepest(x: number, y: number): number }} reach
 */
export function vesselMenu({ menu, stack, watched: w, status }, { io, on, shown, deepest }) {
  const act = (/** @type {VascularAction} */ a) => io.act(a);
  menu(({ id, at }) => {
    const now = shown(), s = w.get(), { tagging } = s.ui;
    if (!now || now.flat) return [];
    const { m, how } = now, { um = m.um_per_px } = how, h = hitAt(m, id, at, on().zum, um);
    if (!h) {
      if (!at || !isOpen(m, io.walk(), tagging) || s.study.drawing) return [];
      const from = { point: placeOf(m, at, at.z === undefined ? deepest(at.x, at.y) : 0, um) };
      return [{ label: 'Draw a missed vessel', run: () => w.set({ drawing: Object.freeze({ from }) }) }];
    }
    return menuItems(h, { model: m, zScale: on().zum, editing: () => tagging, waiting: (x) => waiting(m, x), act, ref: (x) => ref(m, x), beside: true,
      lookAt(node) {
        const { at: p, half, along } = besideJunction(m, node);
        stack.look(p, { half, along });
        status('Junction seen from the side. Top shows the whole stack');
      },
      splitAt: (x) => act({ type: 'cut', segment: /** @type {SegmentId} */ (ref(m, x).segment), ...cutAt(m, x, um * (how.perScreen ?? 1)) }),
      answers: (x) => menuAnswers(io, on(), x) });
  });
}
