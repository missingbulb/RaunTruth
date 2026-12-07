// The vascular study's model view layer: the vessel model over the stack or beside it, in the shell's 3D viewer
// (model_view.js), a click on it, and the curated ground truth's final results drawn as a model is.
import * as MV from "./model_view.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = false;
export const on3d = true;
export function mount(shell, v) {
  const V = shell.viewer.three, truth = () => shell.makesTruth;
  // the view on show is the shell's, its imageView and flat (req/shell/image/views-2d)
  const views = { ...shell.views, now: () => ({ content: shell.page.get("imageView"), flat: !!shell.page.get("flat") }) };
  MV.init(V, shell.signal, truth, shell.actions, shell.gt, (t, err) => shell.status(t, err), () => shell.page.get("modelShown"), views, v);
  shell.page.watch("modelShown", MV.markingsChanged, { signal: shell.signal });
  for (const key of ["imageView", "flat"]) shell.page.watch(key, MV.viewChanged, { signal: shell.signal });
  shell.signal.addEventListener("abort", () => MV.leave());
  // a stack already open when the study comes in (a switch from another study)
  if (shell.page.get("image")) MV.stackOpened();
  return {
    // a press on the view, and a click let go where it was pressed (req/shell/study/parts)
    pickAt: MV.pressAt,
    pick: MV.clickAt,
    // a curated ground truth's final results (req/shell/ground-truth/view): the corrected model drawn as a model is,
    // with none of the tasks' marks
    showTruth(doc) {
      MV.drawn(JSON.stringify(doc), "curated ground truth");
      const m = MV.current();
      v.steps();
      return m ? `${m.segments.length} vessel segments` : "a vessel model that could not be read";
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { MV.stackOpened(); v.steps(); },
  };
}
