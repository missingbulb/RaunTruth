// Where a study keeps the files the shell finds by name (req/shell/study/layout): its study.json names none of them, and
// the study's id is its folder's name. The names are study_layout.json's, which the build and the lab read too.
import layout from "./study_layout.json" with { type: "json" };

// m, a study's study.json, with what its folder fixes filled in: its id, icon, poster and page module, and for a study
// that runs Python, where its Python, its algorithms and its ground truth's actions are
export function complete(m, id) {
  const out = { ...m, id, icon: layout.icon, poster: layout.poster, page: layout.page.replace("{id}", id) };
  if (m.python) {
    out.python = { ...m.python, paths: layout.python.paths };
    out.algorithms = layout.algorithms;
    out.groundTruth = { ...m.groundTruth, actions: layout.truthActions };
  }
  return out;
}
