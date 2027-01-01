// A curated ground truth's document read as a model, once (req/shell/ground-truth/view).
import * as Mo from './model.js';
/** @import { Model, ModelFile } from "./model.js" */

/** @typedef {{ m: Model, error: null } | { m: null, error: string }} TruthRead */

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
