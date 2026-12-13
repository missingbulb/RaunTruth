/** @import { PageState } from "../study_contract.js" */
// The image's layers by kind (req/shell/image/layers), bottom to top, and which kinds show now: the one place either viewer
// asks, so the 2D overlay and the 3D painter's passes show the same.
/** @typedef {"tools" | "model" | "edit"} LayerKind */
/** @type {readonly LayerKind[]} */
export const KINDS = ["tools", "model", "edit"];

// a layer's kind as asked for, refused unless it is one of the three
/**
 * @param {unknown} kind
 * @returns {LayerKind}
 */
export function kindOf(kind) {
  if (!KINDS.includes(/** @type {LayerKind} */ (kind))) throw new Error(`a layer's kind is one of ${KINDS.join(", ")}, not ${kind === undefined ? "none" : JSON.stringify(kind)}`);
  return /** @type {LayerKind} */ (kind);
}

// tools always; the model unless the user turned it off; the edit glyphs only in edit mode, and only with the model
/**
 * @param {Pick<PageState, "get">} page
 * @returns {Record<LayerKind, boolean>}
 */
export function kindsShown(page) {
  const model = page.get("modelShown") === true;
  return { tools: true, model, edit: model && page.get("analysis") === "edit" };
}

// The views over the image, the shell's in either viewer (req/shell/image/views-2d, req/vascular/model/view): which content
// shows, "alone" (the model alone) or null (the model over the image), and, on a stack, whether it shows in the 2D
// viewer. A click keeps a toggle on or off ("alone", "swap"); a held key flips its toggle over
// what is kept until let go, keys held together in the order pressed. show({content, flat}) hears each change. set(v) puts
// what is kept, the keys still held applying over it, as a study's step opens with a view of its own; get() is what is kept.
/** @typedef {"alone" | "swap"} ViewToggle */
/** @typedef {{ content: "alone" | null, flat: boolean }} ShownView */
/** @param {(v: ShownView) => void} show */
export function viewToggles(show) {
  /** @type {ShownView} */
  const NONE = { content: null, flat: false };
  let kept = { ...NONE };
  /** @type {ViewToggle[]} */
  const held = [];
  /** @type {(v: ShownView, n: ViewToggle) => ShownView} */
  const flip = (v, n) => (n === "swap" ? { ...v, flat: !v.flat } : { ...v, content: v.content === n ? null : n });
  const now = () => held.reduce(flip, kept);
  const tell = () => show(now());
  return {
    /**
     * @param {ViewToggle} name
     * @param {"click" | "down" | "up"} phase
     */
    act(name, phase) {
      if (phase === "click") kept = flip(kept, name);
      else if (phase === "down") { if (!held.includes(name)) held.push(name); }
      else if (held.includes(name)) held.splice(held.indexOf(name), 1);
      tell();
    },
    /** @param {Partial<ShownView>} v */
    set(v) { kept = { ...kept, ...v }; tell(); },
    /** @type {() => ShownView} */
    get: () => ({ ...kept }),
    now,
    // each image opens with neither view, in the viewer `start` names
    /** @param {Partial<ShownView>} [start] */
    reset(start = {}) { kept = { ...NONE, ...start }; held.length = 0; tell(); },
  };
}
