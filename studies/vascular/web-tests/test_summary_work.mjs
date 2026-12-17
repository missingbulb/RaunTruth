// How much of the model the Summary's numbers, the vessels' counts and the sub-networks read (web/summary-box/summary.js,
// networks.js, web/model/model.js): every read of a segment or a point is counted, on a whole stack's model and on that
// model tiled 2 × 2, so the count is the same on any machine under any load. Each must grow no faster than the model
// does, and stay within its budget on the stack, about twice what it reads now. Run: node web-tests/test_summary_work.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as Mo from '../web/model/model.js';
import { networks } from '../web/summary-box/networks.js';
import { summarize } from '../web/summary-box/summary.js';

// the extraction's model of one of the owner's stacks: 646 segments, 680 points, 12 slices of 1200 × 1200 px
const stack = JSON.parse(fs.readFileSync(new URL('fixtures/cd31_frontal_x20_r_1_slices1-12.vessels.json', import.meta.url)));

// the stack laid n × n side by side, each copy's ids moved past the last one's
function tiled(j, n) {
  const [w, h] = j.size_px, step = Math.max(...j.nodes.map((p) => p.id), ...j.edges.map((e) => e.id)) + 1;
  const nodes = [], edges = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const t = (i * n + k) * step, dx = i * w, dy = k * h;
    for (const p of j.nodes) nodes.push({ ...p, id: p.id + t, x: p.x + dx, y: p.y + dy });
    for (const { segment_ids: _, ...e } of j.edges) {
      edges.push({ ...e, id: e.id + t, a: e.a + t, b: e.b + t, vessel: e.vessel + t, via: (e.via || []).map((v) => ({ ...v, x: v.x + dx, y: v.y + dy })) });
    }
  }
  return { ...j, size_px: [w * n, h * n], nodes, edges };
}

// what f reads of the model parsed from j: each segment taken from the list, each of its fields, each point looked up
// and each of its fields
function reads(j, f) {
  const m = Mo.parse(j);
  let n = 0;
  const counted = (o) => new Proxy(o, { get(t, k, r) { n++; return Reflect.get(t, k, r); } });
  m.segments = new Proxy(m.segments.map(counted), { get(t, k, r) { if (typeof k === 'string' && /^\d+$/.test(k)) n++; return Reflect.get(t, k, r); } });
  m.nodes = new (class extends Map {
    get(id) { n++; return super.get(id); }
    has(id) { n++; return super.has(id); }
  })([...m.nodes].map(([id, p]) => [id, counted(p)]));
  f(m);
  return n;
}

const mask = [[[50, 50], [400, 60], [380, 500], [60, 420]], [[150, 150], [250, 150], [250, 250], [150, 250]]];
const work = {
  'the seven numbers from the model, with a mask': { f: (m) => summarize(m, { zStepUm: 1, mask }), budget: 80000 },
  'the vessels counted by state': { f: (m) => Mo.pieceCounts(m), budget: 120000 },
  'the sub-networks': { f: (m) => networks(m, { zStepUm: 1 }), budget: 90000 },
};

let failed = 0;
for (const [name, { f, budget }] of Object.entries(work)) {
  try {
    const one = reads(stack, f), four = reads(tiled(stack, 2), f);
    console.log(`  ${name}: ${one} reads on the stack, ${four} on four of it`);
    assert.ok(four <= 4.4 * one, `four stacks' model read ${(four / one).toFixed(2)} times what one did`);
    assert.ok(one <= budget, `the stack's model read ${one} times, past its budget of ${budget}`);
    console.log(`ok - ${name}`);
  } catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message}`); }
}
process.exit(failed ? 1 : 0);
