// The vascular study's right-click menu (req/vascular/truth/menu): the options that fit what was clicked,
// a line, a point or a junction, in one order; one that fits but does not apply now stays, greyed, saying why. Items are the shell's
// (req/shell/image/menu): {label, run}, {label, why} it does not apply here, or {note}; k is what the view lends it; beside: whether it can look from the side.
import * as Mo from './model.js';
/** @import { MenuItem } from "../../../../web/study/study_contract.js" */
/** @import { AtSegment, Model } from "./model.js" */
/** @import { VascularAction, Ref, SegmentId } from "./gt_actions.js" */
/** @import { Hit } from "./drawing.js" */

/**
 * @typedef {{ readonly model: Model, readonly zScale: number, editing(): boolean, waiting(h: Hit): boolean,
 *   act(action: VascularAction): unknown, ref(h: Hit): Ref, lookAt(id: number): void, beside?: boolean, splitAt(h: AtSegment): unknown,
 *   answers?(h: Hit): MenuItem[] }} MenuLend
 */

/**
 * @param {Hit} h
 * @param {MenuLend} k
 * @returns {MenuItem[]}
 */
export function menuItems(h, k) {
  const { model, zScale, act, ref } = k, items = /** @type {MenuItem[]} */ ([]);
  const seg = h.segment != null, open = k.waiting(h);
  // every vessel at the point counts, as the edits see them
  const d = seg ? 0 : Mo.neighbours(model, /** @type {number} */ (h.node)).length;
  // an item is listed where it fits the kind of thing clicked (a line, a point, a junction), greyed saying why where it
  // fits but does not apply now; an edit in edit mode alone, the look from the side in any mode
  const opt = (/** @type {string} */ label, /** @type {boolean} */ fits, /** @type {boolean} */ ok, /** @type {string} */ why, /** @type {() => void} */ fn, edit = true) => {
    if (!fits || (edit && !k.editing())) return;
    items.push(ok ? { label, run: fn } : { label, why });
  };
  opt('Approve this vessel (A)', seg, open, 'Decided already', () => act({ type: 'review', segment: /** @type {SegmentId} */ (ref(h).segment), verdict: 'accepted' }));
  opt('Decline this vessel (D)', seg, open, 'Decided already', () => act({ type: 'review', segment: /** @type {SegmentId} */ (ref(h).segment), verdict: 'rejected' }));
  // the probability the algorithm gave it, an editing helper beside the verdict
  if (open) { const p = model.segments[/** @type {number} */ (h.segment)].probability; if (p != null) items.push({ note: `low confidence: ${p.toFixed(2)}` }); }
  opt('Delete this segment', seg, true, '', () => act({ type: 'delete-segment', segments: [/** @type {SegmentId} */ (ref(h).segment)] }));
  opt('Split this segment here', seg, true, '', () => k.splitAt(/** @type {AtSegment} */ (h)));
  opt('Add a curve point here', seg, true, '', () => act({ type: 'split', segment: /** @type {SegmentId} */ (ref(h).segment), t: /** @type {number} */ (h.t) }));
  opt('Look at it from the side: crossing or split?', d >= 3 && k.beside !== false, true, '', () => k.lookAt(/** @type {number} */ (h.node)), false);
  opt('Wrong junction: these vessels cross, split them', d >= 3, true, '', () => act({ type: 'split-junction', node: /** @type {number} */ (h.node), zScale }));
  opt('Remove this point: its two lines become one', d === 2, true, '', () => act({ type: 'remove-bend', node: /** @type {number} */ (h.node) }));
  opt(d === 1 ? 'Delete this tip and its segment' : 'Delete this point and its segments', !seg, true, '', () => act({ type: 'delete-node', node: /** @type {number} */ (h.node) }));
  if (k.editing() && k.answers) items.push(...k.answers(h));
  return items;
}
