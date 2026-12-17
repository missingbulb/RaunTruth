// The model drawn on the 3D view (req/vascular/model/view) from the model alone (web/model/drawing.js): its segments'
// curves are sampled once and kept while what they are drawn from holds, the points at their ends and either side of
// them and the radius at each end, so an edit samples anew only the segments it reshaped, and the curves kept are the
// ones sampled afresh, bit for bit, through moves, attaches, deletions and a junction forming at a segment's end; one
// frame's projection is shared by everything that draws it.
// Run: node web-tests/test_vessel_drawing.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as Mo from '../web/model/model.js';
import { SAMPLES, counted, projection, samples } from '../web/model/drawing.js';
import { freezing } from './frozen.mjs';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/cd31_frontal_x20_r_1_slices1-12.vessels.json', import.meta.url)));
const Mf = freezing(Mo);
// a camera looking straight down the stack, the view's own matrix product
const xf = (m, p) => { const v = [0, 0, 0, 0]; for (let r = 0; r < 4; r++) v[r] = m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]; return v; };
const inClip = () => true;
const camera = (scale = 1) => ({ vp: [scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, -.5, 0, 0, 0, 0, 1], W: 800, H: 600, half: [1, 1, .1], slices: 12,
  z0: 0, z1: 11, clip: null, inClip, xf });

// every segment's curve sampled through the cache, each the same as a fresh sampling
const all = (m) => m.segments.map((_, i) => samples(m, i));
function sameAsFresh(m, what) {
  m.segments.forEach((_, i) => assert.deepEqual(samples(m, i), Mo.sampleSegment(m, i, SAMPLES), `${what}: segment ${m.segments[i].id} is drawn as sampled afresh`));
}
const sampledBy = (fn) => { const k = counted.samples; fn(); return counted.samples - k; };

const m0 = Mf.parse(FIXTURE), n = m0.segments.length;
assert.equal(sampledBy(() => all(m0)), n, 'the first frame samples every segment');
assert.equal(sampledBy(() => all(m0)), 0, 'the next samples none');
sameAsFresh(m0, 'the model as read');

// a curve point moved: the segments it shapes alone are sampled anew
const mid = new Set(Mo.edges(m0).flatMap((e) => e.ids.slice(1, -1)));
const bend = [...mid][0], at = m0.nodes.get(bend);
const m1 = Mf.moveNode(m0, bend, { x: at.x + 3, y: at.y, z: at.z });
const anew = sampledBy(() => all(m1));
assert.ok(anew > 0 && anew <= 4, `a curve point moved samples only the segments it shapes: ${anew} of ${n}`);
sameAsFresh(m1, 'a curve point moved');

// a tip dropped onto another vessel: a junction forms there, its radius changing the ends of segments it did not replace
const deg = Mo.degrees(m1, Mo.live), tip = [...deg].find(([id, k]) => k === 1 && !mid.has(id))[0];
const onto = m1.segments.findIndex((s) => Mo.live(s) && s.a !== tip && s.b !== tip && !Mo.neighbours(m1, tip).includes(s.a) && !Mo.neighbours(m1, tip).includes(s.b));
const m2 = Mf.attach(m1, tip, { segment: onto, t: .5 });
assert.notEqual(m2, m1, 'the tip attaches');
sampledBy(() => all(m2));
sameAsFresh(m2, 'a tip attached, a junction formed');

// a tip dropped onto a curve point of another vessel: that point becomes a junction, and a segment ending there, which
// the edit keeps as it was, takes its radius there from its other end
function junctionFormed(m) {
  const deg = Mo.degrees(m, Mo.live);
  for (const [t, k] of deg) {
    if (k !== 1) continue;
    for (const p of mid) {
      if (deg.get(p) !== 2 || Mo.neighbours(m, t).includes(p)) continue;
      const o = Mo.attach(m, t, { node: p });
      const kept = o.segments.filter((x) => m.segments.includes(x) && (x.a === p || x.b === p));
      if (kept.some((x) => Mo.segmentRadii(m, m.segments.indexOf(x)).join() !== Mo.segmentRadii(o, o.segments.indexOf(x)).join())) return { t, p };
    }
  }
  return null;
}
const formed = junctionFormed(m2);
assert.ok(formed, 'a tip and a curve point whose joining changes the radius of a segment it keeps');
const m3 = Mf.attach(m2, formed.t, { node: formed.p });
sampledBy(() => all(m3));
sameAsFresh(m3, 'a junction formed at the end of a segment the edit kept');

// a segment and a point deleted
sameAsFresh(Mf.deleteSegment(m2, m2.segments.findIndex(Mo.live)), 'a segment deleted');
const j = [...Mo.degrees(m2, Mo.live)].find(([, k]) => k >= 3)[0];
sameAsFresh(Mf.deleteNode(m2, j), 'a junction deleted');

// one frame's projection is the one every pass draws; another camera or model is projected anew
const cam = camera(), view = projection(m2, cam);
assert.ok(projection(m2, camera()) === view, 'the same model in the same camera is the same projection');
assert.ok(projection(m2, camera(1.5)) !== view, 'another camera, another projection');
assert.ok(projection(m1, camera()) !== projection(m2, camera()), 'another model, another projection');
assert.ok(view.curves.size > 0 && view.pts.size > 0, `the projection draws the model: ${view.curves.size} curves, ${view.pts.size} points`);
console.log(`ok the model's curves are sampled once each and kept through edits, ${n} segments; one projection a frame`);
