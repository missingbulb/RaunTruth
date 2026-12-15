// The NoR Finder's saved file as a model of the study's schema: the documents of a run's model and of the models typical
// GT actions make, printed as JSON for test_nor_model.py, each beside the run's output and the file the page saved of the
// same model before the schema (norfinder-ground-truth/4), which the study's scorer reads as a model.
import assert from 'node:assert/strict';
import * as N from '../web/model/gt_actions.js';
import { canonical } from '../../../web/models/truth_actions.js';

const DAY = '2026-12-07T10:00:00.000Z';
const seg = (x, y, a) => [[x - a / 2, y], [x + a / 2, y]];
const linesAt = (x, y) => ({ length: seg(x, y, 10), red: seg(x, y, 4), width: [[x, y - 2], [x, y + 2]] });
const cand = (i, x, y, fail = null) => ({ i, n: i + 1, x, y, bb: [x - 5, y - 2, x + 5, y + 2], lines: linesAt(x, y), m: { length: 10, red_length: 4, width: 4, red_over_length: .4, length_over_width: 2.5 }, fail });
const IMAGE = { name: 'slide.tif', sha256: 'ab'.repeat(32), width: 400, height: 300, um_per_px: .17, location: { source: 'local' } };
const output = N.identify({ image: IMAGE, finder: 'tl', finder_settings: {}, filters: { values: {}, off: [] }, numbered: 5,
  cands: [cand(0, 10, 10), cand(1, 50, 50, 'dim'), cand(2, 80, 80), cand(3, 30, 70), cand(4, 150, 40, 'short')] });
const run = (m, a) => { const r = N.run(m, { at: DAY, ...a }); assert.ok(!('skip' in r), `${a.type}: ${r.skip}`); return r; };
const after = (...actions) => actions.reduce(run, N.start(output));

// the file the page saved of a model before the schema
const before = (m) => ({ format: 'norfinder-ground-truth/4', image: m.meta.image, size: m.meta.size, finder: m.meta.finder, finder_settings: m.meta.finder_settings,
  filters: m.meta.filters, numbered: m.meta.numbered, candidates: m.nodes, added: m.added, checked: m.checked, next: { c: m.nextC, u: m.nextU } });  // word-ban waived: the key of the old norfinder-ground-truth/3 and /4 files

const cases = {
  'a run': after(),
  'approved, rejected, added, edited and checked': after(
    { type: 'approve', cand: 'c1' },
    { type: 'delete', cand: 'c3' },
    { type: 'set-lines', cand: 'c4', lines: { length: seg(30, 70, 14) } },
    { type: 'approve', cand: 'c2' },
    { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) },
    { type: 'add', cand: 'u2', to: [300, 200], lines: linesAt(300, 200) },
    { type: 'approve', cand: 'u2' },
    { type: 'set-lines', cand: 'u1', lines: { red: seg(200, 100, 6) } },
    { type: 'check-area', area: 0, grid: 2, box: [0, 0, 200, 150], on: true }),
  'an added NoR deleted after a later one was added': after(
    { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) },
    { type: 'add', cand: 'u2', to: [300, 200], lines: linesAt(300, 200) },
    { type: 'delete', cand: 'u2' },
    { type: 'delete', cand: 'c4' }),
  'the image alone': N.load(N.blank(IMAGE)),
};

const out = [];
for (const [name, m] of Object.entries(cases)) {
  const doc = N.document(m);
  const again = N.document(N.load(JSON.parse(JSON.stringify(doc))));
  out.push({ name, doc, again, before: JSON.parse(JSON.stringify(before(m))), output: name === 'a run' ? output : null, work: N.work(m), same: canonical(again) === canonical(doc) });
}
console.log(JSON.stringify(out));
