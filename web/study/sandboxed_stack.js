// The stack as a study whose logic is in the sandbox has it (req/shell/study/sandbox/voxels, /view-changes): told of the image
// open and of the 3D view's colouring by depth, handed each slice once an image, a slice a message; and what it sends
// back: the voxels it marks, and its 3D drawing (req/shell/study/sandbox/drawings/gltf), looked through whole before any of it
// is used. A drawing refused leaves its layer as it was; one of an image already gone does nothing.
import { PALETTES } from "../formats/depth_palettes.js";
import { allowedGltf, fits } from "../sandbox/gltf_allowed.js";
import { refused, WHY } from "../sandbox/plain_data.js";
import { model3d } from "./image/model3d.js";
import { canvasOf } from "./sandboxed_state.js";
/** @import { Role } from "../sandbox/protocol.js" */
/** @import { LayerKind } from "./image/image_layers.js" */
/** @import { Three as View3d } from "./image/viewer3d.js" */
/** @import { PageImage, PageState } from "./study_contract.js" */

// the most layers a study's 3D drawing may be of
const LAYERS = 20;
// what a study keeps clear about a place is no less than this across on the screen, from the middle out, in pixels
const CLEAR_PX = 60;
// the colouring by depth there is none of, as a study first takes it
const PLAIN = JSON.stringify({ c: null });

/**
 * @param {object} deps
 * @param {View3d} deps.view
 * @param {Pick<PageState, "get" | "watch">} deps.page
 * @param {() => { depth?: unknown, on: boolean }[]} deps.levels
 * @param {(kind: string, p: object) => void} deps.tell  the study's logic told
 * @param {() => void} deps.zoomed  told as the 3D view's zoom may have changed
 * @param {(name: string | null) => void} deps.hovered  told of the element the pointer comes to, or leaves
 * @param {(e: Error) => void} deps.failed
 * @param {AbortSignal} deps.signal
 */
export function sandboxedStack({ view, page, levels, tell, zoomed, hovered, failed, signal }) {
  const drawing = model3d({ view, page, failed, signal });
  /** @typedef {{ n: number, image: PageImage, C: number, handed: Set<string> }} Stack handed: the slices the study has */
  let stack = /** @type {Stack | null} */ (null);
  let there = false, coloured = PLAIN;

  // each kept channel's planes, the flattened ones first where the image is a stack
  /** @param {PageImage} im */
  const channelsOf = ({ planes, W, H, Z }) => Math.floor(planes.length / (W * H * (Z > 1 ? 1 + Z : 1)));
  /** @param {PageImage} im */
  const spacing = (im) => ({ um: im.um || 1, umY: im.umY || im.um || 1, z: view.S.zs, stated: !!view.S.zsFrom });
  function told() {
    const { n, image: { W, H, Z }, C } = stack ?? { C: 0, image: { W: 0, H: 0, Z: 0 }, n: 0 };
    if (there) tell("stack", stack ? { image: n, W, H, Z, C, volume: view.meta?.shape ?? null, spacing: spacing(stack.image) } : { image: null });
  }
  function open() {
    const image = page.get("image");
    drawing.clear();
    stack = image && { n: /** @type {{ n: number }} */ (canvasOf(image)).n, image, C: channelsOf(image), handed: new Set() };
    told(); depth();
  }
  // the study is told as the colouring by depth changes, and of the slices it spans only while there is one
  function depth() {
    const rows = view.meta ? levels() : [], c = rows.findIndex((r) => r.on && PALETTES[String(r.depth)]), { z0, z1 } = view.S;
    const now = c < 0 ? { c: null } : { c, slices: [z0, z1], stops: PALETTES[String(rows[c].depth)]?.stops };
    if (!there || JSON.stringify(now) === coloured) return;
    coloured = JSON.stringify(now);
    tell("stack.depth", now);
  }
  page.watch("image", open, { signal });
  view.onDraw(depth, signal);
  view.onSpacing(() => { if (there && stack) tell("stack.spacing", { image: stack.n, spacing: spacing(stack.image) }); }, signal);
  view.onDraw(zoomed, signal);
  open();

  /** @param {number} image @returns {Stack | null} the stack this is said of, null where it is gone */
  const of = (image) => (stack?.n === image ? stack : null);
  /** @param {{ x: number, y: number, z: number } | null} at @param {number} [reach] */
  function near(at, reach = 0) {
    const { clientWidth: W, clientHeight: H } = view.stage, on = at && stack && W && H ? drawing.onScreen(at, reach) : null;
    if (!on && !view.S.spot) return;
    view.S.spot = on && { x: on.x / W, y: on.y / H, r: Math.max(CLEAR_PX, on.reach) / H };
    view.redraw();
  }
  const takes = {
    /** @param {{ image: number, c: number, z: number }} p @param {Role} role */
    "stack.plane"({ image, c, z }, role) {
      const s = of(image), key = `${c} ${z}`;
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (!s) return { bytes: null };
      const { W, H, Z, planes } = s.image, n = W * H;
      if (c >= s.C || z >= Z) throw refused(WHY.MALFORMED);
      if (s.handed.has(key)) throw refused(WHY.FORBIDDEN);
      s.handed.add(key);
      const at = n * (Z > 1 ? s.C + c * Z + z : c);
      return { bytes: planes.slice(at, at + n) };
    },
    /** @param {{ image: number, side: "inside" | "outside" | null, bytes: Uint8Array | null }} p @param {Role} role */
    "stack.mask"({ image, side, bytes }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (!of(image)) return;
      const shape = view.meta?.shape;
      if (!side !== !bytes || (bytes && (!shape || bytes.length !== shape[0] * shape[1] * shape[2]))) throw refused(WHY.MALFORMED);
      view.setMask(bytes, side ?? undefined);
    },
    /** @param {{ image: number, at: { x: number, y: number, z: number }, half: number, along: number }} p @param {Role} role */
    "stack.look"({ image, at, half, along }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      const s = of(image), [hx, hy, hz] = view.half;
      if (!s || !view.meta) return;
      const { W, H, Z } = s.image;
      view.focus([hx * (2 * at.x / W - 1), hy * (1 - 2 * at.y / H), hz * (1 - 2 * (at.z + 0.5) / Z)], 2 * hx * half / W, -along);
    },
    // the picture dimmed but about a point of the stack, or no more
    /** @param {{ image: number, at: { x: number, y: number, z: number } | null, reach: number }} p @param {Role} role */
    "stack.near"({ image, at, reach }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (of(image)) near(at, reach);
    },
    // a line at the view's corner, or none
    /** @param {{ image: number, text: string | null, colour: string }} p @param {Role} role */
    "stack.note"({ image, text, colour }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (of(image)) drawing.note(text, colour);
    },
    /** @param {{ image: number, layer: string, kind: LayerKind, glb: ArrayBuffer | null }} p @param {Role} role */
    draw3d({ image, layer, kind, glb }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (!of(image)) return;
      const had = drawing.layer(layer);
      if (had && had.kind !== kind) throw refused(WHY.MALFORMED);
      if (!had && glb && drawing.size >= LAYERS) throw refused(WHY.LONG);
      const nodes = glb && allowedGltf(glb);
      if (nodes) fits([...drawing.beside(layer), ...nodes]);
      drawing.put(layer, kind, nodes);
    },
    /** @param {{ image: number, layer: string, glb: ArrayBuffer | null, remove: string[] }} p @param {Role} role */
    "draw3d.patch"({ image, layer, glb, remove }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (!of(image)) return;
      const had = drawing.layer(layer), nodes = glb ? allowedGltf(glb) : [];
      if (!had) throw refused(WHY.EARLY);
      const gone = new Set(remove), named = new Map(nodes.map((n) => [n.name, n]));
      // an element with no name could never be drawn anew, or taken away, after
      if (named.has(null) || remove.some((name) => named.has(name))) throw refused(WHY.MALFORMED);
      fits([...drawing.beside(layer), ...[...had.nodes].flatMap(([key, n]) => (typeof key === "string" && (gone.has(key) || named.has(key)) ? [] : [n])), ...nodes]);
      drawing.patch(layer, nodes, remove);
    },
    /** @param {{ image: number, names: string[] }} p @param {Role} role */
    "draw3d.lit"({ image, names }, role) {
      if (role !== "runtime") throw refused(WHY.FORBIDDEN);
      if (of(image)) drawing.mark("lit", names);
    },
  };

  // what is under the pointer, looked for once a frame
  let frame = 0;
  /** @type {PointerEvent | null} */
  let pointer = null, under = /** @type {string | null} */ (null);
  /** @param {PointerEvent | null} e */
  function hover(e) {
    pointer = e; drawing.points(e);
    frame ||= requestAnimationFrame(() => { frame = 0; const name = pointer && !pointer.buttons ? drawing.at(pointer) : null; drawing.mark("hovered", name === null ? [] : [name]); if (name !== under) hovered(under = name); });
  }
  view.stage.addEventListener("pointermove", hover, { signal });
  view.stage.addEventListener("pointerleave", () => hover(null), { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));

  return {
    takes,
    // the name of the element of the 3D drawing at a pointer's place, null for none, the 3D view hidden included
    at: drawing.at,
    // the 3D view as a gesture is read off it (image/gestures.js): the pan's and the turn's own presses are never one's
    seer: { hit: drawing.hit, hold: drawing.hold, steers: (/** @type {PointerEvent} */ e) => e.button === 0 && (e.shiftKey || view.panning) },
    // how many times the whole stack's its zoom is, null while it is not on show
    zoom: () => (view.meta && !view.stage.hidden ? view.FIT_DIST / view.S.dist : null),
    /** @param {unknown} id */
    selected: (id) => drawing.mark("selected", typeof id === "string" ? [id] : []),
    // a study started again draws anew and is handed the stack anew; one that stopped leaves what it drew
    /** @param {string} state */
    turned(state) {
      there = state === "ready";
      if (state === "starting" || state === "left") { drawing.clear(); near(null); view.setMask(null); stack?.handed.clear(); coloured = PLAIN; }
      if (there) { if (stack) told(); depth(); }
    },
  };
}
