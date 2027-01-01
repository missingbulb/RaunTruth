// A data folder's model summary (req/shell/extractions/summary), `RaunTruth-models.json` beside its images, written only by Study Setup's
// Update previews: for each image whose model it has read, what a row shows of it without reading the model's file. An entry belongs to
// the model file whose last-saved time it holds; a model saved since has no entry that counts.
"use strict";
import { measureOf, howOf } from "./setup_results.js";
import { parseModel } from "../models/model_file.js";
import { readHistory } from "../models/truth_actions.js";
/** @import { ModelDoc } from "../models/model_file.js" */
/** @import { StudyMeasure } from "../study/study_contract.js" */
/** @import { SetupStudy } from "./setup_parts.js" */

/**
 * A model's drawing as the summary keeps it: the image's extent and the dots
 * @typedef {{ size: [number, number], dots: [number, number][] }} Drawing
 */
/**
 * An image's entry: modified the model file's last-saved time it was made from, measures the study's by key; final and progress the
 * study's own reading of the model, null where it gives none; saved_by who saved it last, as its history names them
 * @typedef {{ modified: string | null, measures: Record<string, number | null>, started: string, made_by: string | null, saved_by: string | null, edits: number,
 *   reviewed: boolean | null, final: boolean | null, progress: number | null, drawing?: Drawing }} SummaryEntry
 */
/**
 * A summary file's document, as read
 * @typedef {{ format?: unknown, images?: unknown }} SummaryFile
 */
/**
 * A model file as its folder lists it
 * @typedef {{ modified: string | null | undefined }} ListedModel
 */
/**
 * A drawing as a study's module makes it, kept once it is checked
 * @typedef {{ size?: unknown, dots?: unknown } | null | undefined} MadeDrawing
 */
/**
 * The study's reading of a model's document: its drawing, whether it is final and its progress, each undefined where the study gives none
 * @typedef {(doc: ModelDoc) => { drawing?: MadeDrawing, final?: unknown, progress?: unknown }} StudyRead
 */

export const SUMMARY = "RaunTruth-models.json";
export const SUMMARY_FORMAT = "rauntruth-models/1";
// what a drawing may take in the file, in characters of its JSON
const DRAWING_CAP = 2000;

// the entries of a summary document by image id, none for a file that is not one
/** @type {(doc: SummaryFile | null | undefined) => Record<string, SummaryEntry | undefined>} */
export const entriesOf = (doc) => (doc?.format === SUMMARY_FORMAT && doc.images && typeof doc.images === "object" && !Array.isArray(doc.images) ? /** @type {Record<string, SummaryEntry | undefined>} */ (doc.images) : {});

// the entry that counts for an image's model as the folder lists it: the one made from that very save of it, holding what an entry holds
// now, else null
/** @type {(entry: SummaryEntry | null | undefined, model: ListedModel | null) => SummaryEntry | null} */
export const currentEntry = (entry, model) => (entry && model && typeof entry === "object" && entry.modified === model.modified && "final" in entry && "saved_by" in entry ? entry : null);

// how many of a folder's models its summary has an entry for that counts: models are the folder's listed model files as
// [{imageId, modified}]; the reader for whoever shows the models without reading each file
/** @type {(doc: SummaryFile | null | undefined, models: (ListedModel & { imageId: string })[]) => number} */
export const countedModels = (doc, models) => { const kept = entriesOf(doc); return models.filter((m) => currentEntry(kept[m.imageId], m)).length; };

// a drawing as it is kept: the extent of the image and the dots, thinned evenly until it fits the cap; null for none
/**
 * @param {MadeDrawing} drawing
 * @returns {Drawing | null}
 */
export function capped(drawing) {
  const size = /** @type {[number, number] | null} */ (Array.isArray(drawing?.size) && drawing.size.length === 2 && drawing.size.every((v) => Number.isFinite(v) && v > 0) ? drawing.size : null);
  if (!size) return null;
  const all = Array.isArray(/** @type {{ dots?: unknown }} */ (drawing).dots) ? /** @type {unknown[]} */ (/** @type {{ dots?: unknown }} */ (drawing).dots).filter(/** @returns {d is [number, number]} */ (d) => Array.isArray(d) && d.length === 2 && d.every(Number.isFinite)).map(/** @returns {[number, number]} */ ([x, y]) => [Math.round(x), Math.round(y)]) : [];
  let dots = all, stride = 1;
  while (dots.length && JSON.stringify({ size, dots }).length > DRAWING_CAP) dots = all.filter((_, i) => i % ++stride === 0);
  return { size, dots };
}

// the study's own module for its ground truth, where it names one, loaded once per study: its load(doc), and its summary, final and
// progress of the model where it has them
/**
 * @param {Pick<SetupStudy, "code" | "groundTruth"> | null | undefined} manifest
 * @returns {Promise<StudyRead | null>}
 */
export async function studyReading(manifest) {
  const actions = manifest?.groundTruth?.actions;
  if (!actions) return null;
  try {
    const module = await import(new URL(`../studies/${manifest.code}/${actions}`, location.href).href);
    if (typeof module.load !== "function") return null;
    /** @type {(name: string, model: unknown) => unknown} */
    const of = (name, model) => (typeof module[name] === "function" ? module[name](model) : undefined);
    return (doc) => { const model = module.load(doc); return { drawing: /** @type {MadeDrawing} */ (of("summary", model)), final: of("final", model), progress: of("progress", model) }; };
  } catch (e) {
    console.warn("the study's model reading could not be loaded:", e);
    return null;
  }
}

// the entry of a model read from its file's text: modified is the file's last-saved time as the folder lists it, read the study's reading
// of a model's document or null
/**
 * @param {{ text: string, modified: string | null, measures: StudyMeasure[], read: StudyRead | null }} given
 * @returns {Promise<SummaryEntry>}
 */
export async function entryOf({ text, modified, measures, read }) {
  const doc = parseModel(text);
  /** @type {ReturnType<StudyRead>} */
  let study = {};
  try { study = read ? read(doc) : {}; } catch (e) { console.warn("the study could not read a model:", e); }
  const drawing = capped(study.drawing), progress = study.progress;
  const actions = await readHistory(doc?.history).catch(() => []);
  return {
    modified, measures: Object.fromEntries(measures.map((m) => [m.key, measureOf(doc, m)])), started: await howOf(doc),
    made_by: actions.find((a) => a?.by)?.by ?? null, saved_by: actions.findLast((a) => a?.by)?.by ?? null, edits: actions.length,
    reviewed: typeof doc.checked === "boolean" ? doc.checked : null, final: typeof study.final === "boolean" ? study.final : null,
    progress: typeof progress === "number" && progress >= 0 && progress <= 1 ? progress : null, ...(drawing ? { drawing } : {}),
  };
}
