// How long the Summary's numbers and the vessels' counts take on a whole stack's model (web/summary-box/summary.js, networks.js), each against
// its bound, so this runs on its own, with nothing else sharing the CPU. Run: node tests/test_vessel_speed.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as Mo from '../web/model/model.js';
import { networks } from '../web/summary-box/networks.js';
import { summarize } from '../web/summary-box/summary.js';

// the extraction's model of one of the owner's stacks: 646 segments, 680 points, 12 slices of 1200 × 1200 px
const stack = () => Mo.parse(JSON.parse(fs.readFileSync(new URL('fixtures/cd31_frontal_x20_r_1_slices1-12.vessels.json', import.meta.url))));

const tests = {
  'the seven numbers from the model take under 5 ms, on a whole stack\'s model with a mask'() {
    const m = stack();
    const mask = [[[50, 50], [400, 60], [380, 500], [60, 420]], [[150, 150], [250, 150], [250, 250], [150, 250]]];
    for (let i = 0; i < 50; i++) summarize(m, { zStepUm: 1, mask });
    const ms = Array.from({ length: 101 }, () => { const t = performance.now(); summarize(m, { zStepUm: 1, mask }); return performance.now() - t; }).sort((a, b) => a - b);
    assert.ok(ms[50] < 5, `the median run took ${ms[50].toFixed(3)} ms`);
    console.log(`  summarize: median ${ms[50].toFixed(3)} ms`);
  },
  'the vessels counted by state take under 3 ms, on a whole stack\'s model'() {
    const m = stack();
    for (let i = 0; i < 10; i++) Mo.pieceCounts(m);
    const ms = Array.from({ length: 31 }, () => { const t = performance.now(); Mo.pieceCounts(m); return performance.now() - t; }).sort((a, b) => a - b);
    assert.ok(ms[15] < 3, `the median run took ${ms[15].toFixed(2)} ms`);
    console.log(`  pieceCounts: median ${ms[15].toFixed(2)} ms`);
  },
  'the sub-networks of a whole stack\'s model take under 20 ms'() {
    const m = stack();
    for (let i = 0; i < 10; i++) networks(m, { zStepUm: 1 });
    const ms = Array.from({ length: 31 }, () => { const t = performance.now(); networks(m, { zStepUm: 1 }); return performance.now() - t; }).sort((a, b) => a - b);
    assert.ok(ms[15] < 20, `the median run took ${ms[15].toFixed(2)} ms`);
    console.log(`  networks: median ${ms[15].toFixed(2)} ms, ${networks(m, { zStepUm: 1 }).components.length} sub-networks`);
  },
};

let failed = 0;
for (const [name, t] of Object.entries(tests)) {
  try { t(); console.log(`ok - ${name}`); } catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message}`); }
}
process.exit(failed ? 1 : 0);
