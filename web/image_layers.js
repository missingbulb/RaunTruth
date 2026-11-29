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
