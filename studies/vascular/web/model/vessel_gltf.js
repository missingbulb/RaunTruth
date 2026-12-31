// The vessel model as a binary glTF, in the stack's own coordinates: x and y in the image's pixels, z in slices. It is
// drawn as the page draws the model (drawing.js), with no page and no camera, so it can be made anywhere.
//
// Each segment and each point is a node, named for what it is (elementOf), so a click finds it and a change sends it
// alone; what never moves and no click takes is merged into one node a kind.
import * as Mo from './model.js';
import { AREA_DASH, DAMAGED_SHARE, DENSE_DASH, DRAWING_DASH, HATCH_ALPHA, HATCH_PX, OUTLINE_PX, OVER_ALPHA, SAMPLES, SURE, SURE_ALPHA, UNVERIFIED, WAITING_ALPHA, dashesOf, overlayLook, samples, visible } from './drawing.js';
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
 * @property {number} [perScreen]             how many of the image's pixels a screen pixel covers; one where not said
 * @property {boolean} widths                 whether vessels show as wide as they are
 * @property {boolean} editing                whether the model is edited now, vessels waiting for a verdict told apart
 * @property {ReadonlySet<number>} [task]     the segments, by their places in the model, of the task at hand
 * @property {boolean} [handles]              whether points are handles to drag now
 * @property {number | null} [moving]         the point being dragged, whose own vessels no click takes meanwhile
 * @property {MarkItem | null} [item]         the item of the task at hand, whose rims show where its width is asked
 * @property {(p: Point) => boolean} [seen]   whether a point lies in the part of the stack shown; all of it where not said
 * @property {{ readonly id: string, readonly label: string } | null} [said]  the words beside an element, by its name
 * @property {UmBox | null} [area]            the area being checked, framed
 * @property {readonly [Place, Place] | null} [band]  the two ends of a line being drawn
 */

// a dot on a rim across, in screen pixels, and what is in one not chosen
const DOT_PX = 9, HOLLOW = '#000000';

// what of the model a node's name says it is: a segment or a point, by its id; null for what no click takes
/** @param {string} name @returns {{ segment: number } | { node: number } | null} */
export function elementOf(name) {
  const [, kind, id] = /^([sp])(-?\d+)$/.exec(name) ?? [];
  return !kind ? null : kind === 's' ? { segment: +id } : { node: +id };
}

// a model's three drawings, its vessels with what is drawn about them, its points with the line being drawn, and the rims
// of the vessel whose width is asked, each keeping what it last sent, so that what did not change is neither made nor sent
// again; made with what draws a tube and what writes a file
/** @param {{ glb: typeof glb, tube: typeof tube }} make */
export function vesselGltf({ glb, tube }) {
  /** @typedef {{ from: readonly unknown[], element: Element3d }} Kept an element, and all it was made from */
  // what both are drawn with: `now`, the elements of the model shown so, by name, those made from the same things the very
  // ones sent last
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function pen(sent, m, { look, over, palette = null, zUm, perScreen = 1, said = null }) {
    const um = m.um_per_px, depth = zUm / um;
    /** @type {Map<string, Kept>} */
    const now = new Map();
    // from: everything `shape` reads that can change
    /** @param {string} id @param {readonly unknown[]} from @param {() => object} shape @param {string} colour @param {number} [opacity] */
    const add = (id, from, shape, colour, opacity = 1) => {
      const label = said?.id === id ? { label: said.label } : {}, all = [...from, colour, opacity, label.label], had = sent.get(id);
      now.set(id, had && had.from.length === all.length && all.every((v, k) => Object.is(v, had.from[k])) ? had
        : { from: all, element: /** @type {Element3d} */ ({ id, colour, opacity, ...label, ...shape() }) });
    };
    const place = /** @returns {Point3} */ (/** @type {Place} */ p) => [p.x / um, p.y / um, p.z];
    const onScreen = (/** @type {readonly number[]} */ dash) => dash.map((v) => v * perScreen);
    const inked = (/** @type {readonly Point3[]} */ line, /** @type {readonly number[]} */ dash, phase = 0) => dashes(line, onScreen(dash), phase, depth);
    return { now, add, place, inked, um, depth, tint: look(over ? overlayLook(palette) : SURE), point: (/** @type {number} */ id) => /** @type {Point} */ (m.nodes.get(id)) };
  }

  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function vessels(sent, m, how) {
    const { look, over, byDepth, perScreen = 1, widths, editing, task, moving = null, seen = () => true, area } = how;
    const { now, add, place, inked, um, depth, tint, point } = pen(sent, m, how), middle = (m.slices - 1) / 2;
    const flat = /** @returns {Point3} */ (/** @type {number} */ x, /** @type {number} */ y) => [x / um, y / um, middle];
    const boxed = (/** @type {UmBox} */ b) => closed([flat(b.x0, b.y0), flat(b.x1, b.y0), flat(b.x1, b.y1), flat(b.x0, b.y1)]);

    // ---------- the vessels, each along its whole length, so a dash runs on through its points ----------
    const strength = over ? OVER_ALPHA : SURE_ALPHA;
    const colour = (/** @type {readonly CurvePoint[]} */ at) => (byDepth && !over ? byDepth(at[SAMPLES >> 1].z) : tint);
    /** @param {readonly CurvePoint[]} at */
    const hairline = (at) => {
      if (!widths || !at.every((p) => /** @type {number} */ (p.r) > 0)) return true;
      return over && at.map((p) => /** @type {number} */ (p.r)).sort((a, b) => a - b)[at.length >> 1] / um / perScreen < OUTLINE_PX;
    };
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
          return { ...through, lines: ink.length ? ink : joined(line) };
        }, look(UNVERIFIED), faded);
        else if (open || hairline(at)) add(id, [at, um, passed], () => ({ ...through, lines: joined(at.map(place)) }), open ? look(UNVERIFIED) : colour(at), open ? faded : strength * faded);
        else add(id, [at, um, depth, passed], () => ({ ...through, ...tube(at.map(place), at.map((p) => /** @type {number} */ (p.r) / um), { depth }) }),
          colour(at), strength * faded);
      });
    }

    // ---------- what no click takes ----------
    if (m.dense_regions?.length) add('dense', [m.dense_regions, um, middle, perScreen], () => ({ pick: false, lines: /** @type {UmBox[]} */ (m.dense_regions).flatMap((b) => inked(boxed(b), DENSE_DASH)) }), look('dense'));
    if (m.excluded_regions?.length) {
      const areas = m.excluded_regions.map((r) => r.polygon.map(([x, y]) => flat(x, y))), hatched = areas.flatMap((a) => hatching(a, HATCH_PX * perScreen));
      add('excluded', [m.excluded_regions, um, middle], () => ({ pick: false, lines: areas.flatMap((a) => joined(closed(a))) }), look('excluded'));
      if (hatched.length) add('excluded-hatch', [m.excluded_regions, um, middle, perScreen], () => ({ pick: false, lines: hatched }), look('excluded'), HATCH_ALPHA);
    }
    if (area) add('area', [area, um, middle, perScreen], () => ({ pick: false, lines: inked(boxed(area), AREA_DASH) }), look('mark'));
    return now;
  }

  // the handles to drag, a junction told from the rest, and the line being drawn, which changes with each move of the pointer
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function points(sent, m, how) {
    const { look, over, perScreen = 1, widths, handles, seen = () => true, band } = how, { now, add, place, inked, um, depth, tint } = pen(sent, m, how);
    if (handles) {
      const live = Mo.degrees(m, visible), sure = Mo.degrees(m), doubts = Mo.degrees(m, (s) => Mo.kind(s) === 'doubt');
      for (const n of m.nodes.values()) {
        const meet = live.get(n.id) || 0, junction = meet >= 3;
        if (!meet || !seen(n)) continue;
        // a doubt reads as one line and a tube runs smoothly through its curve points: their points are there for a click
        // to find, and clear
        const clear = !junction && (meet === doubts.get(n.id) || (meet === 2 && !over && widths));
        add(`p${n.id}`, [n.x, n.y, n.z, um], () => ({ points: [place(n)] }), junction && !over ? look('junctions') : tint,
          clear ? 0 : junction && (sure.get(n.id) || 0) < 3 ? WAITING_ALPHA : 1);
      }
    }
    if (band) add('drawing', [band, um, depth, perScreen], () => ({ pick: false, lines: inked(band.map(place), DRAWING_DASH) }), look('drawing'));
    return now;
  }

  // the rims, and a dot at each of its points on each: hollow, but for the point chosen
  /** @param {ReadonlyMap<string, Kept>} sent @param {Model} m @param {How} how */
  function rims(sent, m, how) {
    const { now, add, place, um } = pen(sent, m, how), { lines, dots } = rimsOf(m, how.item ?? null), mark = how.look('mark');
    if (lines.length) add('rims', [m, how.item, um], () => ({ pick: false, lines: lines.flatMap((l) => joined(l.map(place))) }), mark);
    for (const { name, at, chosen } of dots) {
      add(name, [m, how.item, um], () => ({ points: [place(at)], size: DOT_PX }), mark);
      if (!chosen) add(`${name}-in`, [m, how.item, um], () => ({ pick: false, points: [place(at)], size: DOT_PX - 3 }), HOLLOW);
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
  return { vessels: kept(vessels), points: kept(points), rims: kept(rims) };
}

// a vessel lying mostly in a damaged area, out of the analysis
/** @param {Model} m @param {Edge} e */
const damaged = (m, e) => !!m.excluded_regions?.length && 2 * e.segments.filter((i) => Mo.excluded(m, samples(m, i)[SAMPLES >> 1])).length > e.segments.length;

// ---------- lines, their points taken two by two as LINES has them ----------
/** @param {readonly Point3[]} line */
const closed = (line) => [...line, line[0]];
/** @param {readonly Point3[]} line @returns {Point3[]} */
const joined = (line) => line.slice(1).flatMap((p, k) => [line[k], p]);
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
