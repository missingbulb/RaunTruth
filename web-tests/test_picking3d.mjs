// Which element of a 3D drawing is under the pointer (req/shell/study/sandbox/picking, web/study/image/picking3d.js), on
// shapes whose places on the screen are worked out by hand. Run under Node, which has no page: node web-tests/test_picking3d.mjs
import assert from "node:assert/strict";
import { check } from "./checks.mjs";
import { LINE_REACH, POINT_REACH, pickedAt } from "../web/study/image/picking3d.js";

// seen from straight above with no perspective, a pixel of the stack a pixel of a view of 100 by 100, slice 0 nearest and
// slice 10 furthest; and with perspective, the eye 10 slices above slice 0
const W = 100, H = 100, flat = { matrix: [2 / W, 0, 0, 0, 0, -2 / H, 0, 0, 0, 0, .1, 0, -1, 1, -.5, 1], W, H, clip: null };
const inverse = (m) => {
  const a = Array.from({ length: 4 }, (_, r) => [...Array.from({ length: 4 }, (_, c) => m[4 * c + r]), ...Array.from({ length: 4 }, (_, c) => +(c === r))]);
  for (let c = 0; c < 4; c++) {
    const p = a.slice(c).reduce((best, _, k) => (Math.abs(a[c + k][c]) > Math.abs(a[best][c]) ? c + k : best), c); [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c]; a[c] = a[c].map((v) => v / d);
    for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r][c]; a[r] = a[r].map((v, k) => v - f * a[c][k]); }
  }
  return Array.from({ length: 16 }, (_, k) => a[k % 4][4 + (k >> 2)]);
};
const seen = (how) => ({ ...how, inverse: inverse(how.matrix) });
const above = seen(flat);
// x and y about the middle of the view, divided by how far off a slice is: w = z + 10
const deep = seen({ ...flat, matrix: [20 / W, 0, 0, 0, 0, -20 / H, 0, 0, 0, 0, 1.2, 1, -10, 10, -1, 10] });

const square = (name, x, y, half, z) => ({ name, pick: true, size: null, mode: "triangles", positions: new Float32Array([x - half, y - half, z, x + half, y - half, z, x + half, y + half, z, x - half, y + half, z]), indices: new Uint16Array([0, 1, 2, 0, 2, 3]) });
const line = (name, ...at) => ({ name, pick: true, size: null, mode: "lines", positions: new Float32Array(at.flat()), indices: null });
const point = (name, ...at) => ({ name, pick: true, size: null, mode: "points", positions: new Float32Array(at.flat()), indices: null });
const at = (nodes, x, y, how = above) => pickedAt([nodes], how, x, y);

const tests = {
  "a surface is met on it and not beside it, from either side"() {
    const s = square("s", 50, 50, 10, 5), back = { ...s, name: "back", indices: s.indices.slice().reverse() };
    for (const n of [s, back]) {
      for (const [x, y] of [[50, 50], [41, 59], [59, 41]]) assert.equal(at([n], x, y), n.name);
      for (const [x, y] of [[39, 50], [50, 61], [90, 90]]) assert.equal(at([n], x, y), null);
    }
    // half of it, the corner past its long side bare
    const half = { ...s, indices: new Uint16Array([0, 1, 2]) };
    assert.deepEqual([at([half], 55, 45), at([half], 45, 55)], ["s", null]);
  },
  "of what the ray meets, the nearest is picked, whatever its order in the drawing"() {
    const near = square("near", 50, 50, 10, 1), far = square("far", 50, 50, 20, 8);
    for (const nodes of [[near, far], [far, near]]) { assert.equal(at(nodes, 50, 50), "near"); assert.equal(at(nodes, 65, 50), "far"); }
    assert.equal(at([square("s", 50, 50, 10, 3), line("over", [20, 50, 2], [80, 50, 2])], 50, 50), "over");
    assert.equal(at([square("s", 50, 50, 10, 3), line("under", [20, 50, 4], [80, 50, 4])], 50, 50), "s");
  },
  "a thin line and a point are met within a few pixels"() {
    const l = line("l", [20, 30, 5], [80, 30, 5]), p = point("p", [50, 70, 5]);
    assert.equal(at([l], 50, 30 + LINE_REACH - .01), "l");
    assert.equal(at([l], 50, 30 + LINE_REACH + .01), null);
    assert.equal(at([l], 20 - LINE_REACH - .01, 30), null, "past its end");
    assert.equal(at([p], 50 + POINT_REACH - .01, 70), "p");
    assert.equal(at([p], 50 + POINT_REACH + .01, 70), null);
    // only the two ends of each pair are joined
    assert.equal(at([line("two", [10, 10, 5], [20, 10, 5], [60, 10, 5], [70, 10, 5])], 40, 10), null);
  },
  "a point is met before the surface it is drawn over, and the closest of several"() {
    const nodes = [square("s", 50, 50, 30, 1), point("a", [50, 50, 9]), point("b", [56, 50, 9])];
    assert.equal(at(nodes, 51, 50), "a"); assert.equal(at(nodes, 55, 50), "b"); assert.equal(at(nodes, 30, 30), "s");
  },
  "an element with no name is seen through"() {
    assert.equal(at([square(null, 50, 50, 20, 1), square("s", 50, 50, 10, 5)], 50, 50), "s");
    assert.equal(at([square(null, 50, 50, 20, 1), line(null, [40, 50, 1], [60, 50, 1]), point(null, [50, 50, 1])], 50, 50), null);
  },
  "an element not to be picked is seen through too, whatever its name"() {
    const not = (n) => ({ ...n, pick: false });
    assert.equal(at([not(square("area", 50, 50, 20, 1)), not(line("hatch", [40, 50, 1], [60, 50, 1])), not(point("dot", [50, 50, 1])), square("s", 50, 50, 10, 5)], 50, 50), "s");
  },
  "a point drawn wide is met all over"() {
    const wide = { ...point("wide", [50, 70, 5]), size: 40 };
    assert.equal(at([wide], 69.9, 70), "wide"); assert.equal(at([wide], 70.1, 70), null);
    // the nearer of two still, a small one over a wide one
    assert.equal(at([wide, point("small", [60, 70, 5])], 58, 70), "small");
  },
  "a layer drawn over another is met first, however deep"() {
    const over = [square("over", 50, 50, 10, 9)], under = [square("under", 50, 50, 20, 1)];
    assert.equal(pickedAt([over, under], above, 50, 50), "over");
    assert.equal(pickedAt([over, under], above, 65, 50), "under");
  },
  "what is cut away with the stack is not met, and what is left behind it is"() {
    const how = { ...above, clip: [40, 0, 60, 100] };
    assert.equal(at([square("s", 50, 50, 30, 5)], 50, 50, how), "s");
    assert.equal(at([square("s", 50, 50, 30, 5)], 30, 50, how), null);
    assert.equal(at([line("l", [0, 50, 5], [100, 50, 5])], 30, 50, how), null);
    assert.equal(at([point("p", [39, 50, 5])], 41, 50, how), null);
  },
  "in perspective a line's depth is its own where the pointer is, not halfway between its ends'"() {
    // from slice 0, seen at 40 px, to slice 10, seen at 65: at 55 px it is at slice 4.29, not 6
    const l = line("l", [40, 50, 0], [80, 50, 10]), wall = (z) => square("wall", 50, 50, 40, z);
    assert.equal(at([l], 55, 50, deep), "l");
    assert.equal(at([l, wall(4.1)], 55, 50, deep), "wall"); assert.equal(at([l, wall(4.5)], 55, 50, deep), "l");
  },
  "what is behind the eye is not met"() {
    const behind = -15;
    assert.equal(at([point("p", [50, 50, behind]), square("s", 50, 50, 10, behind), line("l", [45, 50, behind], [55, 50, behind])], 50, 50, deep), null);
    // a surface that passes the eye is met where it is in front of it
    const slope = { name: "slope", pick: true, mode: "triangles", positions: new Float32Array([0, 45, -30, 0, 55, -30, 100, 50, 20]), indices: new Uint16Array([0, 1, 2]) };
    assert.equal(at([slope], 60, 50, deep), "slope");
  },
};

for (const [name, fn] of Object.entries(tests)) { let wrong; try { fn(); } catch (e) { wrong = e.stack.split("\n").slice(0, 14); } check(!wrong, name, wrong); }
