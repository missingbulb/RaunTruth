// The NoR Finder's files of before nor/2 written again as files of now (dev/tools/model-migration/), on files made here
// as the page of each format wrote them; printed as JSON for test_nor_migration.py.
import * as N from '../web/ground-truth-tasks/gt_actions.js';
import * as how from '../../../dev/tools/model-migration/nor.mjs';
import { migrate } from '../../../dev/tools/model-migration/migrate.mjs';
import { check, readHistory, replay, withWork, writeHistory, modelOf } from '../../../web/shared/truth_actions.js';
import { parseModel } from '../../../web/shared/model_file.js';

const AT = '2026-11-20T08:00:00.000Z', WHO = { by: 'b@y.org', session: AT };
const seg = (x, y, a) => [[x - a / 2, y], [x + a / 2, y]];
const linesAt = (x, y) => ({ length: seg(x, y, 10), red: seg(x, y, 4), width: [[x, y - 2], [x, y + 2]] });
const cand = (i, x, y, fail = null) => ({ i, n: i + 1, x, y, bb: [x - 5, y - 2, x + 5, y + 2], lines: linesAt(x, y), m: { length: 10, red_length: 4, width: 4, red_over_length: .4, length_over_width: 2.5 }, fail });
const IMAGE = { name: 'slide.tif', sha256: 'ab'.repeat(32), width: 400, height: 300, um_per_px: .17, location: { source: 'drive', id: 'D1' } };
const output = N.identify({ image: IMAGE, finder: 'tl', finder_settings: {}, filters: { values: {}, off: [] }, numbered: 5,
  cands: [cand(0, 10, 10), cand(1, 50, 50, 'dim'), cand(2, 80, 80), cand(3, 30, 70), cand(4, 150, 40, 'short')] });

// what a person did, as the page of before said it
const said = [
  { type: 'approve', cand: 'c1' }, { type: 'delete', cand: 'c3' }, { type: 'set-lines', cand: 'c4', lines: { length: seg(30, 70, 14) } },
  { type: 'approve', cand: 'c4' }, { type: 'undecide', cand: 'c4' }, { type: 'approve', cand: 'c2' },
  { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) }, { type: 'approve', cand: 'u1' },
  { type: 'check-area', area: 0, grid: 2, box: [0, 0, 200, 150], on: true }, { type: 'check-area', area: 1, grid: 2, box: [200, 0, 400, 150], on: true },
  { type: 'check-area', area: 1, grid: 2, box: [200, 0, 400, 150], on: false },
].map((a) => ({ ...a, at: AT, ...WHO }));
const old = [{ type: 'run', at: AT, ...WHO, algorithm: { key: 'tl', params: { reach: 2 } }, version: 3, output }, ...said];
const m = replay(N, old).model;

// the files of before: /4, the page's own model with its verdicts and checks; nor-model/1, the NoRs there, checked or not
const four = { format: 'norfinder-ground-truth/4', image: m.meta.image, size: m.meta.size, finder: m.meta.finder, finder_settings: m.meta.finder_settings,
  filters: m.meta.filters, numbered: m.meta.numbered, candidates: m.cands, added: m.added, checked: m.checked, next: { c: m.nextC, u: m.nextU } };
const one = { format: 'nor-model/1', image: IMAGE, created: AT, tagger: 'b@y.org', checked_areas: [[0, 0, 200, 150]], nors: [
  { id: 'c1', x: 10, y: 10, checked: true, lines: linesAt(10, 10) }, { id: 'c4', x: 30, y: 70, checked: false, lines: linesAt(30, 70) },
  { id: 'u1', checked: true, lines: linesAt(200, 100) }, { id: 'c7', x: 300, y: 200, checked: true }] };

const out = {};
async function told(name, doc) {
  const text = await migrate('nor', N, JSON.stringify(doc), how);
  const raw = JSON.parse(text), back = parseModel(text), read = await check(N, back.history, back);
  const actions = await readHistory(back.history, { columns: N.COLUMNS });
  out[name] = { raw, replay: read.replay, work: N.work(N.load(modelOf(await withWork(N, back)))), types: actions.map((a) => a.type) };
}
await told('logged', { ...JSON.parse(JSON.stringify(four)), history: await writeHistory(old) });
await told('bare', one);
out.wrong = await migrate('nor', N, JSON.stringify({ ...JSON.parse(JSON.stringify(four)), added: [], history: await writeHistory(old) }), how).then(() => null, (e) => String(e));
console.log(JSON.stringify(out));
