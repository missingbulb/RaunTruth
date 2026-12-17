// TestStudy's marks as its page reads them: a mark by its id, the mark at a point, the task the walk has open, the mark
// selected in it, and what the tasks count.
import { final } from "./gt_actions.js";

export const byId = (model, id) => (id == null || !model ? null : model.marks.find((k) => k.id === id) ?? null);

// the nearest mark within reach of a point of the image, in its pixels
export function markAt(model, [x, y], reach) {
  let best = null, near = reach;
  for (const k of model?.marks ?? []) { const d = Math.hypot(k.x - x, k.y - y); if (d <= near) { best = k; near = d; } }
  return best;
}

// the task open: the one the tagger chose, else the first not done; none with no model
export const openTask = (model, chosen) => (!model ? null : chosen ?? (final(model) ? null : "check"));

// the mark selected, where the open task is the marks'
export const selectedMark = (model, chosen, selected) => (openTask(model, chosen) === "marks" ? byId(model, selected) : null);

// how far the tasks have got
export const progress = (model) => ({ has: !!model, done: !!model && final(model), marks: model ? model.marks.length : null });
