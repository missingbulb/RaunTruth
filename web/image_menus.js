// The image toolbar's two menus (req/shell/image/toolbar): Show, the viewer's, the same items in every study that uses that
// viewer; and Model, the shell's, holding the controls a study declares as data in its study.json (`model`). A study
// declaring none has no Model menu. Each control keeps the id its key names, which the study's code listens on.
"use strict";

// the viewer's own items, by the viewer a study names: first the model over the image, on or off; then in 2D the walk's
// frame (req/shell/ground-truth/area-map), greyed out until the study turns it on while it is tagged; in 3D, the model
// alone, the picture without markings or both side by side, and the stack in 3D or flattened, greyed out until the study
// has a model to show. The model toggle is key 1's (req/shell/image/model-key)
const MODEL = { kind: "toggle", key: "show-model", label: "Model", on: true, title: "The model drawn over the image; off, the original alone (1)" };
const SHOW = {
  image2d: [
    MODEL,
    { kind: "toggle", key: "show-gt-frame", label: "Frame the area", on: true, disabled: true, title: "The area you are working on, framed" },
  ],
  image3d: [
    MODEL,
    { kind: "choice", key: "model-mode", label: "Views", disabled: true, options: [
      { value: "alone", label: "Model alone", title: "The model alone, with no stack under it; click again for the model over the stack" },
      { value: "bare", label: "No markings", title: "The picture without the lines drawn over it; click again to draw them" },
      { value: "side", label: "Side by side", title: "The picture and the model side by side, turning together; click again for one view" }] },
    { kind: "choice", key: "model-dim", label: "3D or 2D", value: "3d", disabled: true, options: [
      { value: "3d", label: "3D", title: "The stack in colour in 3D" },
      { value: "2d", label: "2D", title: "Grey from straight above in the stack's own pixels, every slice flattened" }] },
  ],
};

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// one declared control, as the menu draws it
function control(x) {
  if (x.kind === "group") {
    const g = el("div", { className: x.layout === "column" ? "col" : "opt" }, ...x.items.map(control));
    if (x.id) g.id = x.id;
    if (x.title) g.title = x.title;
    g.hidden = !!x.hidden;
    return g;
  }
  if (x.kind === "choice") {
    const g = el("div", { className: "seg", id: x.key, role: "group" });
    g.setAttribute("aria-label", x.label || x.key);
    if (x.title) g.title = x.title;
    for (const o of x.options) {
      const b = el("button", { type: "button", textContent: o.label, disabled: !!x.disabled });
      b.dataset.v = o.value; b.setAttribute("aria-pressed", String(o.value === x.value));
      if (o.title) b.title = o.title;
      g.append(b);
    }
    return g;
  }
  const input = el("input", { id: x.key, disabled: !!x.disabled });
  if (x.title) input.title = x.title;
  if (x.kind === "toggle") { input.type = "checkbox"; input.checked = !!x.on; }
  else if (x.kind === "colour") { input.type = "color"; if (x.value) input.value = x.value; }
  else if (x.kind === "range") {
    input.type = "range";
    for (const k of ["min", "max", "step"]) if (x[k] != null) input[k] = x[k];
    if (x.value != null) input.value = x.value;
  }
  if (!x.label) return input;
  const label = el("label", {}, ...(x.kind === "toggle" ? [input, " " + x.label] : [x.label + " ", input]));
  if (x.title) label.title = x.title;
  if (x.kind === "range" && x.readout) label.append(" ", el("output", { id: `${x.key}-o` }));
  return label;
}

// The two menus filled for the study on show: viewer, the viewer it names; model, its declared controls, every one drawn
// once; annotating: whether the person annotates rather than views, for a control the study shows in one of the two alone,
// which mode(annotating) follows as the mode changes
export function imageMenus($) {
  const api = {
    draw({ viewer, model = [], annotating = false }) {
      $("#show-pop").replaceChildren(...(SHOW[viewer] || []).map(control));
      $("#model-pop").replaceChildren(...model.map((x) => { const c = control(x); if (x.shows) c.dataset.shows = x.shows; return c; }));
      api.mode(annotating);
    },
    mode(annotating) {
      const all = [...$("#model-pop").children];
      for (const c of all) if (c.dataset.shows) c.hidden = (c.dataset.shows === "annotating") !== !!annotating;
      $("#model").hidden = !all.some((c) => !c.hidden);
    },
    clear() { $("#show-pop").replaceChildren(); $("#model-pop").replaceChildren(); $("#model").hidden = true; for (const m of [$("#show"), $("#model")]) m.open = false; },
  };
  return api;
}
