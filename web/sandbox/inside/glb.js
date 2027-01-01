// Drawn elements as one binary glTF 2.0: a node for each, under its id, holding a mesh, hairlines or points in one
// colour. Everything is in the file: it names nothing outside it.
/** @import { Mesh, Point3 } from "./tube.js" */

/**
 * An element: a mesh, or `lines`, points taken two by two, or `points`; its colour as "#rrggbb", how opaque it is, and
 * a text the page writes beside it, or `labels`, several, the one nearest the pointer written. `colours`, one for each
 * point or vertex, take the place of the colour; `size` is how wide a point is drawn and `width` how wide a line, in screen
 * pixels, and `ring` has a point drawn as a ring so wide; `radii`, one for each point of lines or points, are how far
 * what is drawn reaches there, in the stack's pixels: a point is no smaller, and a line is drawn by how wide that is on the
 * screen, the line alone, then the outline of all such lines together; and `pick: false` has a click pass through it.
 * @typedef {{ id: string, colour: string, colours?: readonly string[], opacity?: number, label?: string,
 *   labels?: readonly { readonly at: Point3, readonly text: string }[], size?: number, width?: number, ring?: number, radii?: readonly number[], pick?: false } & (Mesh | { lines: readonly Point3[] } | { points: readonly Point3[] })} Element3d
 */

const POINTS = 0, LINES = 1, TRIANGLES = 4;
const FLOAT = 5126, SHORT = 5123, INT = 5125, VERTICES = 34962, INDICES = 34963;
const HEADER = 12, CHUNK_HEADER = 8;
/** @param {number} n */
const whole = (n) => (n + 3) & ~3;

// a colour of the page, as the linear light glTF keeps
/** @param {string} colour @param {number} opacity */
const linear = (colour, opacity) => [...[1, 3, 5].map((k) => {
  const v = parseInt(colour.slice(k, k + 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}), opacity];

// what glTF has no word for, of what an element says
/** @param {Element3d} e */
function extrasOf({ label, labels, size, width, ring, pick }) {
  if (!label && !labels && !size && !width && !ring && pick !== false) return null;
  return { extras: { ...(label && { label }), ...(labels && { labels }), ...(size && { size }), ...(width && { width }), ...(ring && { ring }), ...(pick === false && { pick }) } };
}

/** @param {readonly Element3d[]} elements @returns {ArrayBuffer} */
export function glb(elements) {
  /** @type {{ at: number, from: Float32Array | Uint16Array | Uint32Array }[]} */
  const parts = [];
  /** @type {{ buffer: 0, byteOffset: number, byteLength: number, target: number }[]} */
  const bufferViews = [];
  /** @type {{ bufferView: number, componentType: number, count: number, type: string, min?: number[], max?: number[] }[]} */
  const accessors = [];
  /** @type {object[]} */
  const materials = [];
  /** @type {Map<string, number>} */
  const looks = new Map();
  let length = 0;
  /** @param {Float32Array | Uint16Array | Uint32Array} from @param {number} target @param {Omit<(typeof accessors)[number], "bufferView">} what */
  const kept = (from, target, what) => {
    parts.push({ at: length, from });
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: from.byteLength, target });
    length = whole(length + from.byteLength);
    return accessors.push({ bufferView: bufferViews.length - 1, ...what }) - 1;
  };
  /** @param {Float32Array} from @param {boolean} [bounds] */
  const vectors = (from, bounds) => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    if (bounds) for (let i = 0; i < from.length; i++) { const k = i % 3, v = from[i]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
    return kept(from, VERTICES, { componentType: FLOAT, count: from.length / 3, type: "VEC3", ...(bounds && { min, max }) });
  };
  /** @param {string} colour @param {number} opacity */
  const material = (colour, opacity) => {
    const key = `${colour} ${opacity}`, had = looks.get(key);
    if (had !== undefined) return had;
    const made = materials.push({ pbrMetallicRoughness: { baseColorFactor: linear(colour, opacity), metallicFactor: 0, roughnessFactor: 1 }, ...(opacity < 1 && { alphaMode: "BLEND" }) }) - 1;
    looks.set(key, made);
    return made;
  };
  /** @param {readonly number[]} of */
  const reach = (of) => kept(new Float32Array(of), VERTICES, { componentType: FLOAT, count: of.length, type: "SCALAR" });
  /** @param {readonly Point3[]} of */
  const placed = (of) => { const to = new Float32Array(3 * of.length); for (let k = 0; k < of.length; k++) to.set(of[k], 3 * k); return to; };
  /** @param {readonly string[]} of */
  const tints = (of) => vectors(new Float32Array(of.flatMap((c) => linear(c, 1).slice(0, 3))));
  const meshes = elements.map((e) => {
    const look = material(e.colours ? "#ffffff" : e.colour, e.opacity ?? 1);
    if ("positions" in e) {
      const POSITION = vectors(e.positions, true), NORMAL = vectors(e.normals);
      const indices = kept(e.indices, INDICES, { componentType: e.indices instanceof Uint32Array ? INT : SHORT, count: e.indices.length, type: "SCALAR" });
      return { primitives: [{ mode: TRIANGLES, attributes: { POSITION, NORMAL, ...(e.colours && { COLOR_0: tints(e.colours) }) }, indices, material: look }] };
    }
    const [mode, places] = "lines" in e ? [LINES, e.lines] : [POINTS, e.points];
    return { primitives: [{ mode, attributes: { POSITION: vectors(placed(places), true), ...(e.colours && { COLOR_0: tints(e.colours) }), ...(e.radii && { _RADIUS: reach(e.radii) }) }, material: look }] };
  });
  const json = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: elements.map((_, k) => k) }],
    nodes: elements.map((e, k) => ({ name: e.id, mesh: k, ...extrasOf(e) })), meshes, materials, accessors, bufferViews, buffers: [{ byteLength: length }] }));
  const bin = HEADER + CHUNK_HEADER + whole(json.length), file = new ArrayBuffer(bin + CHUNK_HEADER + length), bytes = new Uint8Array(file), view = new DataView(file);
  /** @param {number} at @param {readonly number[]} values */
  const words = (at, values) => values.forEach((v, k) => view.setUint32(at + 4 * k, v, true));
  words(0, [0x46546c67, 2, file.byteLength]);
  words(HEADER, [whole(json.length), 0x4e4f534a]);
  bytes.fill(0x20, HEADER + CHUNK_HEADER, bin); bytes.set(json, HEADER + CHUNK_HEADER);
  words(bin, [length, 0x004e4942]);
  for (const { at, from } of parts) bytes.set(new Uint8Array(from.buffer, from.byteOffset, from.byteLength), bin + CHUNK_HEADER + at);
  return file;
}
