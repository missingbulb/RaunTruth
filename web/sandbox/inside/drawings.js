// What a study's logic draws over the image (req/shell/study/sandbox/drawings), from its side: layers it says the whole of,
// each sent to the page as what changed of it. A layer drawn while another image comes in is sent again for that one, as
// the page keeps no drawing past its image.
/** @import { Mask } from "../mask_drawn.js" */
/** @typedef {"tools" | "model" | "edit"} LayerKind */
/** @typedef {{ readonly id: string, readonly svg: string }} Item one element, its data-id this id */
/** @typedef {{ items: readonly Item[] } | { svg: string } | { mask: Mask | null }} Drawing */
/** @typedef {{ n: number, W: number, H: number }} Canvas the image drawn over: the page's number for it, and its size */

// the most elements changed one by one; past it, or in another order, a layer is sent whole
const FEW = 5000;

/** @type {Readonly<Record<string, string>>} */
const SAID = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
// words as they stand in a drawing's text
/** @param {unknown} words */
export const said = (words) => String(words).replace(/[&<>"']/g, (c) => SAID[c]);
// an element as text: its attributes, but those null or undefined, and what is in it, text already
/** @param {string} name @param {Readonly<Record<string, unknown>>} [attrs] @param {string | readonly string[]} [inside] */
export const svg = (name, attrs = {}, inside = "") => `<${name}${Object.entries(attrs).map(([k, v]) => (v === null || v === undefined ? "" : ` ${k}="${said(v)}"`)).join("")}>${typeof inside === "string" ? inside : inside.join("")}</${name}>`;

// what changed of a layer's elements, or null where it is to be sent whole
/** @param {readonly Item[]} was @param {readonly Item[]} now */
export function changesOf(was, now) {
  const had = new Map(was.map(({ id, svg }) => [id, svg])), has = new Set(now.map(({ id }) => id));
  const stays = was.filter(({ id }) => has.has(id));
  if (has.size !== now.length || now.filter(({ id }) => had.has(id)).some(({ id }, k) => stays[k].id !== id)) return null;
  /** @type {{ id: string, svg: string, before?: string }[]} */
  const replace = [];
  /** @type {string | undefined} */
  let next;
  for (const { id, svg } of [...now].reverse()) {
    if (!had.has(id)) replace.push({ id, svg, ...(next === undefined ? {} : { before: next }) });
    else { if (had.get(id) !== svg) replace.push({ id, svg }); next = id; }
  }
  const remove = was.filter(({ id }) => !has.has(id)).map(({ id }) => id);
  return replace.length > FEW || remove.length > FEW ? null : { replace: replace.reverse(), remove };
}

/**
 * @param {object} deps
 * @param {(kind: string, p: object, moved?: Transferable[]) => void} deps.tell
 * @param {() => Canvas | null} deps.canvas  what the page has to draw over now
 */
export function studyDrawings({ tell, canvas }) {
  /** @typedef {{ kind: LayerKind, now?: Drawing, sent?: Drawing, on?: number }} Layer on: the image what was sent lies over */
  /** @type {Map<string, Layer>} */
  const layers = new Map();
  /** @param {string} name @param {Layer} layer */
  function send(name, layer) {
    const over = canvas(), { kind, now, sent } = layer;
    if (!over || !now) return;
    const { n: image } = over, fresh = layer.on !== image;
    // a picture of another image's size has nothing to say of this one
    const drawing = fresh && layer.sent === now && "mask" in now && now.mask && (now.mask.w !== over.W || now.mask.h !== over.H) ? { mask: null } : now;
    layer.now = layer.sent = drawing; layer.on = image;
    if ("mask" in drawing) {
      if (!drawing.mask) return tell("draw", { image, layer: name, kind });
      const { w, h, bytes, palette } = drawing.mask, own = bytes.slice();
      return tell("draw", { image, layer: name, kind, mask: { w, h, bytes: own, palette } }, [own.buffer]);
    }
    if ("svg" in drawing) { if (fresh || !sent || !("svg" in sent) || sent.svg !== drawing.svg) tell("draw", { image, layer: name, kind, svg: drawing.svg }); return; }
    const changes = !fresh && sent && "items" in sent ? changesOf(sent.items, drawing.items) : null;
    if (!changes) tell("draw", { image, layer: name, kind, svg: drawing.items.map((i) => i.svg).join("") });
    else if (changes.replace.length || changes.remove.length) tell("draw.patch", { image, layer: name, ...changes });
  }
  return {
    // the layers another image has taken from the page sent for it, but for those the study has drawn since
    follow() { const n = canvas()?.n; if (n !== undefined) for (const [name, layer] of layers) if (layer.on !== n) send(name, layer); },
    // a layer of the study's, by a name of its own: each call says all it holds
    /** @param {string} name @param {LayerKind} kind */
    layer(name, kind) {
      if (layers.has(name)) throw new Error(`the layer ${name} is made already`);
      /** @type {Layer} */
      const layer = { kind };
      layers.set(name, layer);
      /** @param {Drawing} now */
      const draw = (now) => { layer.now = now; send(name, layer); };
      return Object.freeze({
        // elements by their ids, bottom to top, those the same as before left as they are
        /** @param {readonly Item[]} items */
        items: (items) => draw({ items: [...items] }),
        /** @param {string} svg */
        svg: (svg) => draw({ svg }),
        // one byte a pixel; null for none
        /** @param {Mask | null} mask */
        mask: (mask) => draw({ mask }),
      });
    },
  };
}
