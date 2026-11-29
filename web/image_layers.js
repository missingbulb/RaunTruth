// The image's layers by kind (req/shell/image/layers), bottom to top, and which kinds show now: the one place either viewer
// asks, so the 2D overlay and the 3D painter's passes show the same.
export const KINDS = ["tools", "model", "edit"];

// a layer's kind as asked for, refused unless it is one of the three
export function kindOf(kind) {
  if (!KINDS.includes(kind)) throw new Error(`a layer's kind is one of ${KINDS.join(", ")}, not ${kind === undefined ? "none" : JSON.stringify(kind)}`);
  return kind;
}

// tools always; the model unless the user turned it off; the edit glyphs only in edit mode, and only with the model
export function kindsShown(page) {
  const model = page.get("modelShown") === true;
  return { tools: true, model, edit: model && page.get("analysis") === "edit" };
}

// The 2D viewer's views over the image (req/shell/image/views-2d), at most one of them: the model alone, its image hidden,
// or side by side, the image alone beside the image with the model. A click keeps one on or off; a held key flips its
// view over what is kept until let go, keys held together in the order pressed. show(view) hears each change: null,
// "alone" or "side".
export function viewToggles(show) {
  let kept = null;
  const held = [], now = () => held.reduce((v, n) => (v === n ? null : n), kept);
  return {
    act(name, phase) {
      if (phase === "click") kept = kept === name ? null : name;
      else if (phase === "down") held.push(name);
      else if (held.includes(name)) held.splice(held.indexOf(name), 1);
      show(now());
    },
    reset() { kept = null; held.length = 0; show(null); },
  };
}
