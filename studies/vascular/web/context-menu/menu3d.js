// The vascular study's right-click menu in its 3D view (req/vascular/truth/menu): the same options on every vessel, in
// one order; what does not apply to what was clicked stays, greyed, saying why. Items are the shell's
// (req/shell/image/menu): {label, run}, {label, why} it does not apply here, or {note}; k is what the view lends it.
import * as Mo from '../model/model.js';

export function menuItems(h, k) {
  const { model, zScale, act, ref } = k, items = [];
  const seg = h.segment != null, cand = k.isCandidate(h);
  // every vessel at the point counts, a low-confidence one too, as the edits see them
  const d = seg ? 0 : Mo.neighbours(model, h.node).length;
  const onSeg = 'Right-click the vessel’s line, between its points';
  const onPoint = k.handles() ? 'Right-click one of the vessel’s points' : 'Zoom in to pick a vessel’s points';
  // an edit is offered in edit mode alone; the look from the side in any mode
  const opt = (label, ok, why, fn, edit = true) => { if (edit && !k.editing()) return; items.push(ok ? { label, run: fn } : { label, why }); };
  opt('Approve this vessel (A)', cand, 'Only for a faded vessel still to decide', () => act({ type: 'review', segment: ref(h).segment, verdict: 'accepted' }));
  opt('Decline this vessel (D)', cand, 'Only for a faded vessel still to decide', () => act({ type: 'review', segment: ref(h).segment, verdict: 'rejected' }));
  if (cand) { const c = model.segments[h.segment].confidence; if (c != null) items.push({ note: `low confidence: ${c.toFixed(2)}` }); }
  opt('Delete this segment', seg, onSeg, () => act({ type: 'delete-segment', segments: [ref(h).segment] }));
  opt('Split this segment here', seg, onSeg, () => k.splitAt(h));
  opt('Add a curve point here', seg, onSeg, () => act({ type: 'split', segment: ref(h).segment, t: h.t }));
  const junction = seg ? onPoint : 'Only where three or more vessels meet';
  opt('Look at it from the side: crossing or split?', d >= 3, junction, () => k.lookAt(h.node), false);
  opt('Wrong junction: these vessels cross, split them', d >= 3, junction, () => act({ type: 'split-junction', node: h.node, zScale }));
  opt('Remove this point: its two lines become one', d === 2, seg ? onPoint : 'Only on a point between two lines', () => act({ type: 'remove-bend', node: h.node }));
  opt(d === 1 ? 'Delete this tip and its segment' : 'Delete this point and its segments', !seg, onPoint, () => act({ type: 'delete-node', node: h.node }));
  if (k.editing() && k.answers) items.push(...k.answers(h));
  return items;
}
