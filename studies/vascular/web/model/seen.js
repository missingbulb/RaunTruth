// The model the page shows, from a snapshot of the shell's watched state: the curated ground truth shown read-only where
// the page module holds one (req/shell/ground-truth/view), else the log's; shown, the log's as a drag previews it.
import * as Mo from './model.js';
/** @import { Model, ModelFile } from "./model.js" */
/** @import { TruthCheck } from "../../../../web/study/study_contract.js" */

/** @typedef {{ m: Model, error: null } | { m: null, error: string }} TruthRead */
/** @typedef {{ readonly study: { readonly truth: ModelFile | null }, readonly model: Model | null, readonly shown: Model | null }} Seen */

/** @type {WeakMap<ModelFile, TruthRead>} */
const parsed = new WeakMap();
// the curated ground truth's document as a model; null where it cannot be read, its reason in error
/**
 * @param {ModelFile} doc
 * @returns {TruthRead}
 */
export function truthModel(doc) {
  if (!parsed.has(doc)) {
    try { parsed.set(doc, { m: Mo.parse(doc), error: null }); }
    catch (err) { parsed.set(doc, { m: null, error: err instanceof Mo.ModelError ? err.message : 'it is not valid JSON' }); }
  }
  return /** @type {TruthRead} */ (parsed.get(doc));
}
/**
 * @param {Pick<Seen, 'study' | 'model'>} s
 * @returns {Model | null}
 */
export const modelOf = (s) => (s.study.truth ? truthModel(s.study.truth).m : s.model);
/**
 * @param {Pick<Seen, 'study' | 'shown'>} s
 * @returns {Model | null}
 */
export const shownOf = (s) => (s.study.truth ? truthModel(s.study.truth).m : s.shown);

// The corrected model, as ground truth: its file name, how many edits it carries and what is still open in it, for the
// shell's Submit Ground Truth, which writes the file from the log.
/**
 * @param {Model | null} m
 * @param {number} edits
 * @returns {{ file: string, edits: number, stem: string, items: TruthCheck[] } | null}
 */
export function truthOf(m, edits) {
  if (!m) return null;
  const stem = String(m.source || 'vessels').replace(/\.tiff?$/i, ''), v = Mo.pieceCounts(m);
  return { file: `${stem}.vessels.corrected.json`, edits, stem,
    items: [{ level: 'warn', ok: !v.candidate, text: v.candidate ? `${v.candidate} low-confidence vessel${v.candidate === 1 ? '' : 's'} still to approve or decline` : 'Every low-confidence vessel has your verdict' }] };
}
