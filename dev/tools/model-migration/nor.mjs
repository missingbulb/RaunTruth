// The NoR Finder's files of before nor/2 as they are said now: an action names its node by number and gives its shape,
// a verdict is the shell's approve or unapprove, a checked area the shell's check for a missed NoR. The study's own
// `recorded` says each one, on the model the action was made on. No such file was in the store when this was written
// (2026-12-08): it is here for one that turns up on somebody's computer.
import { canonical } from "../../../web/shared/truth_actions.js";
import { recorded } from "../../../studies/nor/web/ground-truth-tasks/gt_actions.js";

export const upgrade = (a, model) => (model ? recorded(model, a) : a);

const shapes = (study, model) => canonical(study.document(model).nodes.map((n) => n.slice(1)).sort((a, b) => String(a).localeCompare(String(b))));
const done = (study, model) => { const w = study.work(model); return canonical({ approved: w.approved.length, checked: w.checked }); };

// A file of before named a node by a letter and a count of its own, so two models are compared by their nodes' shapes
// and by how much of the work was done, not by the numbers.
export function differs(study, ours, theirs, { work = true } = {}) {
  if (shapes(study, ours) !== shapes(study, theirs)) return "the nodes";
  return work && done(study, ours) !== done(study, theirs) ? "the work done on it" : null;
}
