// The vascular study's model view layer: the vessel model over the stack or beside it, in the shell's 3D viewer
// (model_view.js), its widths as a layer of the 2D viewer, a click on it, and the curated ground truth's final results
// drawn as a model is.
import * as MV from "./model_view.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = true;
// the 2D viewer's layer the widths are drawn in
const LAYER = "vessel-widths";
export function mount(shell, v) {
  const viewer = shell.viewer, V = viewer.three, truth = () => shell.makesTruth;
  // the view on show is the shell's, its imageView and flat (req/shell/image/views-2d)
  const views = { ...shell.views, now: () => ({ content: shell.page.get("imageView"), flat: !!shell.page.get("flat") }) };
  // the 2D viewer: shown for a flat image, and for a stack while the page's flat is on or where it cannot show in 3D
  const flat = { in2d: () => !!shell.page.get("flat") || !viewer.can3d || !!shell.flatOnly,
    frame: (box, fill) => viewer.frame(box, fill), fit: () => viewer.fit(), size: () => [shell.state.W, shell.state.H], layer: (make) => (make ? viewer.layer(LAYER, "model") : viewer.overlay.querySelector(`g[data-layer="${LAYER}"]`)), el: shell.svg,
    zoom: () => shell.state.zoom || 1, toImage: (e) => viewer.toImage(e), scroller: viewer.scroller };
  MV.init(V, shell.signal, truth, shell.actions, shell.gt, (t, err) => shell.status(t, err), () => shell.page.get("modelShown"), views, v, flat);
  shell.page.watch("modelShown", MV.markingsChanged, { signal: shell.signal });
  for (const key of ["imageView", "flat"]) shell.page.watch(key, MV.viewChanged, { signal: shell.signal });
  shell.signal.addEventListener("abort", () => MV.leave());
  // a stack already open when the study comes in (a switch from another study)
  if (shell.page.get("image")) MV.stackOpened();
  return {
    // a press on the view, and a click let go where it was pressed (req/shell/study/parts)
    pickAt: MV.pressAt,
    pick: MV.clickAt,
    zoomed: MV.zoomed,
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
