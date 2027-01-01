// Lines and points of a study's 3D drawing by how wide they are on the screen, which WebGL's own lines are not: a line is
// a ribbon facing the eye, its ends round, and a point a disc or a ring. A line that says how far what it stands for
// reaches is drawn by how wide that is on the screen (req/shell/study/sandbox/drawings/gltf): thin, the line alone; wider,
// the outline of all such lines together, so that their walls merge where they meet, with the line fainter in it; wider
// still, rings along it too.
/** @import { Node3d } from "../../sandbox/gltf_allowed.js" */
/** @import { Material, Shader } from "./three_types.d.ts" */
/** @import { Three as Library } from "./three_library.js" */

// how far a line reaches on the screen, in pixels, from which it is outlined and from which it has rings, by its middle one
export const OUTLINE_PX = 2, RINGS_PX = 6;
// the outline's width; how strong the line and the rings are beside it; a line's width where none is said, and in an outline
const WALL_PX = 1, INNER = 0.45, RINGS = 0.5, WIDTH_PX = 1;
// the rings are this share of their radius apart, or more
const APART = 0.6;
// a ribbon's two ends, half a circle of corners each, and the triangles between them; the two of them along its sides are
// all there is to see of one no wider than THIN_PX
const THIN_PX = 1.5;
// how many sides half a circle has: where a line goes on, and at the end of one that says how far it reaches
const JOINT = 4, END = 12;
/** @param {number} first @param {number} last how many sides each end has */
const ribbonOf = (first, last) => {
  const half = (/** @type {number} */ steps) => Array.from({ length: steps + 1 }, (_, k) => (k / steps - 0.5) * Math.PI).map((a) => [Math.cos(a), Math.sin(a)]);
  const fan = (/** @type {number} */ from, /** @type {number} */ steps) => Array.from({ length: steps - 1 }, (_, k) => [from, from + k + 1, from + k + 2]).flat();
  const at = first + 1, corners = at + last + 1, sides = [at - 1, 0, at, 0, at, corners - 1];
  return { turns: [half(first), half(last)], corners, sides, faces: [...fan(0, first), ...fan(at, last), ...sides] };
};
const INSIDE_IT = ribbonOf(JOINT, JOINT), FIRST = ribbonOf(END, JOINT), LAST = ribbonOf(JOINT, END), LONE = ribbonOf(END, END);
const pieces = (/** @type {Node3d} */ n) => n.positions.length / 6;
/** @param {Node3d} n @param {number} piece */
function shapeOf(n, piece) {
  const first = piece === 0, last = piece === pieces(n) - 1;
  return !n.radii || !(first || last) ? INSIDE_IT : first && last ? LONE : first ? FIRST : LAST;
}

/** @param {Node3d} n whether it is drawn here, and not as a hairline of WebGL's */
export const isStroke = (n) => n.mode === "lines" && (n.width !== null || n.radii !== null);
// its triangles; whole: with its ends, whatever its width
/** @param {Node3d} n @param {ReturnType<typeof ribbonOf>} shape @param {boolean} [whole] */
const facesOf = (n, shape, whole) => (whole || (n.width ?? WIDTH_PX) > THIN_PX ? shape.faces : shape.sides);
// how many corners the ribbons of a line have, and how many entries their triangles
/** @param {Node3d} n @param {boolean} [whole] @returns {[number, number]} */
export function strokeSize(n, whole) {
  let corners = 0, entries = 0;
  for (let k = 0; k < pieces(n); k++) { const shape = shapeOf(n, k); corners += shape.corners; entries += facesOf(n, shape, whole).length; }
  return [corners, entries];
}
// writes the triangles of a line's ribbons, its corners from `start` on, from entry `at`
/** @param {Node3d} n @param {Uint32Array} index @param {number} start @param {number} at @param {boolean} [whole] */
export function joinStroke(n, index, start, at, whole) {
  for (let k = 0, from = start; k < pieces(n); k++) {
    const shape = shapeOf(n, k);
    for (const corner of facesOf(n, shape, whole)) index[at++] = from + corner;
    from += shape.corners;
  }
}
/** @param {Float32Array | null} radii */
const middleOf = (radii) => (radii ? radii.slice().sort()[radii.length >> 1] : 0);

/**
 * Writes a line's ribbons from corner `start` on, and says of which of its points each corner is
 * @param {Node3d} n
 * @param {{ position: Float32Array, other: Float32Array, turn: Float32Array, wide: Float32Array }} to
 * @param {number} start
 * @param {(at: number, point: number) => void} colour
 */
export function writeStroke(n, to, start, colour) {
  const { positions: at, radii, width } = n;
  const middle = middleOf(radii), line = width ?? WIDTH_PX, { position, other, turn, wide } = to;
  let v = start;
  for (let p = 0; p < at.length / 3; p++) {
    const a = 3 * p, b = p % 2 ? a - 3 : a + 3, reach = radii ? radii[p] : 0, turns = shapeOf(n, p >> 1).turns[p % 2];
    for (let k = 0; k < turns.length; k++, v++) {
      const c = 3 * v, turned = turns[k];
      position[c] = at[a]; position[c + 1] = at[a + 1]; position[c + 2] = at[a + 2];
      other[c] = at[b]; other[c + 1] = at[b + 1]; other[c + 2] = at[b + 2];
      turn[2 * v] = turned[0]; turn[2 * v + 1] = turned[1];
      wide[c] = line; wide[c + 1] = reach; wide[c + 2] = middle;
      colour(v, p);
    }
  }
}

/**
 * The places along a line that a ring stands at, where it is wide enough for rings, and how far it reaches at each and in
 * its middle; as points that show only then. depth: how many pixels lie between two slices
 * @param {Node3d} n @param {number} depth
 */
export function ringsAlong({ positions: at, radii }, depth) {
  const out = /** @type {number[]} */ ([]);
  if (!radii) return out;
  let along = 0, next = 0;
  for (let p = 0; p < radii.length; p++) {
    if (p % 2) along += Math.hypot(at[3 * p] - at[3 * p - 3], at[3 * p + 1] - at[3 * p - 2], (at[3 * p + 2] - at[3 * p - 1]) * depth);
    // each piece begins where the last one ended
    if ((p % 2 === 0 && p) || (along < next && p < radii.length - 1)) continue;
    out.push(p);
    next = along + APART * radii[p];
  }
  return out;
}
export const RING_LOOK = Object.freeze({ width: 1, strength: RINGS });
/** @param {Node3d} n */
export const middleReach = (n) => middleOf(n.radii);

/**
 * What every material here reads of the view: its size; and how many screen pixels one of the stack's covers a unit from the
 * eye, and at the stack's middle
 */
export const seeing = () => ({ screen: { value: [1, 1] }, reaching: { value: 1 }, reachingMiddle: { value: 1 } });
/** @typedef {ReturnType<typeof seeing>} Seeing */

// a material as strong as each corner's `clear` says; opaque: one laid on whole, its alpha read by nothing
/** @param {Shader} s @param {boolean} opaque */
function fading(s, opaque) {
  s.vertexShader = `attribute float clear; varying float vClear;\n${s.vertexShader}`.replace("void main() {", "void main() {\n  vClear = clear;");
  s.fragmentShader = `varying float vClear;\n${s.fragmentShader}`.replace(/\}\s*$/, `  gl_FragColor${opaque ? "" : ".a"} *= vClear;\n}`);
}
/** @template {Material} M @param {M} m @param {Seeing} seen @param {string} key @param {(s: Shader) => void} [change] @param {boolean} [opaque] @returns {M} */
export function seenBy(m, seen, key, change, opaque = false) {
  m.customProgramCacheKey = () => `${key} ${opaque}`;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, seen); change?.(s); fading(s, opaque); };
  return m;
}

// where a corner of a ribbon stands, `reach` pixels out from its point; out of the view where `shown` does not hold
/** @param {string} reach @param {string} [shown] @param {string} [more] */
const ribbon = (reach, shown = "true", more = "") => (/** @type {Shader} */ s) => {
  s.vertexShader = `attribute vec3 other; attribute vec2 turn; attribute vec3 wide; uniform vec2 screen; uniform float reaching; uniform float reachingMiddle;\n${s.vertexShader}`.replace("#include <project_vertex>", `#include <project_vertex>
    vec4 there = projectionMatrix * modelViewMatrix * vec4(other, 1.0);
    vec2 way = (there.xy / there.w - gl_Position.xy / gl_Position.w) * screen;
    way = length(way) > 0.001 ? normalize(way) : vec2(1.0, 0.0);
    bool outlined = wide.z * reachingMiddle >= ${OUTLINE_PX.toFixed(1)};
    float reach = ${reach};
    gl_Position.xy += (vec2(-way.y, way.x) * turn.y - way * turn.x) * reach * 2.0 / screen * gl_Position.w;
    if (!(${shown})) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    ${more}`);
};
const REACH = "wide.y * reaching / gl_Position.w", HALF = "0.5 * (outlined ? min(wide.x, 1.0) : wide.x)";

/**
 * How strokes are drawn, one after another, from order `from`: where they reach, marked; the outline round all of it,
 * once, both of them over the lines wide enough to have one alone; then each line, once where its own ribbons meet, and one that is opaque over the rest
 * @param {Library} T @param {Seeing} seen @param {number} from
 */
export function strokeLooks(T, seen, from) {
  const look = { vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false };
  // three bits of the stencil, apart from those that count the clear surfaces under a pixel
  const INSIDE = 0x80, WALL = 0x40, LINE = 0x20;
  const once = (/** @type {number} */ not, /** @type {number} */ mark) => ({ stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilRef: 0, stencilFuncMask: not, stencilZPass: T.InvertStencilOp, stencilWriteMask: mark });
  const inner = `vColor.a *= outlined ? ${INNER} : 1.0;`;
  return {
    clear: [
      { order: from, wide: true, material: seenBy(new T.MeshBasicMaterial({ ...look, colorWrite: false, depthTest: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilRef: INSIDE, stencilZPass: T.ReplaceStencilOp, stencilWriteMask: INSIDE }), seen, "inside", ribbon(REACH, "outlined")) },
      { order: from + 0.1, wide: true, material: seenBy(new T.MeshBasicMaterial({ ...look, ...once(INSIDE | WALL, WALL) }), seen, "wall", ribbon(`${REACH} + ${WALL_PX.toFixed(1)}`, "outlined")) },
      { order: from + 0.2, material: seenBy(new T.MeshBasicMaterial({ ...look, ...once(LINE, LINE) }), seen, "line", ribbon(HALF, "true", inner)) },
    ],
    solid: [{ order: from + 0.3, material: seenBy(new T.MeshBasicMaterial(look), seen, "line", ribbon(HALF, "true", inner)) }],
    // the line whole, in the place of what was drawn there
    mark: [{ order: from, material: seenBy(new T.MeshBasicMaterial({ ...look, blending: T.NoBlending, premultipliedAlpha: true, depthTest: false }), seen, "mark", ribbon("0.5 * wide.x")) }],
  };
}

// a point drawn round, `disc` its width and its ring's in screen pixels, how far it reaches in the stack's and from which
// reach on the screen it shows; its edges soft over a pixel, or sharp
/** @param {boolean} soft */
export const round = (soft) => (/** @type {Shader} */ s) => {
  s.vertexShader = `attribute vec4 disc; varying float across; varying float ring; uniform float reaching; uniform float reachingMiddle;\n${s.vertexShader}`.replace("gl_PointSize = size;", `ring = disc.y * size;
    gl_PointSize = across = max(disc.x, 2.0 * disc.z * reaching / gl_Position.w + disc.y) * size;
    if (disc.w * reachingMiddle < ${RINGS_PX.toFixed(1)} && disc.w > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
  s.fragmentShader = `varying float across; varying float ring;\n${s.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
    float within = (0.5 - length(gl_PointCoord - 0.5)) * across, inner = ring > 0.0 ? ring - within : 1.0;
    ${soft ? "diffuseColor.a *= clamp(within + 0.5, 0.0, 1.0) * clamp(inner + 0.5, 0.0, 1.0);" : "if (within < 0.0 || inner < 0.0) discard;"}`);
};
