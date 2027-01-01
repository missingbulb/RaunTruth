// A line with radii as a closed tube's mesh, in the stack's coordinates (x and y in pixels, z in slices): a ring of
// vertices round each point, as wide as the vessel is there, and at each end a tip one radius further on, which lies
// inside the tube that goes on from there, however sharply it turns. A tube is round in the stack as it is shown, so
// it is made for one spacing between slices.

/** @typedef {[x: number, y: number, z: number]} Point3 */
/** @typedef {{ positions: Float32Array, normals: Float32Array, indices: Uint16Array | Uint32Array }} Mesh */

/** @param {Point3} a @param {Point3} b @returns {Point3} */
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {Point3} a @param {Point3} b @returns {Point3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {Point3} a @param {Point3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {Point3} a @returns {Point3 | null} its direction; null for a point with none */
const unit = (a) => { const l = Math.hypot(...a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
/** @param {Point3} way @returns {Point3} a direction square to it */
const aside = (way) => /** @type {Point3} */ (unit(cross(way, Math.abs(way[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])));

// depth: how many pixels lie between two slices; radii in pixels; sides: how many vertices a ring has
/**
 * @param {readonly Point3[]} line
 * @param {readonly number[]} radii
 * @param {{ depth?: number, sides?: number }} [how]
 * @returns {Mesh}
 */
export function tube(line, radii, { depth = 1, sides = 8 } = {}) {
  if (line.length < 2) throw new RangeError("a tube needs two points or more");
  if (radii.length !== line.length) throw new RangeError("a tube needs a radius for each point");
  const at = line.map(/** @returns {Point3} */ ([x, y, z]) => [x, y, z * depth]), n = at.length, vertices = n * sides + 2;
  const positions = new Float32Array(3 * vertices), normals = new Float32Array(3 * vertices);
  /** @param {number} k @param {Point3} p @param {Point3} out */
  const put = (k, p, out) => {
    positions.set([p[0], p[1], p[2] / depth], 3 * k);
    // a normal as glTF keeps it, square to the surface in the file's own coordinates
    normals.set(/** @type {Point3} */ (unit([out[0], out[1], out[2] * depth])), 3 * k);
  };
  /** @type {Point3} */
  let way = [0, 0, 1], first = way, side = aside(way);
  at.forEach((p, k) => {
    // where the line stands still or turns right back, the way it was going
    way = unit(minus(at[Math.min(k + 1, n - 1)], at[Math.max(k - 1, 0)])) ?? way;
    if (!k) first = way;
    // the ring's first vertex carried along the line, so the tube does not twist
    const along = dot(side, way);
    side = unit([side[0] - along * way[0], side[1] - along * way[1], side[2] - along * way[2]]) ?? aside(way);
    const up = cross(way, side), r = radii[k];
    for (let s = 0; s < sides; s++) {
      const a = 2 * Math.PI * s / sides, c = Math.cos(a), d = Math.sin(a);
      /** @type {Point3} */
      const out = [c * side[0] + d * up[0], c * side[1] + d * up[1], c * side[2] + d * up[2]];
      put(k * sides + s, [p[0] + r * out[0], p[1] + r * out[1], p[2] + r * out[2]], out);
    }
  });
  const start = n * sides, end = start + 1, a = at[0], z = at[n - 1], ra = radii[0], rz = radii[n - 1];
  put(start, [a[0] - ra * first[0], a[1] - ra * first[1], a[2] - ra * first[2]], [-first[0], -first[1], -first[2]]);
  put(end, [z[0] + rz * way[0], z[1] + rz * way[1], z[2] + rz * way[2]], way);
  const indices = new (vertices > 65535 ? Uint32Array : Uint16Array)(6 * n * sides);
  let i = 0;
  for (let s = 0; s < sides; s++) {
    const t = (s + 1) % sides;
    indices.set([start, t, s], i); i += 3;
    for (let k = 0; k < n - 1; k++) {
      const [p, q, u, v] = [k * sides + s, k * sides + t, (k + 1) * sides + s, (k + 1) * sides + t];
      indices.set([p, q, u, q, v, u], i); i += 6;
    }
    indices.set([end, (n - 1) * sides + s, (n - 1) * sides + t], i); i += 3;
  }
  return { positions, normals, indices };
}
