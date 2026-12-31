// A study's 3D drawing as the page takes it (req/shell/study/sandbox/drawings/gltf): binary glTF 2.0 holding what the
// sandbox's own library writes (inside/glb.js) and nothing else. A security boundary: the file is a stranger's, and is
// refused whole over anything not looked for, a key glTF has and a drawing has no use for among them. What is answered
// was read here and nowhere else, so nothing reads the file again in another way.
import { WHY, refused } from "./plain_data.js";
/** @import { Refusal, Why } from "./plain_data.js" */

/**
 * An element of a drawing, checked: its name, the element's id, or null; its points three numbers each, in the stack's
 * pixels and slices, taken two by two as lines, or three by three, by indices, as triangles; its colour in linear light,
 * and how opaque, or as each of its points has it times that; the text beside it, or several, each at a place of its own;
 * how wide a point or a line is drawn, in screen pixels, and how wide the ring a point is drawn as, null where not said;
 * how far what it stands for reaches from each of its points, in the stack's pixels; and whether a click may take it. Its
 * lists are the file's own memory and are never written to.
 * @typedef {{ name: string | null, mode: "triangles" | "lines" | "points", positions: Float32Array, normals: Float32Array | null, colours: Float32Array | null,
 *   indices: Uint16Array | Uint32Array | null, colour: [number, number, number], opacity: number, label: string | null, labels: readonly Label3d[] | null, size: number | null, width: number | null, ring: number | null,
 *   radii: Float32Array | null, pick: boolean }} Node3d
 */
/** @typedef {{ readonly at: readonly [x: number, y: number, z: number], readonly text: string }} Label3d */
/** @typedef {{ [key: string]: unknown }} Json */

// The most a drawing may be, all its files together: bytes of a file and of its JSON, elements, entries of any other list,
// labels, texts of one element, vertices and indices counted as often as they are drawn, characters of a name and of a label,
// how far from the stack's corner a number may lie, how wide a point is, and how wide a line or a ring
export const MOST = Object.freeze({ file: 64 * 2 ** 20, json: 16 * 2 ** 20, nodes: 20000, entries: 60000, labels: 500, texts: 100, vertices: 1.5e6, indices: 6e6, name: 200, label: 200, reach: 1e6, size: 64, width: 16 });

const GLTF = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942, HEADER = 12, CHUNK = 8;
const MODES = /** @type {const} */ (["points", "lines", null, null, "triangles"]);
const FLOAT = 5126, SHORT = 5123, INT = 5125, VERTICES = 34962, INDICES = 34963;

// a refusal, and which part of the file it was over, for a test to tell one from another: no one is shown it
/** @param {Why} why @param {string} what @returns {Refusal & { what: string }} */
const over = (why, what) => Object.assign(refused(why), { what });
/** @param {unknown} ok @param {string} what @returns {asserts ok} */
function must(ok, what) { if (!ok) throw over(WHY.MALFORMED, what); }
/** @param {number} n @param {number} most @param {string} what */
function atMost(n, most, what) { if (n > most) throw over(WHY.LONG, what); }

// v as an object holding every key of needs, maybe some of may, and no other
/** @param {unknown} v @param {string} what @param {readonly string[]} needs @param {readonly string[]} [may] @returns {Json} */
function object(v, what, needs, may = []) {
  must(typeof v === "object" && v !== null && !Array.isArray(v), what);
  const keys = Object.keys(v);
  must(needs.every((k) => keys.includes(k)) && keys.every((k) => needs.includes(k) || may.includes(k)), what);
  return /** @type {Json} */ (v);
}
/** @param {unknown} v @param {string} what @param {number} [most] @returns {unknown[]} */
function list(v, what, most = MOST.entries) {
  must(Array.isArray(v), what);
  atMost(v.length, most, what);
  return v;
}
/** @param {unknown} v @param {number} from @param {number} to @returns {v is number} */
const whole = (v, from, to) => Number.isSafeInteger(v) && /** @type {number} */ (v) >= from && /** @type {number} */ (v) <= to;
/** @param {unknown} v @returns {v is number} */
const stroke = (v) => typeof v === "number" && v >= 0.5 && v <= MOST.width;
/** @param {unknown} v @returns {v is number} */
const share = (v) => typeof v === "number" && v >= 0 && v <= 1;
// the entry of a list that v names
/** @template T @param {readonly T[]} of @param {unknown} v @param {string} what @returns {T} */
function named(of, v, what) { must(whole(v, 0, of.length - 1), what); return of[v]; }
/** @param {unknown} v @param {number} most @param {string} what @returns {string} */
function text(v, most, what) { must(typeof v === "string" && v.length > 0 && v.length <= most, what); return v; }
/** @param {unknown} v @returns {Label3d} */
function placed(v) {
  const { at, text: said } = object(v, "labels", ["at", "text"]);
  must(Array.isArray(at) && at.length === 3 && at.every((n) => typeof n === "number" && Math.abs(n) <= MOST.reach), "labels");
  return { at: /** @type {[number, number, number]} */ ([...at]), text: text(said, MOST.label, "labels") };
}

const lengthOf = /** @type {() => number} */ (/** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength")).get);
// the file, a buffer of this very kind, which no one else can write to or grow
/** @param {unknown} v @returns {ArrayBuffer} */
function buffer(v) {
  let bytes = -1;
  try { bytes = lengthOf.call(v); } catch { /* not a buffer, or memory shared */ }
  must(bytes >= 0 && !(/** @type {{ resizable?: boolean }} */ (v).resizable), "file");
  atMost(bytes, MOST.file, "file");
  return /** @type {ArrayBuffer} */ (v);
}

// a file's JSON, and where its data starts and how long it is
/** @param {ArrayBuffer} file */
function halves(file) {
  const size = file.byteLength, view = new DataView(file), least = HEADER + 2 * CHUNK;
  must(size >= least && view.getUint32(0, true) === GLTF && view.getUint32(4, true) === 2 && view.getUint32(8, true) === size, "header");
  const length = view.getUint32(HEADER, true), bin = HEADER + CHUNK + length;
  must(length % 4 === 0 && length <= size - least && view.getUint32(HEADER + 4, true) === JSON_CHUNK, "chunks");
  atMost(length, MOST.json, "json");
  must(view.getUint32(bin, true) === size - bin - CHUNK && view.getUint32(bin + 4, true) === BIN_CHUNK, "chunks");
  /** @type {unknown} */
  let json;
  try { json = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(new Uint8Array(file, HEADER + CHUNK, length))); } catch { throw over(WHY.MALFORMED, "json"); }
  return { json, from: bin + CHUNK, bytes: size - bin - CHUNK };
}

// a drawing's elements together, within what the page can take
/** @param {Iterable<Node3d>} nodes */
export function fits(nodes) {
  let count = 0, vertices = 0, indices = 0, labels = 0;
  for (const n of nodes) {
    atMost(++count, MOST.nodes, "nodes");
    atMost(vertices += n.positions.length / 3, MOST.vertices, "vertices");
    atMost(indices += n.indices?.length ?? 0, MOST.indices, "indices");
    if (n.label !== null || n.labels) atMost(++labels, MOST.labels, "labels");
  }
}

// the numbers of a list each within reach, which one that is none is not
/** @param {Float32Array} values */
function within(values) { for (let k = 0; k < values.length; k++) if (!(Math.abs(values[k]) <= MOST.reach)) throw over(WHY.MALFORMED, "numbers"); }
/** @param {Float32Array} values */
function reaching(values) { for (let k = 0; k < values.length; k++) if (!(values[k] >= 0 && values[k] <= MOST.reach)) throw over(WHY.MALFORMED, "numbers"); }
/** @param {Float32Array} values */
function coloured(values) { for (let k = 0; k < values.length; k++) if (!(values[k] >= 0 && values[k] <= 1)) throw over(WHY.MALFORMED, "colours"); }
/** @param {Uint16Array | Uint32Array} values @param {number} vertices */
function pointing(values, vertices) { for (let k = 0; k < values.length; k++) if (values[k] >= vertices) throw over(WHY.MALFORMED, "indices"); }

/**
 * The elements of a study's file, in its order, or a refusal of the whole of it.
 * @param {unknown} given
 * @returns {Node3d[]}
 */
export function allowedGltf(given) {
  const file = buffer(given), { json, from, bytes } = halves(file);
  const top = object(json, "top", ["asset", "scene", "scenes", "nodes", "meshes", "materials", "accessors", "bufferViews", "buffers"]);
  must(object(top.asset, "asset", ["version"]).version === "2.0", "asset");

  const buffers = list(top.buffers, "buffers");
  must(buffers.length === 1 && object(buffers[0], "buffers", ["byteLength"]).byteLength === bytes, "buffers");
  const views = list(top.bufferViews, "views").map((v) => {
    const { buffer: of, byteOffset: at = 0, byteLength: length, target } = object(v, "views", ["buffer", "byteLength"], ["byteOffset", "target"]);
    must(of === 0 && whole(at, 0, bytes) && at % 4 === 0 && whole(length, 1, bytes - at) && (target === undefined || target === VERTICES || target === INDICES), "views");
    return { at, length };
  });
  const accessors = list(top.accessors, "accessors").map((v) => {
    const a = object(v, "accessors", ["bufferView", "componentType", "count", "type"], ["min", "max"]);
    const view = named(views, a.bufferView, "accessors"), places = a.componentType === FLOAT && a.type === "VEC3", radii = a.componentType === FLOAT && a.type === "SCALAR";
    must(places || radii || ((a.componentType === SHORT || a.componentType === INT) && a.type === "SCALAR"), "accessors");
    for (const k of ["min", "max"]) must(!(k in a) || (Array.isArray(a[k]) && a[k].length === (places ? 3 : 1) && a[k].every(Number.isFinite)), "accessors");
    const each = places ? 12 : a.componentType === SHORT ? 2 : 4, { count } = a;
    must(whole(count, 1, bytes) && count * each === view.length, "accessors");
    const at = from + view.at;
    return { count, places: places ? new Float32Array(file, at, count * 3) : null, radii: radii ? new Float32Array(file, at, count) : null, indices: places || radii ? null : new (a.componentType === INT ? Uint32Array : Uint16Array)(file, at, count) };
  });
  const materials = list(top.materials, "materials").map((v) => {
    const m = object(v, "materials", ["pbrMetallicRoughness"], ["alphaMode"]), blends = m.alphaMode === "BLEND";
    must(blends || !("alphaMode" in m) || m.alphaMode === "OPAQUE", "materials");
    const { baseColorFactor: c, metallicFactor = 0, roughnessFactor = 0 } = object(m.pbrMetallicRoughness, "materials", ["baseColorFactor"], ["metallicFactor", "roughnessFactor"]);
    must(Array.isArray(c) && c.length === 4 && c.every(share) && share(metallicFactor) && share(roughnessFactor), "materials");
    return { colour: /** @type {[number, number, number]} */ (c.slice(0, 3)), opacity: blends ? /** @type {number} */ (c[3]) : 1 };
  });
  const meshes = list(top.meshes, "meshes").map((v) => {
    const parts = list(object(v, "meshes", ["primitives"]).primitives, "meshes");
    must(parts.length === 1, "meshes");
    const said = /** @type {Json | null} */ (parts[0])?.mode, mode = whole(said, 0, 4) ? MODES[said] : null, solid = mode === "triangles";
    must(mode, "meshes");
    const p = object(parts[0], "meshes", ["mode", "attributes", "material", ...(solid ? ["indices"] : [])]);
    const attributes = object(p.attributes, "attributes", ["POSITION", ...(solid ? ["NORMAL"] : [])], ["COLOR_0", ...(solid ? [] : ["_RADIUS"])]), { POSITION, NORMAL, COLOR_0, _RADIUS } = attributes;
    const at = named(accessors, POSITION, "attributes"), normals = solid ? named(accessors, NORMAL, "attributes").places : null, indices = solid ? named(accessors, p.indices, "indices").indices : null;
    const colours = "COLOR_0" in attributes ? named(accessors, COLOR_0, "attributes").places : null, radii = "_RADIUS" in attributes ? named(accessors, _RADIUS, "attributes").radii : null;
    must(at.places && (!solid || normals) && (colours || !("COLOR_0" in attributes)) && (radii || !("_RADIUS" in attributes)), "attributes");
    must(!solid || indices, "indices");
    must((!normals || normals.length === at.places.length) && (!colours || colours.length === at.places.length) && (!radii || radii.length === at.count) && (!indices || indices.length % 3 === 0) && (mode !== "lines" || at.count % 2 === 0), "counts");
    return { mode, positions: at.places, normals, colours, radii, indices, ...named(materials, p.material, "meshes") };
  });

  const names = new Set(), drawn = new Set();
  const nodes = list(top.nodes, "nodes", MOST.nodes).map((v) => {
    const n = object(v, "nodes", ["mesh"], ["name", "extras"]), mesh = named(meshes, n.mesh, "nodes");
    const name = "name" in n ? text(n.name, MOST.name, "names") : null;
    must(name === null || !names.has(name), "names");
    names.add(name); drawn.add(mesh);
    const extras = "extras" in n ? object(n.extras, "extras", [], ["label", "labels", "size", "width", "ring", "pick"]) : {}, { size = null, width = null, ring = null } = extras;
    must(!("size" in extras) || (mesh.mode === "points" && typeof size === "number" && size >= 1 && size <= MOST.size), "sizes");
    must(!("width" in extras) || (mesh.mode === "lines" && stroke(width)), "sizes");
    must(!("ring" in extras) || (mesh.mode === "points" && stroke(ring)), "sizes");
    const labels = "labels" in extras ? list(extras.labels, "labels", MOST.texts).map(placed) : null;
    must(labels?.length !== 0 && !(labels && "label" in extras), "labels");
    must(!("pick" in extras) || extras.pick === false, "picks");
    return { name, ...mesh, label: "label" in extras ? text(extras.label, MOST.label, "labels") : null, labels, size: /** @type {number | null} */ (size), width: /** @type {number | null} */ (width), ring: /** @type {number | null} */ (ring), pick: !("pick" in extras) };
  });
  must(drawn.size === meshes.length, "nodes");
  const scenes = list(top.scenes, "scenes");
  must(top.scene === 0 && scenes.length === 1, "scenes");
  const shown = list(object(scenes[0], "scenes", ["nodes"]).nodes, "scenes");
  must(shown.length === nodes.length && new Set(shown).size === nodes.length && shown.every((k) => whole(k, 0, nodes.length - 1)), "scenes");

  fits(nodes);
  // each list is looked through once, however many draw it
  const seen = new Set();
  for (const { positions, normals, colours, radii, indices } of meshes) {
    for (const values of [positions, normals]) if (values && !seen.has(values)) { seen.add(values); within(values); }
    if (colours) coloured(colours);
    if (radii) reaching(radii);
    if (indices) pointing(indices, positions.length / 3);
  }
  return nodes;
}
