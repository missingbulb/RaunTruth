// The stack, from a study's side (req/shell/study/sandbox/voxels, /view-changes, /drawings/gltf): the image open and the 3D view's
// colouring by depth as the page last said them; a channel's voxels, asked for a slice at a time and kept, the one copy
// there is, until the image goes; the voxels to show; and the 3D drawing's layers.

/** @typedef {{ um: number, umY: number, z: number, stated: boolean }} Spacing how wide a pixel is, how high, and how far apart two slices, in µm; um and umY 1 where the image says no size; stated: whether anyone says how far, or it is a guess */
/** @typedef {{ image: number, W: number, H: number, Z: number, C: number, volume: [number, number, number] | null, spacing: Spacing }} Stack the image, its size, slices and channels; volume: the slices, rows and columns the 3D view draws, null where it draws none; spacing: as it is now, the slices' as the person last set it */
/** @typedef {{ c: number, slices: [number, number], stops: number[][] }} Depth the channel coloured by depth, from the first of these slices to the last, by eight colours */

/** @param {(kind: string, p: object, moved?: Transferable[]) => void} tell @param {(kind: string, p: object) => Promise<unknown>} ask */
export function studyStack(tell, ask) {
  /** @type {Stack | null} */
  let now = null;
  /** @type {Depth | null} */
  let depth = null;
  /** @type {Map<number, Promise<Uint8Array | null>>} */
  const kept = new Map();
  /** @type {((what: "image" | "depth" | "spacing") => void)[]} */
  const heard = [];
  const names = new Set();
  const say = (/** @type {"image" | "depth" | "spacing"} */ what) => { for (const fn of heard) fn(what); };
  /** @param {number} c @param {Stack} of */
  async function read(c, of) {
    const { image, W, H, Z } = of, all = new Uint8Array(W * H * Z);
    for (let z = 0; z < Z; z++) {
      const { bytes } = /** @type {{ bytes: Uint8Array | null }} */ (await ask("stack.plane", { image, c, z }));
      // the image went meanwhile: what was read of it is of no use
      if (!bytes || now?.image !== image) return null;
      all.set(bytes, z * W * H);
    }
    return all;
  }
  return {
    handlers: {
      /** @param {Stack | { image: null }} p */
      stack(p) { now = p.image === null ? null : p; kept.clear(); say("image"); },
      /** @param {{ image: number, spacing: Spacing }} p */
      "stack.spacing"({ image, spacing }) { if (now?.image === image) { now = { ...now, spacing }; say("spacing"); } },
      /** @param {Depth | { c: null }} p */
      "stack.depth"(p) { depth = p.c === null ? null : p; say("depth"); },
    },
    given: Object.freeze({
      get now() { return now; },
      get depth() { return depth; },
      // told as the image changes, as the colouring by depth does, and as the person sets how far apart the slices are
      /** @param {(what: "image" | "depth" | "spacing") => void} fn */
      watch(fn) { heard.push(fn); if (now) fn("image"); },
      // the colour a slice is shown in where the stack is coloured by depth, "#rrggbb", else null
      /** @param {number} z */
      colourAt(z) {
        if (!depth) return null;
        const { slices: [a, b], stops } = depth, t = Math.min(Math.max((z + 0.5 - a) / Math.max(b + 1 - a, 1), 0), 1) * (stops.length - 1), i = Math.min(Math.floor(t), stops.length - 2);
        return "#" + stops[i].map((v, k) => Math.round((v + (stops[i + 1][k] - v) * (t - i)) * 255).toString(16).padStart(2, "0")).join("");
      },
      // a channel's voxels, slice after slice, W by H each, at the image's own pixels; null where the image went first
      /** @param {number} c @returns {Promise<Uint8Array | null>} */
      voxels(c) {
        if (!now) return Promise.resolve(null);
        if (!kept.has(c)) kept.set(c, read(c, now));
        return /** @type {Promise<Uint8Array | null>} */ (kept.get(c));
      },
      // the voxels of the volume drawn to show: those marked 255 ("inside") or the rest ("outside"); none said, all of
      // them. The mask is handed over, and is the study's no more
      /** @param {Uint8Array | null} bytes @param {"inside" | "outside"} [side] */
      show(bytes, side = "inside") {
        if (!now) return;
        const own = bytes && (bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice());
        tell("stack.mask", { image: now.image, side: own ? side : null, bytes: own }, own ? [own.buffer] : []);
      },
      // the elements marked as the one selected is, by name, beside it; none said, no other
      /** @param {readonly string[]} names */
      light(names) { if (now) tell("draw3d.lit", { image: now.image, names: [...names] }); },
      // the stack looked at from the side, cut to a box about a point of it, half as wide as half says, in pixels, level
      // across the direction along, in radians from the image's x to its y
      /** @param {{ x: number, y: number, z: number }} at @param {{ half: number, along: number }} how */
      look({ x, y, z }, { half, along }) { if (now) tell("stack.look", { image: now.image, at: { x, y, z }, half, along }); },
      // the picture dimmed but about a place of the stack, so many of its pixels out, as something there is dragged; null for
      // no more of that
      /** @param {{ x: number, y: number, z: number } | null} at @param {number} [reach] */
      near(at, reach = 0) { if (now) tell("stack.near", { image: now.image, at: at && { x: at.x, y: at.y, z: at.z }, reach }); },
      // a line at the view's corner in this colour, "#rrggbb", till said otherwise; null for none
      /** @param {string | null} text @param {string} [colour] */
      note(text, colour = "#ffffff") { if (now) tell("stack.note", { image: now.image, text, colour }); },
      // a layer of the 3D drawing, "tools", "model" or "edit", under a name of its own
      /** @param {string} layer @param {"tools" | "model" | "edit"} kind */
      layer(layer, kind) {
        if (names.has(layer)) throw new Error(`the layer ${layer} is made already`);
        names.add(layer);
        return Object.freeze({
          // all it holds, a file of glb's, or null for nothing
          /** @param {ArrayBuffer | null} file */
          whole(file) { if (now) tell("draw3d", { image: now.image, layer, kind, glb: file }, file ? [file] : []); },
          // the elements of this file in place of those of their names, and these names gone
          /** @param {ArrayBuffer | null} file @param {readonly string[]} [gone] */
          patch(file, gone = []) { if (now && (file || gone.length)) tell("draw3d.patch", { image: now.image, layer, glb: file, remove: [...gone] }, file ? [file] : []); },
        });
      },
    }),
  };
}
