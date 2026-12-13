// Where a study keeps the files the shell finds by name (req/shell/study/layout): its study.json names none of them, and
// the study's id is its folder's name. The names are study_layout.json's, which the build and the lab read too.
import layout from "./study_layout.json" with { type: "json" };

/**
 * What a study's folder fixes of its study.json
 * @typedef {{ id: string, icon: string, poster: string, page: string }} StudyPlaces
 */
/**
 * Where a study that runs Python keeps it, its algorithms and its ground truth's actions
 * @typedef {typeof layout.python} PythonPlaces
 */
/**
 * @typedef {typeof layout.algorithms} AlgorithmFiles
 * @typedef {{ python?: object, groundTruth?: object }} StudyJsonParts
 */
/**
 * A study's study.json, M, with what its folder fixes filled in
 * @template {StudyJsonParts} M
 * @typedef {Omit<M, "python" | "groundTruth"> & StudyPlaces & { python?: M["python"] & PythonPlaces, algorithms?: AlgorithmFiles, groundTruth?: M["groundTruth"] & { actions: string } }} CompletedStudy
 */

// m, a study's study.json, with what its folder fixes filled in: its id, icon, poster and page module, and for a study
// that runs Python, where its Python, its algorithms and its ground truth's actions are
/**
 * @template {StudyJsonParts} M
 * @param {M} m
 * @param {string} id
 * @returns {CompletedStudy<M>}
 */
export function complete(m, id) {
  const out = /** @type {CompletedStudy<M>} */ ({ ...m, id, icon: layout.icon, poster: layout.poster, page: layout.page.replace("{id}", id) });
  if (m.python) {
    out.python = { ...m.python, paths: layout.python.paths };
    out.algorithms = layout.algorithms;
    out.groundTruth = { ...m.groundTruth, actions: layout.truthActions };
  }
  return out;
}
