// NoR's walk as an open page holds it, for a driver to read and to stand on a step of: the study's code runs in the
// sandbox, so what the walk is comes of the page's watched state by the study's own model/ modules, here, and it is
// moved by writing that state, as the study's own panel does.
import * as Areas from "../../../web/models/gt_areas.js";
import * as C from "../web/model/nodes.js";
import * as W from "../web/model/walk.js";
import { look } from "../../../web-tests/world.mjs";

// the study now: its state, the run it makes of the finder's answer, the walk and where that stands
export async function studyNow(page) {
  const s = await look(page, () => {
    const { model, ui, study, page: { image } } = shellForTests.watched.get(), { selected, task, area, tagging, areas } = ui, { answer, back, dir, went } = study;
    return { model, ui: { selected, task, area, tagging, areas }, study: { answer: answer && { meta: answer.meta, bytes: [...answer.bytes] }, back, dir, went }, page: { image: image && { name: image.name, W: image.W, H: image.H, um: image.um } } };
  });
  if (s.study.answer) s.study.answer.bytes = Uint8Array.from(s.study.answer.bytes);
  const run = C.onShow()(s.model, s.study.answer), walked = W.walkOf(s, run, Areas);
  return { s, m: s.model, um: s.page.image?.um ?? null, run, order: run?.order ?? [], ...walked, checked: W.areasChecked(s.model, walked.grid), node: (id) => C.nodeOf(s.model, run, id), passes: C.finalists(s.model, run)?.passes ?? null };
}
// the walk taken to a step, by its key; what follows it is the caller's to wait for
export async function stand(page, key, how = {}) {
  const { s, w, p } = await studyNow(page);
  await look(page, (patch) => shellForTests.watched.set(patch), W.goTo(w, key, how, p, s.study));
}
