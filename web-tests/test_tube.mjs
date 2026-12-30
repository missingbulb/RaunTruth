// The frame's 3D helpers (web/sandbox/inside/tube.js, glb.js): a line with radii as a tube's mesh, and drawn elements as one binary
// glTF. Run under Node, no DOM: node web-tests/test_tube.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { tube } from "../web/sandbox/inside/tube.js";
import { glb } from "../web/sandbox/inside/glb.js";

const SIDES = 8;
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-4, `${what}: ${a}, not ${b}`);
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const vertex = (values, k) => [...values.subarray(3 * k, 3 * k + 3)];

// a ring round each point, each of its vertices as far from the point as the vessel is wide there, square to the line's
// way, with slices as far apart as said: a slice is two pixels here
const line = [[10, 10, 0], [20, 10, 1], [30, 14, 3], [34, 24, 3]], radii = [3, 2, 1, 0.5], DEPTH = 2;
const real = ([x, y, z]) => [x, y, z * DEPTH];
const t = tube(line, radii, { depth: DEPTH, sides: SIDES });
let rings = 0;
line.forEach((p, k) => {
  const c = real(p), ahead = real(line[Math.min(k + 1, line.length - 1)]), behind = real(line[Math.max(k - 1, 0)]), way = sub(ahead, behind);
  for (let s = 0; s < SIDES; s++) {
    const out = sub(real(vertex(t.positions, k * SIDES + s)), c);
    near(Math.hypot(...out), radii[k], `point ${k}'s ring, vertex ${s}: its distance from the line`);
    near(dot(out, way) / Math.hypot(...way), 0, `point ${k}'s ring, vertex ${s}: square to the line`);
    rings++;
  }
});
assert.equal(rings, line.length * SIDES);

// the surface is closed: each edge of a triangle is walked once each way, so no gap shows from any side
const edges = new Map();
for (let i = 0; i < t.indices.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
  const e = `${t.indices[i + a]}>${t.indices[i + b]}`;
  edges.set(e, (edges.get(e) ?? 0) + 1);
}
assert.equal(edges.size, t.indices.length, "no edge is walked twice the same way");
for (const e of edges.keys()) assert.ok(edges.has(e.split(">").reverse().join(">")), `edge ${e} has a triangle on its other side`);

// and it faces out: its volume, by the triangles' own winding, is that of the vessel and not less than nothing
const at = (k) => real(vertex(t.positions, k));
let volume = 0;
for (let i = 0; i < t.indices.length; i += 3) {
  const [a, b, c] = [0, 1, 2].map((k) => at(t.indices[i + k]));
  volume += dot(a, [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]]) / 6;
}
assert.ok(volume > 0, `the triangles face out: a volume of ${volume}`);

// a line that stands still or turns right back still has rings, none of it NaN; one point is no line
for (const odd of [[[1, 1, 1], [1, 1, 1], [5, 1, 1]], [[1, 1, 0], [5, 1, 0], [1, 1, 0]], [[1, 1, 0], [1, 1, 4]]])
  assert.ok(tube(odd, odd.map(() => 1)).positions.every(Number.isFinite), JSON.stringify(odd));
assert.throws(() => tube([[1, 1, 1]], [1]), /two points/);
assert.throws(() => tube(line, [1]), /radius for each point/);

// ---------- the binary glTF ----------
const file = glb([
  { id: "7", ...t, colour: "#ff8000", opacity: 0.5 },
  { id: "8", ...tube(line, radii), colour: "#ff8000", opacity: 0.5 },
  { id: "hair", lines: [[0, 0, 0], [1, 1, 1]], colour: "#ffffff" },
  { id: "dot", points: [[3, 4, 5]], colour: "#ffffff" },
]);
const view = new DataView(file), text = (from, n) => new TextDecoder().decode(new Uint8Array(file, from, n));
assert.equal(text(0, 4), "glTF");
assert.equal(view.getUint32(4, true), 2);
assert.equal(view.getUint32(8, true), file.byteLength, "the file says its own length");
const jsonLength = view.getUint32(12, true), json = JSON.parse(text(20, jsonLength)), bin = 20 + jsonLength + 8;
assert.equal(jsonLength % 4, 0);
assert.equal(view.getUint32(20 + jsonLength, true), file.byteLength - bin, "the rest is the one buffer");
assert.equal(json.buffers[0].byteLength, file.byteLength - bin);
assert.ok(!text(20, jsonLength).includes('"uri"'), "nothing outside the file is named");

// one node an element, under its id, of the kind it was given as
const primitive = (id) => json.meshes[json.nodes.find((n) => n.name === id).mesh].primitives[0];
assert.deepEqual(json.scenes[0].nodes.map((k) => json.nodes[k].name), ["7", "8", "hair", "dot"]);
assert.deepEqual(["7", "hair", "dot"].map((id) => primitive(id).mode), [4, 1, 0], "TRIANGLES, LINES, POINTS");
// what each accessor reads back is what went in
const read = (k, Type) => {
  const a = json.accessors[k], v = json.bufferViews[a.bufferView];
  return new Type(file.slice(bin + v.byteOffset, bin + v.byteOffset + v.byteLength));
};
assert.deepEqual(read(primitive("7").attributes.POSITION, Float32Array), t.positions);
assert.deepEqual([...read(primitive("7").indices, Uint16Array)], [...t.indices]);
assert.deepEqual([...read(primitive("dot").attributes.POSITION, Float32Array)], [3, 4, 5]);
const place = json.accessors[primitive("7").attributes.POSITION], xs = t.positions.filter((_, i) => i % 3 === 0);
assert.deepEqual([place.min[0], place.max[0]], [Math.min(...xs), Math.max(...xs)]);
// one material for the elements that look alike, its colour in the linear light glTF keeps
assert.equal(primitive("7").material, primitive("8").material);
const look = json.materials[primitive("7").material].pbrMetallicRoughness.baseColorFactor;
[1, 0.2159, 0, 0.5].forEach((v, i) => assert.ok(Math.abs(look[i] - v) < 1e-3, `colour part ${i}: ${look[i]}`));

// a small case whole, by its hash
const small = glb([{ id: "a", ...tube([[0, 0, 0], [4, 0, 0]], [1, 1], { sides: 4 }), colour: "#00ff00" }]);
assert.equal(crypto.createHash("sha256").update(new Uint8Array(small)).digest("hex").slice(0, 16), "74795e11bc1c8cbc");
console.log("ok");
