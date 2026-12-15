// The vascular study's right-click menu in its 3D view (req/vascular/truth/menu): the same options on every vessel, in
// one order; what does not apply to what was clicked stays, greyed, saying why. Items are the shell's
// (req/shell/image/menu): {label, run}, {label, why} it does not apply here, or {note}; k is what the view lends it.
import * as Mo from '../model/model.js';
/** @import { MenuItem } from "../../../../web/study/study_contract.js" */
/** @import { AtSegment, Model } from "../model/model.js" */
/** @import { VascularAction, Ref, SegmentId } from "../model/gt_actions.js" */
/** @import { Hit } from "../model/drawing.js" */

/**
 * @typedef {{ readonly model: Model, readonly zScale: number, editing(): boolean, handles(): boolean, waiting(h: Hit): boolean,
 *   act(action: VascularAction): Model | null, ref(h: Hit): Ref, lookAt(id: number): void, splitAt(h: AtSegment): void,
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
  const onSeg = 'Right-click the vessel’s line, between its points';
  const onPoint = k.handles() ? 'Right-click one of the vessel’s points' : 'Zoom in to pick a vessel’s points';
  // an edit is offered in edit mode alone; the look from the side in any mode
  const opt = (/** @type {string} */ label, /** @type {boolean} */ ok, /** @type {string} */ why, /** @type {() => void} */ fn, edit = true) => { if (edit && !k.editing()) return; items.push(ok ? { label, run: fn } : { label, why }); };
  opt('Approve this vessel (A)', open, 'Only for a faded vessel still to decide', () => act({ type: 'review', segment: /** @type {SegmentId} */ (ref(h).segment), verdict: 'accepted' }));
  opt('Decline this vessel (D)', open, 'Only for a faded vessel still to decide', () => act({ type: 'review', segment: /** @type {SegmentId} */ (ref(h).segment), verdict: 'rejected' }));
  // the probability the algorithm gave it, an editing helper beside the verdict
  if (open) { const p = model.segments[/** @type {number} */ (h.segment)].probability; if (p != null) items.push({ note: `low confidence: ${p.toFixed(2)}` }); }
  opt('Delete this segment', seg, onSeg, () => act({ type: 'delete-segment', segments: [/** @type {SegmentId} */ (ref(h).segment)] }));
  opt('Split this segment here', seg, onSeg, () => k.splitAt(/** @type {AtSegment} */ (h)));
  opt('Add a curve point here', seg, onSeg, () => act({ type: 'split', segment: /** @type {SegmentId} */ (ref(h).segment), t: /** @type {number} */ (h.t) }));
  const junction = seg ? onPoint : 'Only where three or more vessels meet';
  opt('Look at it from the side: crossing or split?', d >= 3, junction, () => k.lookAt(/** @type {number} */ (h.node)), false);
  opt('Wrong junction: these vessels cross, split them', d >= 3, junction, () => act({ type: 'split-junction', node: /** @type {number} */ (h.node), zScale }));
  opt('Remove this point: its two lines become one', d === 2, seg ? onPoint : 'Only on a point between two lines', () => act({ type: 'remove-bend', node: /** @type {number} */ (h.node) }));
  opt(d === 1 ? 'Delete this tip and its segment' : 'Delete this point and its segments', !seg, onPoint, () => act({ type: 'delete-node', node: /** @type {number} */ (h.node) }));
  if (k.editing() && k.answers) items.push(...k.answers(h));
  return items;
}
