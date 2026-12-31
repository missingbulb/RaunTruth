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
// a surface's light: this share of it from all round, the rest from the eye, so one that faces the eye shows its own
// colour; three.js counts a light of π as whole
const ALL_ROUND = 0.45;
// the elements drawn beside the rest before the whole is made one again: this many, or this share of its points
const APART = 400, APART_SHARE = 0.25;
// a text stands this far right of its element and above it
const BESIDE = [12, -22];
// out of every view, where the points of an element taken out of the whole go
const AWAY = 1e9;

/** @typedef {"solid" | "clear" | "lines" | "points"} Group3d what is drawn alike: opaque surfaces, clear ones, lines and points */
/** @typedef {{ start: number, count: number }} Span */
/** @typedef {{ geometries: Map<Group3d, BufferGeometry>, spans: Map<string | symbol, { group: Group3d } & Span>, points: number }} Merged elements drawn as one shape of each group, and where in it each is */
/**
 * A layer: every element it holds, by its name or a mark of its own; those changed since the whole was made; the whole,
 * those drawn beside it, and what of three.js holds both; and its elements' texts on the page
 * @typedef {{ kind: LayerKind, nodes: Map<string | symbol, Node3d>, moved: Set<string | symbol>, whole: Merged | null, apart: Merged | null, group: Group | null, texts: Map<string | symbol, HTMLElement>, changed: boolean }} Layer
 */

/** @typedef {{ x: number, y: number, z: number }} Place a point of the stack, in its pixels and slices */

/** @param {number} v a share of light, as a colour of the page says it */
const light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** @param {Node3d} n @returns {Group3d | null} null for one wholly clear, there only to be picked */
const groupOf = (n) => (n.opacity === 0 ? null : n.mode === "triangles" ? (n.opacity < 1 ? "clear" : "solid") : n.mode);

/** @param {Library} T @param {Iterable<[string | symbol, Node3d]>} nodes @param {{ colour: readonly number[], opacity: number }} [as] every one of them drawn so @returns {Merged} */
function merged(T, nodes, as) {
  /** @type {Map<Group3d, { points: number, corners: number, of: [string | symbol, Node3d][] }>} */
  const groups = new Map();
  let points = 0;
  for (const [key, n] of nodes) {
    const group = as ? (n.mode === "triangles" ? "solid" : n.mode) : groupOf(n);
    if (!group) continue;
    const g = groups.get(group) ?? { points: 0, corners: 0, of: [] };
    groups.set(group, g);
    g.points += n.positions.length / 3; g.corners += n.indices?.length ?? 0; g.of.push([key, n]);
    points += n.positions.length / 3;
  }
  /** @type {Merged} */
  const all = { geometries: new Map(), spans: new Map(), points };
  for (const [group, g] of groups) {
    const at = new Float32Array(3 * g.points), colours = new Uint16Array(4 * g.points), facing = g.corners ? new Float32Array(3 * g.points) : null, across = group === "points" ? new Float32Array(g.points) : null, by = g.corners ? new Uint32Array(g.corners) : null;
    let start = 0, corner = 0;
    for (const [key, n] of g.of) {
      const count = n.positions.length / 3, { colour, opacity } = as ?? n, rgba = [...colour, opacity].map((v) => Math.round(v * 65535));
      at.set(n.positions, 3 * start);
      for (let k = 4 * start; k < 4 * (start + count); k += 4) colours.set(rgba, k);
      if (!as && n.colours) for (let k = 0; k < 3 * count; k++) colours[4 * (start + Math.floor(k / 3)) + k % 3] = Math.round(n.colours[k] * colour[k % 3] * 65535);
      across?.fill(n.size ?? POINT_PX, start, start + count);
      if (facing && n.normals) facing.set(n.normals, 3 * start);
      if (by && n.indices) for (const i of n.indices) by[corner++] = i + start;
      all.spans.set(key, { group, start, count });
      start += count;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(at, 3)).setAttribute("color", new T.BufferAttribute(colours, 4, true));
    if (facing) geometry.setAttribute("normal", new T.BufferAttribute(facing, 3));
    if (across) geometry.setAttribute("across", new T.BufferAttribute(across, 1));
    if (by) geometry.setIndex(new T.BufferAttribute(by, 1));
    all.geometries.set(group, geometry);
  }
  return all;
}
/** @param {Merged | null} m */
const letGo = (m) => { if (m) for (const g of m.geometries.values()) g.dispose(); };

/** @param {Library} T */
function painter(T) {
  const canvas = Object.assign(document.createElement("canvas"), { id: "v3-model" });
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true, preserveDrawingBuffer: true });
  renderer.autoClear = false;
  const look = { vertexColors: true, side: T.DoubleSide };
  // a point drawn round and as wide as it is said to be, its edge soft over a pixel, or sharp
  /** @param {Material} m @param {boolean} soft */
  const round = (m, soft) => {
    m.customProgramCacheKey = () => `round ${soft}`;
    m.onBeforeCompile = (s) => {
      s.vertexShader = `attribute float across; varying float wide;\n${s.vertexShader}`.replace("gl_PointSize = size;", "gl_PointSize = wide = size * across;");
      s.fragmentShader = `varying float wide;\n${s.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
        float within = (0.5 - length(gl_PointCoord - 0.5)) * wide;
        ${soft ? "diffuseColor.a *= clamp(within + 0.5, 0.0, 1.0);" : "if (within < 0.0) discard;"}`);
    };
    return m;
  };
  const dots = { size: 1, vertexColors: true, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false };
  // how each group is drawn, one after another: of clear surfaces only the nearest, once where two meet, over what is solid
  /** @type {Record<Group3d, { order: number, material: Material }[]>} */
  const looks = {
    solid: [{ order: 0, material: new T.MeshLambertMaterial(look) }],
    clear: [{ order: 1, material: new T.MeshBasicMaterial({ ...look, transparent: true, colorWrite: false }) }, { order: 2, material: new T.MeshLambertMaterial({ ...look, transparent: true, depthWrite: false, stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilZPass: T.IncrementStencilOp }) }],
    lines: [{ order: 3, material: new T.LineBasicMaterial({ vertexColors: true, transparent: true }) }],
    points: [{ order: 4, material: round(new T.PointsMaterial(dots), true) }],
  };
  // the mark round an element takes the place of what was drawn there, and the element is drawn again on it as it was
  const over = { transparent: true, blending: T.NoBlending, premultipliedAlpha: true };
  /** @type {Record<Group3d, { order: number, material: Material }[]>} */
  const rims = {
    solid: [{ order: 0, material: new T.MeshBasicMaterial({ ...look, ...over, depthTest: false, depthWrite: false }) }], clear: [],
    lines: [{ order: 0, material: new T.LineBasicMaterial({ vertexColors: true, ...over, depthTest: false, depthWrite: false }) }],
    points: [{ order: 0, material: round(new T.PointsMaterial({ ...dots, ...over }), false) }],
  };
  const again = { ...looks, clear: [{ order: 1, material: new T.MeshLambertMaterial({ ...look, ...over }) }] };
  // a scene in the stack's own coordinates, its light from the eye
  const scene = () => {
    const top = new T.Scene(), stack = new T.Group(), eye = new T.DirectionalLight(0xffffff, (1 - ALL_ROUND) * Math.PI);
    stack.matrixAutoUpdate = false;
    top.add(stack, eye, new T.AmbientLight(0xffffff, ALL_ROUND * Math.PI));
    return { top, stack, eye };
  };
  /** @param {Merged} m @param {typeof looks} how @returns {Mesh[]} */
  const drawn = (m, how) => [...m.geometries].flatMap(([group, geometry]) => how[group].map(({ order, material }) => {
    const Shape = group === "lines" ? T.LineSegments : group === "points" ? T.Points : T.Mesh;
    return Object.assign(new Shape(geometry, material), { renderOrder: order, frustumCulled: false });
  }));
  return { T, canvas, renderer, looks, rims, again, drawn, camera: new T.Camera(), kinds: /** @type {Record<LayerKind, ReturnType<typeof scene>>} */ (Object.fromEntries(KINDS.map((k) => [k, scene()]))), rim: scene(), own: scene() };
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

  // ---- what is drawn, brought to what the layers hold
  /** @param {NonNullable<typeof on>} p @param {Layer} layer */
  function build(p, layer) {
    const { T } = p, { nodes, moved } = layer, group = (layer.group ??= new T.Group());
    layer.changed = false;
    const apart = [...moved].flatMap((key) => { const n = nodes.get(key); return n ? [/** @type {[string | symbol, Node3d]} */ ([key, n])] : []; });
    if (!layer.whole || moved.size > APART || apart.reduce((t, [, n]) => t + n.positions.length / 3, 0) > layer.whole.points * APART_SHARE) {
      letGo(layer.whole); letGo(layer.apart);
      moved.clear();
      layer.whole = merged(T, nodes); layer.apart = null;
    } else {
      const { spans, geometries } = layer.whole;
      for (const key of moved) {
        const span = spans.get(key);
        if (!span) continue;
        spans.delete(key);
        const at = /** @type {BufferGeometry} */ (geometries.get(span.group)).getAttribute("position");
        at.array.fill(AWAY, 3 * span.start, 3 * (span.start + span.count));
        at.addUpdateRange(3 * span.start, 3 * span.count); at.needsUpdate = true;
      }
      letGo(layer.apart);
      layer.apart = apart.length ? merged(T, apart) : null;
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
      if (those.length) marks.push({ kind, rim: merged(p.T, those, { colour: ring, opacity }), own: merged(p.T, those) });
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
    renderer.clippingPlanes = clip ? [plane([1, 0, 0], -clip[0]), plane([0, 1, 0], -clip[1]), plane([-1, 0, 0], clip[2]), plane([0, -1, 0], clip[3])] : [];
    renderer.clear();
  }
  let sized = "";
  /** @param {LayerKind} kind */
  function pass(kind) {
    if (!on || !now) return;
    const { renderer, camera, rim, own } = on, { W, H } = now;
    for (const layer of layers.values()) if (layer.kind === kind && layer.changed) build(on, layer);
    renderer.clear(false, true, true);
    renderer.render(on.kinds[kind].top, camera);
    if (!marks) mark(on);
    for (const m of marks ?? []) if (m.kind === kind) {
      for (const one of on.drawn(m.rim, on.rims)) rim.stack.add(one);
      for (const one of on.drawn(m.own, on.again)) own.stack.add(one);
      for (const [x, y] of AROUND) { renderer.setViewport(x, y, W, H); renderer.render(rim.top, camera); }
      renderer.setViewport(0, 0, W, H); renderer.clear(false, true, true); renderer.render(own.top, camera);
      rim.stack.clear(); own.stack.clear();
    }
    for (const layer of layers.values()) if (layer.kind === kind) for (const [key, n] of layer.nodes) if (n.label !== null) write(layer, key, n, now);
  }
  // an element's text beside the middle of it
  /** @param {Layer} layer @param {string | symbol} key @param {Node3d} n @param {NonNullable<typeof now>} s */
  function write({ texts }, key, n, s) {
    const box = boxOf(n.positions), x = (box[0] + box[3]) / 2, y = (box[1] + box[4]) / 2, [a, b, , w] = view.M.xf(s.matrix, [x, y, (box[2] + box[5]) / 2]);
    let text = texts.get(key);
    if (!text) { text = document.createElement("span"); texts.set(key, text); words.append(text); }
    if (text.textContent !== n.label) text.textContent = n.label;
    text.hidden = w <= 0 || (!!s.clip && !(x >= s.clip[0] && x <= s.clip[2] && y >= s.clip[1] && y <= s.clip[3]));
    text.style.transform = `translate(${((a / w + 1) / 2 * s.W + BESIDE[0]).toFixed(1)}px, ${((1 - b / w) / 2 * s.H + BESIDE[1]).toFixed(1)}px)`;
  }
  // the texts of elements no longer there, or with none now
  /** @param {Layer} layer */
  function unwritten({ nodes, texts }) { for (const [key, text] of texts) if ((nodes.get(key)?.label ?? null) === null) { text.remove(); texts.delete(key); } }
  view.onDraw(frame, signal);
  for (const kind of KINDS) view.paint(kind, () => pass(kind), signal);

  /** @param {readonly Node3d[]} nodes @returns {[string | symbol, Node3d][]} */
  const keyed = (nodes) => nodes.map((n) => [n.name ?? Symbol("unnamed"), n]);
  /** @param {Layer} layer */
  function drop(layer) { letGo(layer.whole); letGo(layer.apart); layer.group?.parent?.remove(layer.group); }
  function clear() {
    for (const layer of layers.values()) { drop(layer); layer.nodes.clear(); unwritten(layer); }
    layers.clear(); marked.hovered = marked.lit = []; unmark();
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

  return {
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
