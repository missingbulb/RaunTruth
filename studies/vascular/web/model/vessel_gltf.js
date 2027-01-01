// The vessel model as a binary glTF, in the stack's own coordinates: x and y in the image's pixels, z in slices. It is
// drawn as the page draws the model (drawing.js), with no page and no camera, so it can be made anywhere.
//
// Each segment and each point is a node, named for what it is (elementOf), so a click finds it and a change sends it
// alone; what never moves and no click takes is merged into one node a kind.
import * as Mo from './model.js';
import { AREA_DASH, BARE_PX, DAMAGED_SHARE, DENSE_DASH, DRAWING_DASH, HATCH_ALPHA, HATCH_PX, LINE_PX, OVER_ALPHA, RIM, RIM_ALPHA, RIM_PX, SAMPLES, SURE, SURE_ALPHA, UNVERIFIED, WAITING_ALPHA, WAITING_PX, dashesOf, overlayLook, samples, visible } from './drawing.js';
import { rimsOf } from './rims.js';
/** @import { MarkItem } from "./walk.js" */
/** @import { CurvePoint, Edge, Model, Place, Point, UmBox } from "./model.js" */
/** @import { glb } from "../../../../web/sandbox/inside/glb.js" */
/** @import { Point3, tube } from "../../../../web/sandbox/inside/tube.js" */

/** @typedef {Parameters<typeof glb>[0][number]} Element3d */
/**
 * What of the model shows, and how
 * @typedef {object} How
 * @property {(key: string) => string} look   the colour of one of the study's looks
 * @property {boolean} over                   drawn over the stack; else the model alone
 * @property {string | null} [palette]        the palette the stack is coloured by depth in, if it is
 * @property {((z: number) => string) | null} [byDepth]  the model alone coloured by depth: the colour at a depth in slices
 * @property {number} zUm                     µm between two slices
 * @property {number} [um]                    µm one of the image's pixels covers; the model's own where not said
 * @property {number} [perScreen]             how many of the image's pixels a screen pixel covers; one where not said
 * @property {boolean} widths                 whether vessels show as wide as they are
 * @property {boolean} editing                whether the model is edited now, vessels waiting for a verdict told apart
 * @property {ReadonlySet<number>} [task]     the segments, by their places in the model, of the task at hand
 * @property {boolean} [handles]              whether points are handles to drag now
 * @property {number | null} [moving]         the point being dragged, whose own vessels no click takes meanwhile
 * @property {MarkItem | null} [item]         the item of the task at hand, marked, with its rims where its width is asked
 * @property {(p: Point) => boolean} [seen]   whether a point lies in the part of the stack shown; all of it where not said
 * @property {{ readonly id: string, readonly labels: readonly { readonly at: Place, readonly text: string }[] } | null} [said]  the words beside an element, by its name: the ones nearest the pointer, of those at places along it
 * @property {UmBox | null} [area]            the area being checked, framed
 * @property {UmBox | null} [within]          the area alone in view; all of the stack where none is
 * @property {number | null} [pointed]        the vessel under the pointer in the flat view, by the id of its first segment
 * @property {readonly [Place, Place] | null} [band]  the two ends of a line being drawn
 * @property {number} [drawingPx]             how wide that line is, in screen pixels
 * @property {boolean} [loose]                whether that line starts where the model has nothing
 */

// a tube's radius on the screen is no less than this; how many corners a ring of it has
const TUBE_MIN_PX = 1, SIDES = 8;
// the points to drag, across, in screen pixels: the end of a vessel, a point along one, a junction's ring and how wide its
// line is, the dot in one already judged, and the last two while dragged; over the stack the first two are this much smaller
const END_PX = 4.4, CURVE_PX = 3.2, SMALLER = .7, JUNCTION_PX = 9.2, JUNCTION_LINE_PX = 1.2, JUDGED_PX = 3.6, HELD_PX = 9, HELD_JUNCTION_PX = 14;
// the item asked: its line and its rims, a rim's dot and its line, and the ring round a junction, twice as far out as the
// vessels there reach and no closer than this; and the dot a line drawn starts at
const ITEM_PX = 2, ITEM_RIM_PX = 1.5, DOT_PX = 9.5, DOT_LINE_PX = 1.5, RING_PX = 9, RING_LINE_PX = 2, START_PX = 6;
// how wide the lines of the areas are
const DENSE_PX = 1.5, DAMAGE_PX = 1.2, HATCH_LINE_PX = 1, AREA_PX = 1.5;

// what of the model a node's name says it is: a segment or a point, by its id; null for what no click takes
/** @param {string} name @returns {{ segment: number } | { node: number } | null} */
export function elementOf(name) {
  const [, kind, id] = /^([sp])(-?\d+)$/.exec(name) ?? [];
  return !kind ? null : kind === 's' ? { segment: +id } : { node: +id };
}

// a model's drawings, the area being checked, its vessels with what is drawn about them, its points with the line being
// drawn, and the item asked, each keeping what it last sent, so that what did not change is neither made nor sent
// again; made with what draws a tube and what writes a file
/** @param {{ glb: typeof glb, tube: typeof tube }} make */
export function vesselGltf({ glb, tube }) {
  /** @typedef {{ from: readonly unknown[], element: Element3d }} Kept an element, and all it was made from */
  // what both are drawn with: `now`, the elements of the model shown so, by name, those made from the same things the very
  // ones sent last
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function pen(sent, m, { look, over, palette = null, zUm, um = m.um_per_px, perScreen = 1, said = null }) {
    const depth = zUm / um, place = /** @returns {Point3} */ (/** @type {Place} */ p) => [p.x / um, p.y / um, p.z];
    /** @type {Map<string, Kept>} */
    const now = new Map();
    // from: everything `shape` reads that can change
    /** @param {string} id @param {readonly unknown[]} from @param {() => object} shape @param {string} colour @param {number} [opacity] */
    const add = (id, from, shape, colour, opacity = 1) => {
      const beside = said?.id === id ? said.labels : null, all = [...from, colour, opacity, beside], had = sent.get(id);
      now.set(id, had && had.from.length === all.length && all.every((v, k) => Object.is(v, had.from[k])) ? had
        : { from: all, element: /** @type {Element3d} */ ({ id, colour, opacity, ...(beside && { labels: beside.map(({ at, text }) => ({ at: place(at), text })) }), ...shape() }) });
    };
    const onScreen = (/** @type {readonly number[]} */ dash) => dash.map((v) => v * perScreen);
    const inked = (/** @type {readonly Point3[]} */ line, /** @type {readonly number[]} */ dash, phase = 0) => dashes(line, onScreen(dash), phase, depth);
    return { now, add, place, inked, um, depth, tint: look(over ? overlayLook(palette) : SURE), point: (/** @type {number} */ id) => /** @type {Point} */ (Mo.nodesOf(m).get(id)) };
  }

  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function vessels(sent, m, how) {
    const { look, over, byDepth, perScreen = 1, widths, editing, task, moving = null, seen = () => true } = how;
    const { now, add, place, inked, um, depth, tint, point } = pen(sent, m, how), middle = (m.slices - 1) / 2;
    const flat = /** @returns {Point3} */ (/** @type {number} */ x, /** @type {number} */ y) => [x / um, y / um, middle];

    // ---------- the vessels, each along its whole length, so a dash runs on through its points ----------
    const strength = over ? OVER_ALPHA : SURE_ALPHA;
    const wide = (/** @type {readonly CurvePoint[]} */ at) => widths && at.every((p) => /** @type {number} */ (p.r) > 0);
    // what a vessel is drawn as: over the stack its line, which the page outlines where it is wide on the screen; alone, a tube
    // as wide as it is, its colour following its depth where the view colours by depth
    /** @param {readonly CurvePoint[]} at @param {number} least the narrowest it is drawn, in the image's pixels @param {readonly boolean[]} ends whether the vessel ends at its first point and at its last */
    function shaped(at, least, ends) {
      const line = at.map(place), radii = at.map((p) => /** @type {number} */ (p.r) / um), inks = !over && byDepth ? at.map((p) => byDepth(p.z)) : null;
      if (over) return { lines: joined(line), width: LINE_PX, ...(wide(at) && { radii: joined(radii) }) };
      if (!wide(at)) return { lines: joined(line), width: BARE_PX, ...(inks && { colours: joined(inks) }) };
      const reach = radii.map((r) => Math.max(r, least)), [first, last] = ends.map((on, k) => (on ? rounded(line, reach, depth, k === 1) : []));
      const all = [...first.reverse(), ...line.map((p, k) => ({ p, r: reach[k] })), ...last];
      const tints = inks && [...first.map(() => inks[0]), ...inks, ...last.map(() => inks[inks.length - 1])];
      return { ...tube(all.map((x) => x.p), all.map((x) => x.r), { depth, sides: SIDES }), ...(tints && { colours: [...tints.flatMap((c) => Array(SIDES).fill(c)), tints[0], tints[tints.length - 1]] }) };
    }
    const meet = over || !widths ? null : Mo.degrees(m, visible), ending = (/** @type {number} */ id) => meet?.get(id) === 1;
    for (const e of Mo.edges(m)) {
      if (!visible(m.segments[e.segments[0]])) continue;
      const faded = damaged(m, e) ? DAMAGED_SHARE : 1;
      let along = 0;
      e.segments.forEach((i, k) => {
        const s = m.segments[i], at = samples(m, i), id = `s${s.id}`;
        const open = editing && Mo.unanswered(s), dash = open && task?.has(i) ? dashesOf(s.probability) : [];
        const passed = moving !== null && (s.a === moving || s.b === moving), through = passed ? { pick: /** @type {const} */ (false) } : {};
        const phase = along, forward = s.a === e.ids[k];
        if (dash.length) along += lengthOf(at.map(place), depth);
        if (!seen(point(s.a)) && !seen(point(s.b))) return;
        if (dash.length) add(id, [at, um, phase, forward, depth, perScreen, passed, ...dash], () => {
          const line = at.map(place), ink = inked(forward ? line : line.reverse(), dash, phase);
          // a stretch shorter than the gap it falls in is drawn whole
          return { ...through, width: WAITING_PX, lines: ink.length ? ink : joined(line) };
        }, look(UNVERIFIED), faded);
        else if (open) add(id, [at, um, passed], () => ({ ...through, width: WAITING_PX, lines: joined(at.map(place)) }), look(UNVERIFIED), faded);
        else {
          const least = !over && wide(at) && at.some((p) => /** @type {number} */ (p.r) / um < TUBE_MIN_PX * perScreen) ? TUBE_MIN_PX * perScreen : 0;
          add(id, [at, um, over, widths, depth, byDepth && !over ? byDepth(at[0].z) + byDepth(at[SAMPLES].z) : null, least, ending(s.a), ending(s.b), passed], () => ({ ...through, ...shaped(at, least, [ending(s.a), ending(s.b)]) }), tint, strength * faded);
        }
      });
    }

    // ---------- what no click takes ----------
    if (m.dense_regions?.length) add('dense', [m.dense_regions, um, middle, perScreen], () => ({ pick: false, width: DENSE_PX, lines: /** @type {UmBox[]} */ (m.dense_regions).flatMap((b) => inked(boxed(b, um, middle), DENSE_DASH)) }), look('dense'));
    if (m.excluded_regions?.length) {
      const areas = m.excluded_regions.map((r) => r.polygon.map(([x, y]) => flat(x, y))), hatched = areas.flatMap((a) => hatching(a, HATCH_PX * perScreen));
      add('excluded', [m.excluded_regions, um, middle], () => ({ pick: false, width: DAMAGE_PX, lines: areas.flatMap((a) => joined(closed(a))) }), look('excluded'));
      if (hatched.length) add('excluded-hatch', [m.excluded_regions, um, middle, perScreen], () => ({ pick: false, width: HATCH_LINE_PX, lines: hatched }), look('excluded'), HATCH_ALPHA);
    }
    return now;
  }

  // the area being checked, framed while the whole stack shows
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function frame(sent, m, how) {
    const { area, within, perScreen = 1 } = how, { now, add, inked, um } = pen(sent, m, how), middle = (m.slices - 1) / 2;
    if (area && !within) marked(add, 'area', [area, um, middle, perScreen], AREA_PX, how, () => inked(boxed(area, um, middle), AREA_DASH));
    return now;
  }
  // a line in the marks' colour over a dark rim
  /** @param {ReturnType<typeof pen>["add"]} add @param {string} id @param {readonly unknown[]} from @param {number} width @param {How} how @param {() => Point3[]} lines */
  function marked(add, id, from, width, { look }, lines) {
    add(`${id}-rim`, from, () => ({ pick: false, width: width + RIM_PX, lines: lines() }), RIM, RIM_ALPHA);
    add(id, from, () => ({ pick: false, width, lines: lines() }), look('mark'));
  }

  // the handles to drag, a junction told from the rest, and the line being drawn, which changes with each move of the pointer
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function points(sent, m, how) {
    const { look, over, perScreen = 1, widths, handles, moving = null, within, seen = () => true, band, loose } = how, { now, add, place, inked, um, depth, tint } = pen(sent, m, how);
    if (handles) {
      const live = Mo.degrees(m, visible), sure = Mo.degrees(m), doubts = Mo.degrees(m, (s) => Mo.kind(s) === 'doubt'), by = over ? SMALLER : 1;
      for (const n of Mo.nodesOf(m).values()) {
        const meet = live.get(n.id) || 0, junction = meet >= 3;
        if (!meet || !seen(n)) continue;
        // a doubt reads as one line and a tube runs smoothly through its curve points, and while a point is dragged it alone
        // shows: the rest are there for a click to find, and clear
        const clear = moving !== null ? n.id !== moving : !junction && (meet === doubts.get(n.id) || (meet === 2 && !over && widths));
        // the one dragged is marked, but for the end of a vessel, for which what it would attach to is
        const held = n.id === moving && meet > 1;
        const colour = held ? look('mark') : junction && !over ? look('junctions') : tint, opacity = clear ? 0 : junction && !held && (sure.get(n.id) || 0) < 3 ? WAITING_ALPHA : 1;
        add(`p${n.id}`, [n.x, n.y, n.z, um, meet, over, held], () => ({ points: [place(n)], ...(junction ? held ? { size: HELD_JUNCTION_PX, ring: RING_LINE_PX } : { size: JUNCTION_PX, ring: JUNCTION_LINE_PX } : { size: held ? HELD_PX : (meet === 1 ? END_PX : CURVE_PX) * by }) }), colour, opacity);
        if (junction && within && !clear && Mo.checkedJunction(m, n.id)) add(`p${n.id}-judged`, [n.x, n.y, n.z, um], () => ({ pick: false, points: [place(n)], size: JUDGED_PX }), colour, opacity);
      }
    }
    if (band) {
      add('drawing', [band, um, depth, perScreen], () => ({ pick: false, width: how.drawingPx ?? 1, lines: inked(band.map(place), DRAWING_DASH) }), look('drawing'));
      if (loose) add('drawing-start', [band[0], um], () => ({ pick: false, points: [place(band[0])], size: START_PX }), look('drawing'));
    }
    return now;
  }

  // the item asked, its line or a ring round it, and the rims of a vessel whose width is asked, a dot at each of its points on
  // each: hollow, but for the point chosen
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function item(sent, m, how) {
    const { now, add, place, um } = pen(sent, m, how), { item: asked = null, perScreen = 1, look } = how, from = [m, asked, um], mark = look('mark'), { lines, dots } = rimsOf(m, asked);
    if (asked?.segments) marked(add, 'item', from, ITEM_PX, how, () => /** @type {readonly number[]} */ (asked.segments).flatMap((i) => (m.segments[i] ? joined(samples(m, i).map(place)) : [])));
    const n = asked?.node == null ? null : Mo.nodesOf(m).get(asked.node);
    if (n) for (const [id, wide, colour, opacity] of /** @type {const} */ ([['item-rim', RING_LINE_PX + RIM_PX, RIM, RIM_ALPHA], ['item', RING_LINE_PX, mark, 1]]))
      add(id, [...from, perScreen], () => ({ pick: false, points: [place(n)], ring: wide, size: 2 * RING_PX + wide, radii: [2 * (n.r || 0) / um + wide / 2 * perScreen] }), colour, opacity);
    if (lines.length) marked(add, 'rims', from, ITEM_RIM_PX, how, () => lines.flatMap((l) => joined(l.map(place))));
    for (const { name, at, chosen } of dots) {
      add(`${name}-in`, from, () => ({ pick: false, points: [place(at)], size: DOT_PX - DOT_LINE_PX }), chosen ? mark : RIM, chosen ? 1 : RIM_ALPHA);
      add(name, from, () => ({ points: [place(at)], size: DOT_PX, ring: DOT_LINE_PX }), mark);
    }
    return now;
  }

  // a file of these, none where there is nothing to hold
  /** @param {readonly Kept[]} list */
  const file = (list) => (list.length ? glb(list.map((k) => k.element)) : null);

  /** @param {typeof vessels} drawn */
  const kept = (drawn) => {
    /** @type {Map<string, Kept>} */
    let sent = new Map();
    return Object.freeze({
      // the whole of it
      /** @param {Model} m @param {How} how @returns {ArrayBuffer | null} */
      whole(m, how) { sent = drawn(sent, m, how); return file([...sent.values()]); },
      // what changed since what was sent last: the nodes new or drawn otherwise, and the names of those gone
      /** @param {Model} m @param {How} how @returns {{ file: ArrayBuffer | null, gone: string[] }} */
      patch(m, how) {
        const was = sent;
        sent = drawn(sent, m, how);
        return { file: file([...sent].filter(([id, k]) => was.get(id) !== k).map(([, k]) => k)), gone: [...was.keys()].filter((id) => !sent.has(id)) };
      },
    });
  };
  return { frame: kept(frame), vessels: kept(vessels), points: kept(points), item: kept(item) };
}

// a vessel lying mostly in a damaged area, out of the analysis
/** @param {Model} m @param {Edge} e */
const damaged = (m, e) => !!m.excluded_regions?.length && 2 * e.segments.filter((i) => Mo.excluded(m, samples(m, i)[SAMPLES >> 1])).length > e.segments.length;

// ---------- lines, their points taken two by two as LINES has them ----------
/** @param {readonly Point3[]} line */
const closed = (line) => [...line, line[0]];
/** @template T @param {readonly T[]} line @returns {T[]} */
const joined = (line) => line.slice(1).flatMap((p, k) => [line[k], p]);
// where a tube goes on past one of its ends, to close it round: how far on and how wide, as shares of its radius there
const ROUNDED = Object.freeze([[.5, .87], [.86, .5], [.98, .17]]);
/** @param {readonly Point3[]} line @param {readonly number[]} radii @param {number} depth @param {boolean} last at its last point */
function rounded(line, radii, depth, last) {
  const k = last ? line.length - 1 : 0, p = line[k], q = line[last ? k - 1 : 1], r = radii[k], long = apart(p, q, depth) || 1;
  const on = (/** @type {number} */ c, /** @type {number} */ far) => p[c] + (p[c] - q[c]) / long * far * r;
  return ROUNDED.map(([far, wide]) => ({ p: /** @type {Point3} */ ([on(0, far), on(1, far), on(2, far)]), r: wide * r }));
}
// a box's outline at one depth, in the image's pixels
/** @param {UmBox} b @param {number} um @param {number} z @returns {Point3[]} */
const boxed = (b, um, z) => closed([[b.x0 / um, b.y0 / um, z], [b.x1 / um, b.y0 / um, z], [b.x1 / um, b.y1 / um, z], [b.x0 / um, b.y1 / um, z]]);
// how long a line is, in pixels, slices `depth` of them apart
/** @param {readonly Point3[]} line @param {number} depth */
const lengthOf = (line, depth) => line.slice(1).reduce((t, p, k) => t + apart(line[k], p, depth), 0);
/** @param {Point3} a @param {Point3} b @param {number} depth */
const apart = (a, b, depth) => Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * depth);
// the inked stretches of a line dashed [on, off], in pixels, the pattern begun `phase` pixels before it
/** @param {readonly Point3[]} line @param {readonly number[]} dash @param {number} phase @param {number} depth */
function dashes(line, [on, off], phase, depth) {
  const out = /** @type {Point3[]} */ ([]), every = on + off;
  let start = -phase;
  line.slice(1).forEach((b, k) => {
    const a = line[k], long = apart(a, b, depth);
    const at = /** @returns {Point3} */ (/** @type {number} */ d) => { const t = d / long; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
    // start is where the pattern begins, from this piece's own first point
    for (let n = Math.floor(-start / every); start + n * every < long; n++) {
      const from = Math.max(start + n * every, 0), to = Math.min(start + n * every + on, long);
      if (to > from) out.push(at(from), at(to));
    }
    start -= long;
  });
  return out;
}
// the lines at 45 degrees, `step` pixels apart on each axis, inside an outline
/** @param {readonly Point3[]} outline @param {number} step */
function hatching(outline, step) {
  const sum = (/** @type {Point3} */ p) => p[0] + p[1], sums = outline.map(sum), out = /** @type {Point3[]} */ ([]);
  for (let c = Math.ceil(Math.min(...sums) / step) * step; c < Math.max(...sums); c += step) {
    const met = /** @type {Point3[]} */ ([]);
    outline.forEach((p, k) => {
      const q = outline[(k + 1) % outline.length];
      if ((sum(p) <= c) === (sum(q) <= c)) return;
      const t = (c - sum(p)) / (sum(q) - sum(p));
      met.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2]]);
    });
    out.push(...met.sort((a, b) => a[0] - b[0]));
  }
  return out;
}
