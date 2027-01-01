// What of a study's 3D drawing the page takes (req/shell/study/sandbox/drawings/gltf, web/sandbox/gltf_allowed.js): what the
// sandbox's library writes, and nothing else. Each way a file can be other than that is one made here from a good file by
// one change, refused whole. Run under Node, which has no page: node web-tests/test_gltf_allowed.mjs
import assert from "node:assert/strict";
import { check } from "./checks.mjs";
import { glb } from "../web/sandbox/inside/glb.js";
import { tube } from "../web/sandbox/inside/tube.js";
import { MOST, allowedGltf, fits } from "../web/sandbox/gltf_allowed.js";
import { WHY } from "../web/sandbox/plain_data.js";

const TUBE = { id: "vessel", colour: "#ff8000", opacity: 0.5, label: "7 µm", ...tube([[0, 0, 0], [5, 0, 0], [10, 0, 1]], [1, 2, 3], { depth: 4, sides: 6 }) };
const LINE = { id: "line", colour: "#ffffff", lines: [[1, 2, 3], [4, 5, 6]] }, POINT = { id: "point", colour: "#0000ff", points: [[7, 8, 9]], size: 12, pick: false };
const RISING = { id: "rising", colour: "#ffffff", colours: ["#ff0000", "#0000ff"], lines: [[1, 2, 3], [4, 5, 6]] };
const good = () => glb([TUBE, LINE, POINT]), rising = () => glb([RISING]);

// a file's two halves, and a file of two halves, its lengths right unless said otherwise
const halves = (file) => {
  const view = new DataView(file), n = view.getUint32(12, true);
  return { json: JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, n))), bin: new Uint8Array(file.slice(28 + n)) };
};
const filed = (json, bin, { pad = 0x20 } = {}) => {
  const text = json instanceof Uint8Array ? json : new TextEncoder().encode(typeof json === "string" ? json : JSON.stringify(json)), n = (text.length + 3) & ~3;
  const out = new Uint8Array(28 + n + bin.length), view = new DataView(out.buffer);
  [[0, 0x46546c67], [4, 2], [8, out.length], [12, n], [16, 0x4e4f534a], [20 + n, bin.length], [24 + n, 0x004e4942]].forEach(([at, v]) => view.setUint32(at, v, true));
  out.fill(pad, 20, 20 + n); out.set(text, 20); out.set(bin, 28 + n);
  return out.buffer;
};
const changed = (change) => { const { json, bin } = halves(good()), out = change(json, bin); return filed(out?.json ?? json, out?.bin ?? bin); };
const word = (at, v) => { const f = good(); new DataView(f).setUint32(at, v, true); return f; };
const why = (file) => { try { allowedGltf(file); } catch (e) { return [e.why, e.what]; } return "taken"; };
const refusedAs = (what, file, name) => assert.deepEqual(why(file), [WHY.MALFORMED, what], name);
const longAs = (what, file, name) => assert.deepEqual(why(file), [WHY.LONG, what], name);

const tests = {
  "what the sandbox's library writes is taken, each element as it was sent"() {
    const [vessel, line, point] = allowedGltf(good());
    assert.deepEqual([vessel.name, vessel.mode, vessel.opacity, vessel.label], ["vessel", "triangles", 0.5, "7 µm"]);
    assert.deepEqual(vessel.positions, TUBE.positions);
    assert.deepEqual(vessel.normals, TUBE.normals);
    assert.deepEqual([...vessel.indices], [...TUBE.indices]);
    assert.deepEqual(vessel.colour.map((v) => Math.round(v * 1e4) / 1e4), [1, 0.2159, 0]);
    assert.deepEqual([line.name, line.mode, [...line.positions], line.indices, line.normals, line.label], ["line", "lines", [1, 2, 3, 4, 5, 6], null, null, null]);
    assert.deepEqual([point.name, point.mode, [...point.positions], point.opacity], ["point", "points", [7, 8, 9], 1]);
    assert.deepEqual([vessel, line, point].map((n) => [n.pick, n.size, n.colours]), [[true, null, null], [true, null, null], [false, 12, null]]);
  },
  "a colour for each point is taken, each from 0 to 1 and one for every point"() {
    assert.deepEqual([...allowedGltf(rising())[0].colours], [1, 0, 0, 0, 0, 1]);
    const { json, bin } = halves(rising()), at = json.bufferViews[1].byteOffset;
    const put = (v) => { const b = bin.slice(); new DataView(b.buffer).setFloat32(at + 4, v, true); return filed(json, b); };
    for (const v of [-0.01, 1.01, NaN, Infinity]) refusedAs("colours", put(v), `a colour of ${v}`);
    const two = halves(glb([RISING, { ...RISING, id: "longer", lines: [...RISING.lines, ...RISING.lines], colours: Array(4).fill("#ffffff") }]));
    two.json.meshes[0].primitives[0].attributes.COLOR_0 = two.json.meshes[1].primitives[0].attributes.COLOR_0;
    refusedAs("counts", filed(two.json, two.bin), "more colours than points");
    for (const v of [-1, 99, "1", null]) { const j = structuredClone(json); j.meshes[0].primitives[0].attributes.COLOR_0 = v; refusedAs("attributes", filed(j, bin), `colours ${v}`); }
    refusedAs("attributes", changed((j) => { j.meshes[0].primitives[0].attributes.COLOR_0 = 2; }), "indices as colours");
  },
  "a point's size is a number of screen pixels within reason, and only a point has one; not to be picked is said by false"() {
    const extras = (k, v) => changed((j) => { j.nodes[k].extras = v; });
    for (const size of [0, 0.99, 64.1, -1, "7", null, [7]]) refusedAs("sizes", extras(2, { size }), `size ${size}`);
    for (const size of [1, 7.5, 64]) assert.equal(allowedGltf(extras(2, { size }))[2].size, size);
    for (const k of [0, 1]) refusedAs("sizes", extras(k, { size: 7 }), "a size of no point");
    for (const pick of [true, 0, null, "false"]) refusedAs("picks", extras(1, { pick }), `pick ${pick}`);
  },
  "a line may say how wide it is drawn, a point how wide its ring, and both the radius of what they stand for at each point"() {
    const WIDE = { id: "wide", colour: "#ffffff", lines: [[1, 2, 3], [4, 5, 6]], width: 1.5, radii: [2, 3] }, RING = { id: "ring", colour: "#ffffff", points: [[7, 8, 9]], size: 9, ring: 1.2, radii: [4] };
    const file = () => glb([WIDE, RING]), [wide, ring] = allowedGltf(file());
    assert.deepEqual([wide.width, [...wide.radii], wide.ring, ring.width, [...ring.radii], ring.ring, ring.size], [1.5, [2, 3], null, null, [4], 1.2, 9]);
    assert.deepEqual(allowedGltf(good()).map((n) => [n.width, n.ring, n.radii]), Array(3).fill([null, null, null]));
    const with_ = (change) => { const { json, bin } = halves(file()); change(json); return filed(json, bin); };
    for (const v of [0, 0.4, 17, "1", null]) { refusedAs("sizes", with_((j) => { j.nodes[0].extras.width = v; }), `width ${v}`); refusedAs("sizes", with_((j) => { j.nodes[1].extras.ring = v; }), `ring ${v}`); }
    refusedAs("sizes", with_((j) => { j.nodes[1].extras.width = 1; }), "a point's width"); refusedAs("sizes", with_((j) => { j.nodes[0].extras.ring = 1; }), "a line's ring");
    const radius = (v) => { const { json, bin } = halves(file()), b = bin.slice(); new DataView(b.buffer).setFloat32(json.bufferViews[json.accessors[json.meshes[0].primitives[0].attributes._RADIUS].bufferView].byteOffset, v, true); return filed(json, b); };
    for (const v of [-1, NaN, Infinity, 1e7]) refusedAs("numbers", radius(v), `a radius of ${v}`);
    refusedAs("counts", with_((j) => { j.meshes[0].primitives[0].attributes._RADIUS = j.meshes[1].primitives[0].attributes._RADIUS; }), "fewer radii than points");
    for (const v of [0, 99, null]) refusedAs("attributes", with_((j) => { j.meshes[0].primitives[0].attributes._RADIUS = v; }), `radii ${v}`);
    refusedAs("attributes", changed((j) => { j.meshes[0].primitives[0].attributes._RADIUS = 0; }), "radii of a surface");
  },
  "an element's texts may be several, each at a place of its own"() {
    const labels = [{ at: [1, 2, 3], text: "3 µm" }, { at: [4, 5, 6], text: "4 µm" }], extras = (v) => changed((j) => { j.nodes[1].extras = { labels: v }; });
    assert.deepEqual(allowedGltf(glb([{ ...LINE, labels }]))[0].labels, labels);
    assert.equal(allowedGltf(good())[0].labels, null);
    for (const v of [null, {}, [], [{ at: [1, 2], text: "a" }], [{ at: [1, 2, NaN], text: "a" }], [{ at: [1, 2, 1e7], text: "a" }], [{ at: [1, 2, 3], text: "" }], [{ at: [1, 2, 3], text: 1 }], [{ at: [1, 2, 3], text: "a", href: "" }]]) refusedAs("labels", extras(v), JSON.stringify(v));
    longAs("labels", extras(Array(101).fill(labels[0])), "too many");
  },
  "an empty drawing is one, and so is an element with no name"() {
    assert.deepEqual(allowedGltf(glb([])), []);
    assert.equal(allowedGltf(changed((j) => { delete j.nodes[0].name; }))[0].name, null);
  },
  "indices of four bytes are taken as those of two are"() {
    const [a] = allowedGltf(glb([{ ...TUBE, indices: new Uint32Array(TUBE.indices) }]));
    assert.deepEqual([...a.indices], [...TUBE.indices]);
  },
  "only a buffer is a file, and only one that stays as it is"() {
    for (const [name, v] of Object.entries({ nothing: undefined, null: null, text: "glTF", list: [1], bytes: new Uint8Array(good()), object: { byteLength: 64 } })) refusedAs("file", v, name);
    refusedAs("file", new SharedArrayBuffer(64), "memory shared with the study");
    refusedAs("file", new ArrayBuffer(64, { maxByteLength: 128 }), "a buffer that grows");
    refusedAs("file", Object.setPrototypeOf({}, ArrayBuffer.prototype), "an object made to look like one");
    refusedAs("header", new ArrayBuffer(0), "no bytes");
    refusedAs("header", good().slice(0, 27), "too short for its headers");
  },
  "a header that is not binary glTF 2.0's, of this very length, is refused"() {
    refusedAs("header", word(0, 0x46546c68), "another magic");
    for (const v of [0, 1, 3]) refusedAs("header", word(4, v), `version ${v}`);
    const size = good().byteLength;
    for (const v of [size - 1, size + 1, 0, 0xffffffff]) refusedAs("header", word(8, v), `length ${v} of ${size}`);
  },
  "it holds its JSON and then its data, and no third part"() {
    const size = good().byteLength, n = new DataView(good()).getUint32(12, true);
    refusedAs("chunks", word(16, 0x004e4942), "data where the JSON goes");
    refusedAs("chunks", word(24 + n, 0x4e4f534a), "JSON where the data goes");
    for (const v of [n + 4, n - 4, n + 1, size, 0xffffffff, 0]) refusedAs("chunks", word(12, v), `a JSON of ${v} bytes, not ${n}`);
    for (const d of [-4, 4, 0xffffffff - size]) refusedAs("chunks", word(20 + n, size - 28 - n + d), `data ${d} bytes off`);
    // a JSON of a length no data can start after, all else about it right
    const { json, bin } = halves(good()), text = new TextEncoder().encode(JSON.stringify(json).padEnd(n + 1)), odd = new Uint8Array(28 + text.length + bin.length), view = new DataView(odd.buffer);
    [[0, 0x46546c67], [4, 2], [8, odd.length], [12, text.length], [16, 0x4e4f534a], [20 + text.length, bin.length], [24 + text.length, 0x004e4942]].forEach(([at, v]) => view.setUint32(at, v, true));
    odd.set(text, 20); odd.set(bin, 28 + text.length);
    assert.ok(text.length % 4, "an odd length"); refusedAs("chunks", odd.buffer, "data off its numbers' edge");
    const more = new Uint8Array(size + 8); more.set(new Uint8Array(good())); new DataView(more.buffer).setUint32(8, size + 8, true);
    refusedAs("chunks", more.buffer, "a third part");
  },
  "text that is not JSON, or not UTF-8, is refused"() {
    const { bin } = halves(good());
    for (const text of [" ", "{", "[1,]", "{}x", "NaN", "\u0000", "[".repeat(200000)]) refusedAs("json", filed(text, bin), text.slice(0, 9));
    refusedAs("json", filed(new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d]), bin), "a byte no UTF-8 has");
    for (const text of ["null", "1", "[]", '"text"']) refusedAs("top", filed(text, bin), text);
  },
  "a key not looked for is refused wherever it stands, and one missing too"() {
    // every object a good file has, by its path, and the keys it cannot do without
    const places = { top: ["asset", "scene", "scenes", "nodes", "meshes", "materials", "accessors", "bufferViews", "buffers"], asset: ["version"], "scenes.0": ["nodes"], "nodes.0": ["mesh"], "nodes.0.extras": [],
      "meshes.0": ["primitives"], "meshes.0.primitives.0": ["mode", "attributes", "indices", "material"], "meshes.0.primitives.0.attributes": ["POSITION", "NORMAL"],
      "materials.0": ["pbrMetallicRoughness"], "materials.0.pbrMetallicRoughness": ["baseColorFactor"], "accessors.0": ["bufferView", "componentType", "count", "type"],
      "bufferViews.0": ["buffer", "byteLength"], "buffers.0": ["byteLength"] };
    const at = (j, place) => (place === "top" ? j : place.split(".").reduce((o, k) => o[k], j));
    // what glTF has and a drawing may not, each where glTF has it: what would name an address, move an element or hold more than its shape
    const barred = { top: ["extensionsUsed", "extensionsRequired", "extensions", "images", "textures", "samplers", "cameras", "skins", "animations", "extras"], asset: ["copyright", "generator", "minVersion", "extras"],
      "scenes.0": ["name", "extras"], "nodes.0": ["camera", "children", "skin", "matrix", "rotation", "scale", "translation", "weights", "extensions"], "nodes.0.extras": ["href"], "meshes.0": ["weights", "name", "extras"],
      "meshes.0.primitives.0": ["targets", "extensions"], "meshes.0.primitives.0.attributes": ["TEXCOORD_0", "COLOR_1", "JOINTS_0", "WEIGHTS_0", "TANGENT"],
      "materials.0": ["normalTexture", "emissiveTexture", "emissiveFactor", "alphaCutoff", "doubleSided", "extensions"], "materials.0.pbrMetallicRoughness": ["baseColorTexture", "metallicRoughnessTexture"],
      "accessors.0": ["sparse", "normalized", "byteOffset", "name"], "bufferViews.0": ["byteStride", "name"], "buffers.0": ["uri", "name"] };
    let cases = 0;
    for (const [place, needs] of Object.entries(places)) {
      for (const key of [...barred[place], "__proto__", "constructor", "toString"]) {
        const file = changed((j) => { Object.defineProperty(at(j, place), key, { value: 0, enumerable: true }); });
        assert.equal(why(file)[0], WHY.MALFORMED, `${place} holding ${key}`); cases++;
      }
      for (const key of needs) { assert.equal(why(changed((j) => { delete at(j, place)[key]; }))[0], WHY.MALFORMED, `${place} without ${key}`); cases++; }
      if (place !== "top") for (const v of [null, 1, "x", []]) {
        const last = place.split(".").at(-1), under = place.split(".").slice(0, -1).join(".") || "top";
        assert.equal(why(changed((j) => { at(j, under)[last] = v; }))[0], WHY.MALFORMED, `${place} as ${JSON.stringify(v)}`); cases++;
      }
    }
    assert.ok(cases > 150, `${cases} cases`);
  },
  "every list is a list, and every number that names an entry names one"() {
    const lists = { scenes: "scenes", nodes: "nodes", meshes: "meshes", materials: "materials", accessors: "accessors", bufferViews: "views", buffers: "buffers" };
    for (const [list, what] of Object.entries(lists)) for (const v of [null, {}, "a", 3, { length: 3, 0: {} }]) refusedAs(what, changed((j) => { j[list] = v; }), `${list} as ${JSON.stringify(v)}`);
    const bad = [-1, 99, 0.5, "0", null, true, [0]];
    const names = { mesh: ["nodes", (j, v) => { j.nodes[0].mesh = v; }], material: ["meshes", (j, v) => { j.meshes[0].primitives[0].material = v; }], view: ["accessors", (j, v) => { j.accessors[0].bufferView = v; }],
      place: ["attributes", (j, v) => { j.meshes[0].primitives[0].attributes.POSITION = v; }], normal: ["attributes", (j, v) => { j.meshes[0].primitives[0].attributes.NORMAL = v; }],
      index: ["indices", (j, v) => { j.meshes[0].primitives[0].indices = v; }], shown: ["scenes", (j, v) => { j.scenes[0].nodes[0] = v; }] };
    for (const [name, [what, set]] of Object.entries(names)) for (const v of bad) refusedAs(what, changed((j) => { set(j, v); }), `${name} ${JSON.stringify(v)}`);
    refusedAs("buffers", changed((j) => { j.buffers.push({ byteLength: 4 }); }), "two buffers");
    refusedAs("views", changed((j) => { j.bufferViews[0].buffer = 1; }), "a view of another buffer");
  },
  "one scene shows every element, once each"() {
    refusedAs("scenes", changed((j) => { j.scene = 1; }), "another scene");
    refusedAs("scenes", changed((j) => { j.scenes.push({ nodes: [] }); }), "two scenes");
    refusedAs("scenes", changed((j) => { j.scenes[0].nodes.pop(); }), "an element left out");
    refusedAs("scenes", changed((j) => { j.scenes[0].nodes[1] = 0; }), "an element twice");
    refusedAs("scenes", changed((j) => { j.scenes[0].nodes.push(0); }), "every element, and one again");
    // what no element draws is not counted as drawn, and could cost the page as much to look through
    refusedAs("nodes", changed((j) => { j.nodes[1].mesh = 0; }), "a shape no element has");
    refusedAs("asset", changed((j) => { j.asset.version = "2.1"; }), "a later glTF");
  },
  "a name is a short text no other element has, and a label a short text"() {
    refusedAs("names", changed((j) => { j.nodes[1].name = "vessel"; }), "a name twice");
    for (const v of ["", 3, null, "n".repeat(MOST.name + 1)]) refusedAs("names", changed((j) => { j.nodes[0].name = v; }), "a name");
    for (const v of ["", 3, null, "l".repeat(MOST.label + 1)]) refusedAs("labels", changed((j) => { j.nodes[0].extras.label = v; }), "a label");
    const longest = changed((j) => { j.nodes[0].name = "n".repeat(MOST.name); j.nodes[0].extras.label = "l".repeat(MOST.label); j.nodes[1].name = "__proto__"; });
    assert.deepEqual(allowedGltf(longest).map((n) => n.name.length), [MOST.name, 9, 5]);
  },
  "an element is triangles with normals and indices, or lines or points with neither"() {
    const [mesh, line] = [0, 1].map((k) => (j) => j.meshes[k].primitives[0]);
    for (const mode of [2, 3, 5, 6, -1, "4", null, "length", "map", [4]]) refusedAs("meshes", changed((j) => { mesh(j).mode = mode; }), `mode ${mode}`);
    for (const mode of [2, 3]) refusedAs("meshes", changed((j) => { line(j).mode = mode; }), `lines joined, mode ${mode}`);
    for (const mode of [0, 1]) refusedAs("meshes", changed((j) => { mesh(j).mode = mode; }), `a mesh said to be of mode ${mode}`);
    refusedAs("meshes", changed((j) => { line(j).mode = 4; }), "lines said to be triangles");
    refusedAs("meshes", changed((j) => { line(j).indices = 2; }), "lines by index");
    refusedAs("meshes", changed((j) => { j.meshes[0].primitives.push(mesh(j)); }), "two parts in one element");
    refusedAs("meshes", changed((j) => { j.meshes[0].primitives = []; }), "no part");
    refusedAs("counts", changed((j) => { mesh(j).attributes.NORMAL = line(j).attributes.POSITION; }), "fewer normals than places");
    refusedAs("counts", changed((j) => { j.accessors[mesh(j).indices].count -= 1; j.bufferViews[j.accessors[mesh(j).indices].bufferView].byteLength -= 2; }), "half a triangle");
    refusedAs("counts", changed((j) => { line(j).attributes.POSITION = j.meshes[2].primitives[0].attributes.POSITION; }), "half a line");
    refusedAs("indices", changed((j) => { mesh(j).indices = 0; }), "places as indices");
    for (const key of ["POSITION", "NORMAL"]) refusedAs("attributes", changed((j) => { mesh(j).attributes[key] = 2; }), `indices as ${key}`);
  },
  "a material is a colour from 0 to 1 and how opaque, by blending alone"() {
    const look = (j) => j.materials[0].pbrMetallicRoughness;
    for (const v of [[1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1.01], [-0.01, 1, 1, 1], [null, 1, 1, 1], ["1", 1, 1, 1], {}, { length: 4 }]) refusedAs("materials", changed((j) => { look(j).baseColorFactor = v; }), JSON.stringify(v));
    for (const key of ["metallicFactor", "roughnessFactor"]) for (const v of [-1, 2, "0", null]) refusedAs("materials", changed((j) => { look(j)[key] = v; }), `${key} ${v}`);
    for (const v of ["MASK", "blend", null, 1]) refusedAs("materials", changed((j) => { j.materials[0].alphaMode = v; }), `alphaMode ${v}`);
    assert.equal(allowedGltf(changed((j) => { j.materials[0].alphaMode = "OPAQUE"; }))[0].opacity, 1, "as glTF has it, opaque whatever its colour's fourth says");
    assert.equal(allowedGltf(changed((j) => { look(j).baseColorFactor[3] = 0; }))[0].opacity, 0, "a clear one is taken: it can be picked");
  },
  "an accessor is of a shape a drawing has, with its bounds only for show"() {
    const a = (j) => j.accessors[0];
    for (const v of [5120, 5121, 5122, 5124, 0, "5126", null]) assert.equal(why(changed((j) => { a(j).componentType = v; }))[0], WHY.MALFORMED, `component ${v}`);
    for (const v of ["VEC2", "VEC4", "MAT4", "SCALAR", "", null]) assert.equal(why(changed((j) => { a(j).type = v; }))[0], WHY.MALFORMED, `type ${v}`);
    for (const v of [0, -1, 1.5, "12", null, 2 ** 53]) refusedAs("accessors", changed((j) => { a(j).count = v; }), `count ${v}`);
    for (const v of [[0, 0], [0, 0, null], "abc", [0, 0, "0"]]) for (const key of ["min", "max"]) refusedAs("accessors", changed((j) => { a(j)[key] = v; }), `${key} ${JSON.stringify(v)}`);
    // the indices' own list, its length right for what it is said to be
    const last = (j) => j.accessors[2];
    for (const v of ["VEC2", "VEC3"]) refusedAs("accessors", changed((j) => { last(j).type = v; }), `indices as ${v}`);
    for (const v of [5120, 5122, 5131]) refusedAs("accessors", changed((j) => { last(j).componentType = v; }), `indices of component ${v}`);
    refusedAs("accessors", changed((j) => { last(j).count = 1.5; j.bufferViews[2].byteLength = 3; }), "an index and a half");
    // bounds that lie change nothing: no one reads them
    assert.deepEqual(allowedGltf(changed((j) => { a(j).min = [9, 9, 9]; }))[0].positions, TUBE.positions);
  },
  "a view lies within the data, on its numbers' edge, and holds its accessor to the byte"() {
    const v = (j) => j.bufferViews[0], last = (j) => j.bufferViews.at(-1);
    for (const at of [-4, 0.5, "0", null, 2 ** 53]) refusedAs("views", changed((j) => { v(j).byteOffset = at; }), `offset ${at}`);
    for (const n of [0, -4, 1.5, "8", null]) refusedAs("views", changed((j) => { v(j).byteLength = n; }), `length ${n}`);
    refusedAs("views", changed((j) => { last(j).byteOffset += 4; }), "one that ends after the data");
    refusedAs("views", changed((j) => { v(j).byteOffset = 2; }), "between two numbers");
    for (const t of [0, 1, 34964, "34962", null]) refusedAs("views", changed((j) => { v(j).target = t; }), `target ${t}`);
    for (const d of [-12, 12]) refusedAs("accessors", changed((j) => { j.accessors[0].count += d / 12; }), `${d} bytes off its view`);
    assert.deepEqual(allowedGltf(changed((j) => { delete v(j).byteOffset; delete v(j).target; }))[0].positions, TUBE.positions, "from the start where no place is said");
    for (const d of [-4, 4, -1, 0.5]) refusedAs("buffers", changed((j) => { j.buffers[0].byteLength += d; }), `a buffer said ${d} bytes off`);
  },
  "a number that is none, or out of any stack's reach, is refused"() {
    const put = (view, k, v) => changed((j, bin) => { new DataView(bin.buffer, bin.byteOffset).setFloat32(j.bufferViews[view].byteOffset + 4 * k, v, true); });
    for (const v of [NaN, Infinity, -Infinity, MOST.reach * 1.01, -MOST.reach * 1.01, 3e38]) for (const view of [0, 1, 3]) refusedAs("numbers", put(view, 2, v), `${v} in view ${view}`);
    assert.equal(allowedGltf(put(0, 2, MOST.reach))[0].positions[2], MOST.reach);
    // the last number of a list is looked at as the first is
    refusedAs("numbers", put(0, TUBE.positions.length - 1, NaN), "the last");
  },
  "an index past the last vertex is refused, and the last one taken"() {
    const vertices = TUBE.positions.length / 3;
    const index = (v, k = TUBE.indices.length - 1) => changed((j, bin) => { new DataView(bin.buffer, bin.byteOffset).setUint16(j.bufferViews[2].byteOffset + 2 * k, v, true); });
    refusedAs("indices", index(vertices), "one past");
    refusedAs("indices", index(65535, 0), "far past, the first");
    assert.equal(allowedGltf(index(vertices - 1))[0].indices.at(-1), vertices - 1);
  },
  "a file, its JSON, its elements and its labels are each as many as the page can take"() {
    longAs("file", new ArrayBuffer(MOST.file + 1), "one byte over");
    assert.equal(why(new ArrayBuffer(MOST.file))[1], "header", "as large as may be, and then read");
    const { json, bin } = halves(good()), text = JSON.stringify(json).replaceAll("µ", "u");
    assert.equal(allowedGltf(filed(text.padEnd(MOST.json), bin)).length, 3);
    longAs("json", filed(text.padEnd(MOST.json + 4), bin), "a longer JSON");
    const many = (n, more = {}) => { const { json: j, bin: b } = halves(glb([LINE])); j.nodes = Array.from({ length: n }, () => ({ mesh: 0, ...more })); j.scenes[0].nodes = j.nodes.map((_, k) => k); return filed(j, b); };
    assert.equal(allowedGltf(many(MOST.nodes)).length, MOST.nodes);
    longAs("nodes", many(MOST.nodes + 1), "an element more");
    assert.equal(allowedGltf(many(MOST.labels, { extras: { label: "a" } })).length, MOST.labels);
    longAs("labels", many(MOST.labels + 1, { extras: { label: "a" } }), "a label more");
    for (const list of ["meshes", "materials", "accessors", "bufferViews"]) longAs({ bufferViews: "views" }[list] ?? list, changed((j) => { j[list] = Array(MOST.entries + 1).fill(j[list][0]); }), list);
  },
  "vertices and indices are counted as often as they are drawn, so a small file cannot ask for a huge drawing"() {
    const n = 30000, each = { colour: "#ffffff", positions: new Float32Array(3 * n), normals: new Float32Array(3 * n), indices: new Uint16Array(3 * n) };
    const shared = (uses, e) => { const { json: j, bin } = halves(glb([e])); j.nodes = Array.from({ length: uses }, () => ({ mesh: 0 })); j.scenes[0].nodes = j.nodes.map((_, k) => k); return filed(j, bin); };
    const most = Math.floor(MOST.vertices / n);
    assert.equal(allowedGltf(shared(most, each)).length, most);
    longAs("vertices", shared(most + 1, each), "places used again");
    const flat = { ...each, positions: new Float32Array(9), normals: new Float32Array(9) }, times = Math.floor(MOST.indices / (3 * n));
    assert.equal(allowedGltf(shared(times, flat)).length, times);
    longAs("indices", shared(times + 1, flat), "indices used again");
  },
  "a drawing changed bit by bit is held to the same counts"() {
    const node = (vertices, indices = 0) => ({ name: null, mode: "points", positions: { length: 3 * vertices }, normals: null, indices: { length: indices }, colours: null, colour: [1, 1, 1], opacity: 1, label: null });
    fits([node(MOST.vertices, MOST.indices)]);
    for (const [what, nodes] of [["vertices", [node(MOST.vertices), node(1)]], ["indices", [node(1, MOST.indices), node(1, 1)]], ["nodes", Array(MOST.nodes + 1).fill(node(1))], ["labels", Array(MOST.labels + 1).fill({ ...node(1), label: "a" })]])
      assert.throws(() => fits(nodes), (e) => e.why === WHY.LONG && e.what === what, what);
  },
  "a file broken at any byte is refused in the page's own words, or is a drawing of sound numbers"() {
    // the same bytes each run: a file with one to four of its bytes changed, by a small sequence of its own
    let seed = 7; const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
    let taken = 0, refused = 0;
    for (let k = 0; k < 20000; k++) {
      const file = new Uint8Array(good());
      for (let c = 0; c <= next(4); c++) file[next(4) ? next(file.length) : next(1400)] = next(3) ? next(256) : 0x30 + next(10);
      let nodes; try { nodes = allowedGltf(file.buffer); } catch (e) { assert.ok(Object.values(WHY).includes(e.why), `file ${k}: ${e.stack}`); refused++; continue; }
      taken++;
      for (const n of nodes) {
        assert.ok(n.positions.every((v) => Math.abs(v) <= MOST.reach) && (n.indices ?? []).every((i) => i < n.positions.length / 3), `file ${k}`);
        assert.ok([...n.colour, n.opacity].every((v) => v >= 0 && v <= 1), `file ${k}`);
      }
    }
    assert.ok(taken > 500 && refused > 5000, `${taken} taken, ${refused} refused`);
  },
};

for (const [name, fn] of Object.entries(tests)) { let wrong; try { fn(); } catch (e) { wrong = e.stack.split("\n").slice(0, 14); } check(!wrong, name, wrong); }
