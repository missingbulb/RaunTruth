// A study's 3D drawing over the stack (req/shell/study/sandbox/drawings/gltf): its elements, checked already, drawn by
// three.js on a canvas over the ray-caster's, in the ray-caster's own camera, so a point of it lies on the voxel it names
// whichever way the stack is turned. Its layers are shown by their kinds as every layer is (req/shell/image/layers); the
// texts beside its elements are the page's own words on the page; and the mark round the element under the pointer and
// round the one selected is the page's too (req/shell/study/sandbox/picking). What never moves is drawn as one shape,
// and an element that changes is taken out of it and drawn beside it, so a drag costs what it moves and not the model.
import { work } from "../../base/pending.js";
import { rgb } from "../../formats/depth_palettes.js";
import { KINDS, kindsShown } from "./image_layers.js";
import { boxOf, pickedAt } from "./picking3d.js";
import { OUTLINE_PX, RINGS_PX, RING_LOOK, isStroke, joinStroke, middleReach, ringsAlong, round, seeing, seenBy, strokeLooks, strokeSize, writeStroke } from "./strokes3d.js";
import { threeLibrary } from "./three_library.js";
/** @import { Node3d } from "../../sandbox/gltf_allowed.js" */
/** @import { PageState } from "../study_contract.js" */
/** @import { LayerKind } from "./image_layers.js" */
/** @import { BufferGeometry, Camera, Group, Material, Mesh, Plane, WebGLRenderer } from "./three_types.d.ts" */
/** @import { Three as Library } from "./three_library.js" */
/** @import { Three as View3d } from "./viewer3d.js" */

// a point across where its file does not say, in pixels, and how far the mark round an element reaches past it
const POINT_PX = 7, RIM_PX = 3;
const AROUND = Array.from({ length: 8 }, (_, k) => [RIM_PX * Math.cos(k * Math.PI / 4), RIM_PX * Math.sin(k * Math.PI / 4)]);
// how solid the mark is round the element selected and round the one under the pointer
const SELECTED = 0.8, HOVERED = 0.45;
// a surface is lit from the eye: where it faces the eye it shows its own colour, and it darkens as it turns away, to this
// share of the light
const TURNED = 0.22;
/** @param {{ fragmentShader: string }} s */
const fromTheEye = (s) => {
  s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `float facing = dot(normal, directionalLights[0].direction);
    outgoingLight = diffuseColor.rgb * max(${TURNED}, facing * facing);
    #include <opaque_fragment>`);
};
// the elements drawn beside the rest before the whole is made one again: this many, or this share of its points
const APART = 400, APART_SHARE = 0.25;
// a text stands this far right of its element and above it
const BESIDE = [8, -22];
// what is far from a drag under way is this strong
const FADED = 0.15;
// out of every view, where the points of an element taken out of the whole go
const AWAY = 1e9;

/** @typedef {"solid" | "clear" | "lines" | "strokes" | "strong" | "rings" | "points"} Group3d what is drawn alike: opaque surfaces, clear ones, hairlines, lines as wide as they say, the opaque ones of them, the rings along wide ones, and points */
/** @typedef {{ geometry: BufferGeometry, least: number, ends: { middle: number, end: number }[] }} Reached a shape whose widest come first, where in it each ends, and from how wide on the screen they are drawn */
/** @typedef {{ start: number, count: number }} Span */
/** @typedef {{ geometries: Map<Group3d, BufferGeometry>, spans: Map<string | symbol, ({ group: Group3d } & Span)[]>, points: number, wide: BufferGeometry | null, reached: Reached[], faded: Map<string | symbol, number> }} Merged elements drawn as one shape of each group, and where in it each is; wide: the lines that can be outlined; faded: how strong each is that is not whole, out of 255 */
/**
 * A layer: every element it holds, by its name or a mark of its own; those changed since the whole was made; the whole,
 * those drawn beside it, and what of three.js holds both; and its elements' texts on the page
 * @typedef {{ kind: LayerKind, nodes: Map<string | symbol, Node3d>, moved: Set<string | symbol>, whole: Merged | null, apart: Merged | null, group: Group | null, texts: Map<string | symbol, HTMLElement>, changed: boolean }} Layer
 */

/** @typedef {{ x: number, y: number, z: number }} Place a point of the stack, in its pixels and slices */

/** @param {number} v a share of light, as a colour of the page says it */
const light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** @param {Node3d} n @returns {Group3d | null} null for one wholly clear, there only to be picked */
const groupOf = (n) => (n.opacity === 0 ? null : n.mode === "triangles" ? (n.opacity < 1 ? "clear" : "solid") : isStroke(n) ? (n.opacity < 1 || n.radii ? "strokes" : "strong") : n.mode);
// the numbers each group has of a corner, beside its place and its colour, and whether triangles join its corners
/** @type {Record<Group3d, { more: { readonly [name: string]: number }, joined: boolean }>} */
const LAID = { solid: { more: { normal: 3 }, joined: true }, clear: { more: { normal: 3 }, joined: true }, lines: { more: {}, joined: false }, points: { more: { disc: 4 }, joined: false }, rings: { more: { disc: 4 }, joined: false },
  strokes: { more: { other: 3, turn: 2, wide: 3 }, joined: true }, strong: { more: { other: 3, turn: 2, wide: 3 }, joined: true } };

/** @param {Library} T @param {Iterable<[string | symbol, Node3d]>} nodes @param {number} depth how many pixels lie between two slices @param {{ colour: readonly number[], opacity: number }} [as] every one of them drawn so @returns {Merged} */
function merged(T, nodes, depth, as) {
  /** @typedef {{ key: string | symbol, n: Node3d, rings: number[] | null }} Part rings: the points of a line that rings stand at, drawn as points */
  /** @type {Map<Group3d, { corners: number, entries: number, of: Part[] }>} */
  const groups = new Map();
  let points = 0;
  /** @param {Group3d} group @param {Part} part @param {number} corners @param {number} entries */
  const put = (group, part, corners, entries) => {
    const g = groups.get(group) ?? { corners: 0, entries: 0, of: [] };
    groups.set(group, g);
    g.corners += corners; g.entries += entries; g.of.push(part);
  };
  for (const [key, n] of nodes) {
    const group = as ? (n.mode === "triangles" ? "solid" : isStroke(n) ? "strokes" : n.mode) : groupOf(n), count = n.positions.length / 3;
    if (!group) continue;
    points += count;
    if (!isStroke(n)) { put(group, { key, n, rings: null }, count, n.indices?.length ?? 0); continue; }
    put(group, { key, n, rings: null }, ...strokeSize(n));
    const rings = as ? [] : ringsAlong(n, depth);
    if (rings.length) put("rings", { key, n, rings }, rings.length, 0);
  }
  /** @type {Merged} */
  const all = { geometries: new Map(), spans: new Map(), points, wide: null, reached: [], faded: new Map() };
  for (const [group, g] of groups) {
    const { more, joined } = LAID[group], at = new Float32Array(3 * g.corners), colours = new Uint16Array(4 * g.corners), by = joined ? new Uint32Array(g.entries) : null;
    const own = Object.fromEntries(Object.entries(more).map(([name, each]) => [name, new Float32Array(each * g.corners)]));
    const outlined = /** @type {{ n: Node3d, start: number, middle: number }[]} */ ([]), reached = /** @type {Reached["ends"]} */ ([]);
    if (group === "rings") g.of.sort((a, b) => middleReach(b.n) - middleReach(a.n));
    let start = 0, corner = 0;
    for (const { key, n, rings } of g.of) {
      const { colour, opacity } = as ?? n, rgba = [...colour, opacity * (rings ? RING_LOOK.strength : 1)].map((v) => Math.round(v * 65535)), each = as ? null : n.colours;
      const inked = (/** @type {number} */ to, /** @type {number} */ point) => {
        for (let k = 0; k < 4; k++) colours[4 * to + k] = each && k < 3 ? Math.round(each[3 * point + k] * colour[k] * 65535) : rgba[k];
      };
      let count = n.positions.length / 3;
      if (rings) {
        count = rings.length;
        const middle = middleReach(n), radii = /** @type {Float32Array} */ (n.radii);
        rings.forEach((p, k) => { at.set(n.positions.subarray(3 * p, 3 * p + 3), 3 * (start + k)); own.disc.set([0, RING_LOOK.width, radii[p], middle], 4 * (start + k)); inked(start + k, p); });
        reached.push({ middle, end: start + count });
      } else if (joined && isStroke(n)) {
        const [corners, entries] = strokeSize(n);
        writeStroke(n, { position: at, other: own.other, turn: own.turn, wide: own.wide }, start, inked);
        joinStroke(n, /** @type {Uint32Array} */ (by), start, corner);
        if (n.radii && !as) outlined.push({ n, start, middle: middleReach(n) });
        count = corners; corner += entries;
      } else {
        at.set(n.positions, 3 * start);
        for (let k = 0; k < count; k++) inked(start + k, k);
        if (n.normals) own.normal?.set(n.normals, 3 * start);
        if (own.disc) for (let k = 0; k < count; k++) own.disc.set([n.size ?? POINT_PX, n.ring ?? 0, n.radii?.[k] ?? 0, 0], 4 * (start + k));
        if (by && n.indices) for (const i of n.indices) by[corner++] = i + start;
      }
      all.spans.set(key, [...(all.spans.get(key) ?? []), { group, start, count }]);
      start += count;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(at, 3)).setAttribute("color", new T.BufferAttribute(colours, 4, true)).setAttribute("clear", new T.BufferAttribute(new Uint8Array(g.corners).fill(255), 1, true));
    for (const [name, each] of Object.entries(more)) geometry.setAttribute(name, new T.BufferAttribute(own[name], each));
    if (by) geometry.setIndex(new T.BufferAttribute(by, 1));
    all.geometries.set(group, geometry);
    if (reached.length) all.reached.push({ geometry, least: RINGS_PX, ends: reached });
    if (outlined.length) {
      outlined.sort((a, b) => b.middle - a.middle);
      const index = new Uint32Array(outlined.reduce((t, { n }) => t + strokeSize(n, true)[1], 0)), ends = /** @type {Reached["ends"]} */ ([]);
      let end = 0;
      for (const { n, start: from, middle } of outlined) { joinStroke(n, index, from, end, true); ends.push({ middle, end: end += strokeSize(n, true)[1] }); }
      all.wide = new T.BufferGeometry().setIndex(new T.BufferAttribute(index, 1));
      for (const name of ["position", "color", "clear", ...Object.keys(more)]) all.wide.setAttribute(name, geometry.getAttribute(name));
      all.reached.push({ geometry: all.wide, least: OUTLINE_PX, ends });
    }
  }
  return all;
}
/** @param {Merged | null} m */
const letGo = (m) => { for (const g of [...(m?.geometries.values() ?? []), m?.wide]) g?.dispose(); };
// of what is drawn only where it is wide on the screen, as much as is, a pixel of the stack's covering so many of it there
/** @param {Merged | null} m @param {number} each */
const reach = (m, each) => { for (const { geometry, least, ends } of m?.reached ?? []) geometry.setDrawRange(0, ends.findLast((e) => e.middle * each >= least)?.end ?? 0); };

// each element as strong as `strong` says, out of 255
/** @param {Merged | null} m @param {(key: string | symbol) => number} strong */
function fade(m, strong) {
  for (const [key, spans] of m?.spans ?? []) {
    const to = strong(key), { geometries, faded } = /** @type {Merged} */ (m);
    if (to === (faded.get(key) ?? 255)) continue;
    if (to === 255) faded.delete(key); else faded.set(key, to);
    for (const { group, start, count } of spans) { const at = /** @type {BufferGeometry} */ (geometries.get(group)).getAttribute("clear"); at.array.fill(to, start, start + count); at.needsUpdate = true; }
  }
}

/** @param {Library} T */
function painter(T) {
  const canvas = Object.assign(document.createElement("canvas"), { id: "v3-model" });
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true, preserveDrawingBuffer: true });
  renderer.autoClear = false;
  const look = { vertexColors: true, side: T.DoubleSide }, seen = seeing(), strokes = strokeLooks(T, seen, 3);
  const dots = { size: 1, vertexColors: true, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false }, soft = seenBy(new T.PointsMaterial(dots), seen, "soft", round(true));
  // how each group is drawn, one after another: of clear surfaces only the nearest, once where two meet, over what is solid
  /** @typedef {Record<Group3d, { order: number, material: Material, wide?: boolean }[]>} Looks wide: over the lines that can be outlined alone */
  /** @type {Looks} */
  const looks = {
    solid: [{ order: 0, material: seenBy(new T.MeshLambertMaterial(look), seen, "lit", fromTheEye, true) }],
    clear: [{ order: 1, material: new T.MeshBasicMaterial({ ...look, transparent: true, colorWrite: false }) }, { order: 2, material: seenBy(new T.MeshLambertMaterial({ ...look, transparent: true, depthWrite: false, stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilZPass: T.IncrementStencilOp }), seen, "lit", fromTheEye) }],
    lines: [{ order: 3, material: seenBy(new T.LineBasicMaterial({ vertexColors: true, transparent: true }), seen, "hair") }],
    strokes: strokes.clear, strong: strokes.solid,
    rings: [{ order: 3.5, material: soft }], points: [{ order: 4, material: soft }],
  };
  // the mark round an element takes the place of what was drawn there, and the element is drawn again on it as it was
  const over = { transparent: true, blending: T.NoBlending, premultipliedAlpha: true };
  /** @type {Looks} */
  const rims = {
    solid: [{ order: 0, material: new T.MeshBasicMaterial({ ...look, ...over, depthTest: false, depthWrite: false }) }], clear: [],
    lines: [{ order: 0, material: new T.LineBasicMaterial({ vertexColors: true, ...over, depthTest: false, depthWrite: false }) }],
    strokes: strokes.mark, strong: strokes.mark, rings: [],
    points: [{ order: 0, material: seenBy(new T.PointsMaterial({ ...dots, ...over }), seen, "sharp", round(false)) }],
  };
  const again = { ...looks, clear: [{ order: 1, material: seenBy(new T.MeshLambertMaterial({ ...look, ...over }), seen, "again", fromTheEye) }] };
  // a scene in the stack's own coordinates, its light from the eye
  const scene = () => {
    const top = new T.Scene(), stack = new T.Group(), eye = new T.DirectionalLight(0xffffff, 1);
    stack.matrixAutoUpdate = false;
    top.add(stack, eye);
    return { top, stack, eye };
  };
  /** @param {Merged} m @param {typeof looks} how @returns {Mesh[]} */
  const drawn = (m, how) => [...m.geometries].flatMap(([group, geometry]) => how[group].flatMap(({ order, material, wide }) => {
    const shape = wide ? m.wide : geometry;
    if (!shape) return [];
    const Shape = group === "lines" ? T.LineSegments : group === "points" || group === "rings" ? T.Points : T.Mesh;
    return Object.assign(new Shape(shape, material), { renderOrder: order, frustumCulled: false });
  }));
  return { T, canvas, renderer, seen, looks, rims, again, drawn, camera: new T.Camera(), kinds: /** @type {Record<LayerKind, ReturnType<typeof scene>>} */ (Object.fromEntries(KINDS.map((k) => [k, scene()]))), rim: scene(), own: scene() };
}
// the page's one drawing surface, kept from one study to the next: a browser gives a page few of them
/** @type {Promise<ReturnType<typeof painter>> | null} */
let surface = null;

/**
 * @param {object} deps
 * @param {View3d} deps.view
 * @param {Pick<PageState, "get">} deps.page
 * @param {(e: Error) => void} deps.failed  told that what draws it could not be had
 * @param {AbortSignal} deps.signal  the study's: what it drew goes with it
 */
export function model3d({ view, page, failed, signal }) {
  /** @type {Map<string, Layer>} */
  const layers = new Map();
  /** @type {Awaited<typeof surface>} */
  let on = null;
  /** @type {{ hovered: readonly string[], selected: readonly string[], lit: readonly string[] }} */
  const marked = { hovered: [], selected: [], lit: [] };
  /** @type {{ kind: LayerKind, rim: Merged, own: Merged }[] | null} null until made for what is marked now */
  let marks = null;
  // where the pointer is over the view, by which one of an element's several texts is written; null away from it
  let pointer = /** @type {{ clientX: number, clientY: number } | null} */ (null);
  const words = Object.assign(document.createElement("div"), { className: "v3-words" });

  // three.js asked for by the first drawing there is, and the canvas put between the stack and what is drawn over it
  function begin() {
    if (on) return view.redraw();
    const coming = (surface ??= threeLibrary().then(painter));
    work.during(coming.then((p) => {
      if (signal.aborted || on) return;
      on = p;
      /** @type {Element} */ (view.stage.querySelector("#v3-hud")).before(p.canvas, words);
      view.redraw();
    }, (e) => { if (surface === coming) surface = null; if (!signal.aborted) failed(e); }), "the 3D drawing");
  }

  // how many of the stack's pixels lie between two of its slices
  const depth = () => { const { meta, half } = view; return meta ? (half[2] / meta.shape[0]) / (half[0] / (meta.shape[2] * meta.bin)) : 1; };

  // ---- what is drawn, brought to what the layers hold
  /** @param {NonNullable<typeof on>} p @param {Layer} layer */
  function build(p, layer) {
    const { T } = p, { nodes, moved } = layer, group = (layer.group ??= new T.Group());
    layer.changed = false;
    const apart = [...moved].flatMap((key) => { const n = nodes.get(key); return n ? [/** @type {[string | symbol, Node3d]} */ ([key, n])] : []; });
    if (!layer.whole || moved.size > APART || apart.reduce((t, [, n]) => t + n.positions.length / 3, 0) > layer.whole.points * APART_SHARE) {
      letGo(layer.whole); letGo(layer.apart);
      moved.clear();
      layer.whole = merged(T, nodes, depth()); layer.apart = null;
    } else {
      const { spans, geometries } = layer.whole;
      for (const key of moved) {
        for (const span of spans.get(key) ?? []) {
          const at = /** @type {BufferGeometry} */ (geometries.get(span.group)).getAttribute("position");
          at.array.fill(AWAY, 3 * span.start, 3 * (span.start + span.count));
          at.addUpdateRange(3 * span.start, 3 * span.count); at.needsUpdate = true;
        }
        spans.delete(key);
      }
      letGo(layer.apart);
      layer.apart = apart.length ? merged(T, apart, depth()) : null;
    }
    group.clear();
    for (const m of [layer.whole, layer.apart]) if (m) for (const one of p.drawn(m, p.looks)) group.add(one);
    if (!group.parent) p.kinds[layer.kind].stack.add(group);
  }
  /** @param {NonNullable<typeof on>} p */
  function mark(p) {
    const [r, g, b] = ringColour(), ring = [light(r), light(g), light(b)];
    marks = [];
    const chosen = new Set([...marked.selected, ...marked.lit]);
    for (const [names, opacity] of /** @type {const} */ ([[[...chosen], SELECTED], [marked.hovered.filter((n) => !chosen.has(n)), HOVERED]])) for (const { kind, nodes } of layers.values()) {
      const those = names.flatMap((name) => { const n = nodes.get(name); return n ? [/** @type {[string, Node3d]} */ ([name, n])] : []; });
      if (those.length) marks.push({ kind, rim: merged(p.T, those, depth(), { colour: ring, opacity }), own: merged(p.T, those, depth()) });
    }
  }
  const unmark = () => { for (const { rim, own } of marks ?? []) { letGo(rim); letGo(own); } marks = null; };
  // the mark's colour, the study's ring or the page's own
  function ringColour() {
    const css = getComputedStyle(view.stage), said = css.getPropertyValue("--gt-ring").trim() || css.getPropertyValue("--mark").trim();
    return /^#[\da-f]{6}$/i.test(said) ? rgb(said) : [1, 0.83, 0];
  }

  // ---- the view of it: the stack's camera, taking the stack's pixels and slices to the screen
  function seen() {
    const { meta, half: [hx, hy, hz], stage, M, S } = view, W = stage.clientWidth, H = stage.clientHeight;
    if (!meta || !W || !H) return null;
    const [Z, Y, X] = meta.shape, w = X * meta.bin, h = Y * meta.bin;
    // the stack's pixels and slices in the ray-caster's world: a slice's own depth is its middle's
    const place = [2 * hx / w, 0, 0, 0, 0, -2 * hy / h, 0, 0, 0, 0, -2 * hz / Z, 0, -hx, hy, hz * (1 - 1 / Z), 1];
    const vp = view.camera(W / H), matrix = M.mul(vp, place), clip = S.clip && [(S.clip[0] / hx + 1) / 2 * w, (1 - S.clip[3] / hy) / 2 * h, (S.clip[2] / hx + 1) / 2 * w, (1 - S.clip[1] / hy) / 2 * h];
    return { place, vp, matrix, inverse: M.inv(matrix), W, H, clip };
  }
  /** @type {ReturnType<typeof seen>} what the frame being drawn is seen by, null while it draws nothing */
  let now = null;
  function frame() {
    now = on && seen();
    for (const { texts } of layers.values()) for (const text of texts.values()) text.hidden = true;
    if (!on || !now) return;
    const { T, renderer, camera } = on, { place, vp, W, H } = now, { clip, rot } = view.S;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    if (sized !== `${W} ${H} ${devicePixelRatio}`) { renderer.setSize(W, H, false); sized = `${W} ${H} ${devicePixelRatio}`; }
    renderer.setViewport(0, 0, W, H);
    camera.projectionMatrix.fromArray(vp); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    for (const { stack, eye } of [...Object.values(on.kinds), on.rim, on.own]) { stack.matrix.fromArray(place); eye.position.set(rot[2][0], rot[2][1], rot[2][2]); }
    /** @type {(n: [number, number, number], c: number) => Plane} */
    const plane = (n, c) => new T.Plane(new T.Vector3(...n), c);
    // how many of the screen's pixels one of the stack's covers, across the view, a unit from the eye and at the middle
    const { screen, reaching, reachingMiddle } = on.seen, [dx, dy] = [0, 1].map((k) => (vp[k] * rot[0][0] + vp[4 + k] * rot[0][1] + vp[8 + k] * rot[0][2]) * place[0]);
    screen.value = [W, H]; reaching.value = Math.hypot(dx * W, dy * H) / 2; reachingMiddle.value = reaching.value / vp[15];
    renderer.clippingPlanes = clip ? [plane([1, 0, 0], -clip[0]), plane([0, 1, 0], -clip[1]), plane([-1, 0, 0], clip[2]), plane([0, -1, 0], clip[3])] : [];
    renderer.clear();
  }
  let sized = "";
  /** @param {LayerKind} kind */
  function pass(kind) {
    if (!on || !now) return;
    const { renderer, camera, rim, own } = on, { W, H } = now;
    for (const layer of layers.values()) if (layer.kind === kind && layer.changed) build(on, layer);
    if (kind === "model") for (const { kind: of, nodes, whole, apart } of layers.values()) if (of === kind) for (const m of [whole, apart]) if (view.S.spot || m?.faded.size) fade(m, (key) => nearness(nodes.get(key)));
    if (!marks) mark(on);
    const each = on.seen.reachingMiddle.value;
    for (const layer of layers.values()) if (layer.kind === kind) for (const m of [layer.whole, layer.apart]) reach(m, each);
    for (const m of marks ?? []) reach(m.own, each);
    renderer.clear(false, true, true);
    renderer.render(on.kinds[kind].top, camera);
    for (const m of marks ?? []) if (m.kind === kind) {
      for (const one of on.drawn(m.rim, on.rims)) rim.stack.add(one);
      for (const one of on.drawn(m.own, on.again)) own.stack.add(one);
      for (const [x, y] of AROUND) { renderer.setViewport(x, y, W, H); renderer.render(rim.top, camera); }
      renderer.setViewport(0, 0, W, H); renderer.clear(false, true, true); renderer.render(own.top, camera);
      rim.stack.clear(); own.stack.clear();
    }
    for (const layer of layers.values()) if (layer.kind === kind) for (const [key, n] of layer.nodes) if (n.label !== null || n.labels) write(layer, key, n, now);
  }
  // how strong an element is while something is dragged, out of 255: whole where any point of it is near that, and faint away
  /** @param {Node3d | undefined} n */
  function nearness(n) {
    const { spot } = view.S;
    if (!spot || !n || !now) return 255;
    const { W, H, matrix: M } = now, px = spot.x * W, py = spot.y * H, r = spot.r * H, at = n.positions;
    // a line's points are the two ends of each piece of it
    const lined = n.mode === "lines";
    let far = Infinity, ax = 0, ay = 0;
    for (let k = 0; k < at.length; k += 3) {
      const x = at[k], y = at[k + 1], z = at[k + 2], w = M[3] * x + M[7] * y + M[11] * z + M[15];
      const bx = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) / 2 * W - px, by = (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) / 2 * H - py;
      if (lined && k % 6) {
        const lx = bx - ax, ly = by - ay, long = lx * lx + ly * ly, t = long ? Math.min(Math.max(-(ax * lx + ay * ly) / long, 0), 1) : 0;
        far = Math.min(far, Math.hypot(ax + t * lx, ay + t * ly));
      } else if (!lined) far = Math.min(far, Math.hypot(bx, by));
      ax = bx; ay = by;
    }
    return Math.round(255 * Math.min(Math.max(1 - (1 - FADED) * (far - r) / (r / 2), FADED), 1));
  }
  // where an element's text stands and what it says: its one beside the middle of it, and of several the one nearest the
  // pointer, at the place on the line through them nearest it, or the middle one with the pointer away
  /** @param {Node3d} n @param {NonNullable<typeof now>} s @returns {{ at: readonly number[], text: string }} */
  function told({ label, labels, positions }, s) {
    if (!labels) { const box = boxOf(positions); return { at: [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2], text: label ?? "" }; }
    if (!pointer) return labels[labels.length >> 1];
    const [px, py] = across(pointer), on = labels.map(({ at: [x, y, z] }) => { const [a, b, , w] = view.M.xf(s.matrix, [x, y, z]); return [(a / w + 1) / 2 * s.W, (1 - b / w) / 2 * s.H]; });
    let best = /** @type {readonly number[]} */ (labels[0].at), text = labels[0].text, near = Infinity;
    labels.forEach(({ at: b, text: end }, k) => {
      const a = labels[Math.max(k - 1, 0)].at, [ax, ay] = on[Math.max(k - 1, 0)], [lx, ly] = [on[k][0] - ax, on[k][1] - ay], long = lx * lx + ly * ly;
      const t = long ? Math.min(Math.max(((px - ax) * lx + (py - ay) * ly) / long, 0), 1) : 1, far = Math.hypot(ax + t * lx - px, ay + t * ly - py);
      if (far < near) { near = far; best = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t); text = t < 0.5 ? labels[Math.max(k - 1, 0)].text : end; }
    });
    return { at: best, text };
  }
  // an element's text beside its place
  /** @param {Layer} layer @param {string | symbol} key @param {Node3d} n @param {NonNullable<typeof now>} s */
  function write({ texts }, key, n, s) {
    const { at: [x, y, z], text: said } = told(n, s), [a, b, , w] = view.M.xf(s.matrix, [x, y, z]);
    let text = texts.get(key);
    if (!text) { text = document.createElement("span"); texts.set(key, text); words.append(text); }
    if (text.textContent !== said) text.textContent = said;
    text.hidden = w <= 0 || (!!s.clip && !(x >= s.clip[0] && x <= s.clip[2] && y >= s.clip[1] && y <= s.clip[3]));
    text.style.transform = `translate(${((a / w + 1) / 2 * s.W + BESIDE[0]).toFixed(1)}px, ${((1 - b / w) / 2 * s.H + BESIDE[1]).toFixed(1)}px)`;
  }
  // the texts of elements no longer there, or with none now
  /** @param {Layer} layer */
  function unwritten({ nodes, texts }) { for (const [key, text] of texts) if (!nodes.get(key)?.label && !nodes.get(key)?.labels) { text.remove(); texts.delete(key); } }
  view.onDraw(frame, signal);
  for (const kind of KINDS) view.paint(kind, () => pass(kind), signal);

  /** @param {readonly Node3d[]} nodes @returns {[string | symbol, Node3d][]} */
  const keyed = (nodes) => nodes.map((n) => [n.name ?? Symbol("unnamed"), n]);
  /** @param {Layer} layer */
  function drop(layer) { letGo(layer.whole); letGo(layer.apart); layer.group?.parent?.remove(layer.group); }
  function clear() {
    for (const layer of layers.values()) { drop(layer); layer.nodes.clear(); unwritten(layer); }
    layers.clear(); corner.hidden = true; marked.hovered = marked.lit = []; unmark();
    if (on) view.redraw();
  }
  signal.addEventListener("abort", () => { clear(); if (on) { frame(); on.canvas.remove(); } words.remove(); });

  // ---- what is under the pointer
  /** @param {{ clientX: number, clientY: number }} e */
  const across = ({ clientX, clientY }) => { const box = view.stage.getBoundingClientRect(); return [clientX - box.left, clientY - box.top]; };
  /** @param {{ clientX: number, clientY: number }} e @param {ReadonlySet<string> | null} [among] @param {string | null} [but] */
  function under(e, among = null, but = null) {
    const s = layers.size && !view.stage.hidden ? seen() : null, shown = kindsShown(page), [x, y] = across(e);
    if (!s) return null;
    return pickedAt([...KINDS].reverse().filter((k) => shown[k]).map((kind) => [...layers].filter(([name, l]) => l.kind === kind && (!among || among.has(name)))
      .flatMap(([, l]) => [...l.nodes.values()].filter((n) => but === null || n.name !== but))), s, x, y);
  }
  // how deep on the screen the point of an element nearest the pointer is, null for one that has none in view
  /** @param {string} id @param {{ clientX: number, clientY: number }} e */
  function depthOf(id, e) {
    const s = seen(), [px, py] = across(e);
    let near = Infinity, deep = /** @type {number | null} */ (null);
    if (s) for (const { nodes } of layers.values()) {
      const at = nodes.get(id)?.positions ?? [];
      for (let k = 0; k < at.length; k += 3) {
        const [a, b, c, w] = view.M.xf(s.matrix, [at[k], at[k + 1], at[k + 2]]), far = Math.hypot((a / w + 1) / 2 * s.W - px, (1 - b / w) / 2 * s.H - py);
        if (w > 0 && far < near) { near = far; deep = c / w; }
      }
    }
    return deep;
  }

  const corner = Object.assign(document.createElement("span"), { className: "v3-note", hidden: true });
  words.append(corner);
  return {
    // where a point of the stack is on the view, in pixels from its top left, and how many of them so many of the stack's
    // cover there; null out of sight
    /** @param {Place} at @param {number} reach */
    onScreen({ x, y, z }, reach) {
      const s = seen();
      if (!s) return null;
      const to = (/** @type {number} */ x, /** @type {number} */ y) => { const [a, b, , w] = view.M.xf(s.matrix, [x, y, z]); return [(a / w + 1) / 2 * s.W, (1 - b / w) / 2 * s.H, w]; };
      const [px, py, w] = to(x, y), [ax, ay] = to(x + reach, y), [bx, by] = to(x, y + reach);
      return w > 0 ? { x: px, y: py, reach: Math.max(Math.hypot(ax - px, ay - py), Math.hypot(bx - px, by - py)) } : null;
    },
    // a line at the view's top left, over the stack; null for none
    /** @param {string | null} text @param {string} colour */
    note(text, colour) { corner.hidden = text === null; corner.textContent = text ?? ""; corner.style.color = colour; if (text !== null) begin(); },
    // the elements of a layer now, none for one that is not there, and what each layer is
    /** @param {string} name */
    layer: (name) => layers.get(name) ?? null,
    // every element of every layer but this one
    /** @param {string} name */
    beside: (name) => [...layers].flatMap(([k, { nodes }]) => (k === name ? [] : [...nodes.values()])),
    get size() { return layers.size; },
    // a layer drawn whole, or taken away
    /** @param {string} name @param {LayerKind} kind @param {readonly Node3d[] | null} nodes */
    put(name, kind, nodes) {
      const had = layers.get(name);
      /** @type {Layer} */
      const layer = { kind, nodes: new Map(keyed(nodes ?? [])), moved: new Set(), whole: null, apart: null, group: null, texts: had?.texts ?? new Map(), changed: true };
      if (had) drop(had);
      unwritten(layer); unmark();
      if (nodes) layers.set(name, layer); else layers.delete(name);
      if (nodes?.length || on) begin();
    },
    // elements of a layer drawn anew, and others gone, by name
    /** @param {string} name @param {readonly Node3d[]} nodes @param {readonly string[]} gone */
    patch(name, nodes, gone) {
      const layer = /** @type {Layer} */ (layers.get(name));
      for (const key of gone) { layer.nodes.delete(key); layer.moved.add(key); }
      for (const [key, n] of keyed(nodes)) { layer.nodes.set(key, n); layer.moved.add(key); }
      layer.changed = true;
      unwritten(layer); unmark(); begin();
    },
    clear,
    // the name of the element at a pointer's place on the page, of the layers that show
    /** @param {{ clientX: number, clientY: number }} e @returns {string | null} */
    at: (e) => under(e),
    // the pointer moved to a place on the page, or away: the text of several nearest it written, with nothing drawn anew
    /** @param {{ clientX: number, clientY: number } | null} e */
    points(e) {
      pointer = e;
      const s = seen(), shown = kindsShown(page);
      if (s && on && !view.stage.hidden) for (const layer of layers.values()) if (shown[layer.kind]) for (const [key, n] of layer.nodes) if (n.labels) write(layer, key, n, s);
    },
    // the element of these layers at a pointer's place, with its layer, or of any where none are said; but: one seen through
    /** @param {{ clientX: number, clientY: number }} e @param {ReadonlySet<string> | null} [among] @param {string | null} [but] @returns {{ id: string, layer: string } | null} */
    hit(e, among = null, but = null) {
      const id = under(e, among, but);
      if (id === null) return null;
      for (const kind of [...KINDS].reverse()) for (const [layer, l] of layers) if (l.kind === kind && (!among || among.has(layer)) && l.nodes.has(id)) return { id, layer };
      return null;
    },
    // a pointer's place in the stack, in its pixels and slices, from now on: at the depth of the element held, from the
    // point of it nearest the pointer, or, with none, of the brightest voxel shown under it, null beside the stack
    /** @param {string | null} id @param {{ clientX: number, clientY: number }} e @returns {(e: { clientX: number, clientY: number }) => Place | null} */
    hold(id, e) {
      const deep = id === null ? null : depthOf(id, e);
      return (now) => {
        const s = seen(), [x, y] = across(now);
        if (!s) return null;
        if (deep === null) {
          const p = view.brightestOnRay(x / s.W * 2 - 1, 1 - y / s.H * 2, s.W / s.H), { place: m } = s;
          return p && { x: (p[0] - m[12]) / m[0], y: (p[1] - m[13]) / m[5], z: (p[2] - m[14]) / m[10] };
        }
        const [a, b, c, w] = view.M.xf(s.inverse, [x / s.W * 2 - 1, 1 - y / s.H * 2, deep]);
        return { x: a / w, y: b / w, z: c / w };
      };
    },
    // the mark round the elements "hovered", "selected" or "lit", moved to these
    /** @param {keyof typeof marked} what @param {readonly string[]} names */
    mark(what, names) {
      if (marked[what].length === names.length && names.every((n, k) => n === marked[what][k])) return;
      marked[what] = names; unmark();
      if (on) view.redraw();
    },
  };
}
