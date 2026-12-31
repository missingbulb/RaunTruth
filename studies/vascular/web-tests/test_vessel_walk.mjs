// The walk through the vascular study's tasks (web/model/walk.js) over a history that answers later, as the page's does
// from the sandbox (req/vascular/truth/tasks): each answer moves the walk on from the model it made, and none moves it
// where the page did not take it. Run: node studies/vascular/web-tests/test_vessel_walk.mjs
import assert from 'node:assert/strict';
import { run as made } from '../web/model/gt_actions.js';
import * as Mo from '../web/model/model.js';
import * as Walk from '../web/model/walk.js';
import { areaAt, box } from '../../../web/models/gt_areas.js';
import { vesselModel } from './drawn_models.mjs';

// two low-confidence vessels, a junction of three sure ones beside them, all in the first of the field's two by two areas
const model = () => Mo.identify(Mo.parse(vesselModel({ nodes: [[1, 5, 5], [2, 20, 5], [3, 35, 5], [4, 20, 20], [5, 5, 30], [6, 20, 30], [7, 5, 40], [8, 20, 40]],
  edges: [{ id: 1, a: 1, b: 2 }, { id: 2, a: 2, b: 3 }, { id: 3, a: 2, b: 4 }, { id: 4, a: 5, b: 6, probability: .2 }, { id: 5, a: 7, b: 8, probability: .3 }] })));
const onIn = (n, reads = () => 3) => ({ areas: { count: () => n, areaAt: (x, y) => areaAt(x, y, n), box: (a, W, H) => box(a, n, W, H) }, zum: 1, read: reads });

// a history whose answer comes a turn later, as one asked by a message does; refuse: the page takes nothing
function history({ refuse = false, n = 2, reads } = {}) {
  const on = onIn(n, reads), h = { m: model(), walk: Walk.fresh(), acts: [], on };
  h.io = { model: () => h.m, walk: () => h.walk, set: (w) => { h.walk = w; }, offer() {},
    async act(a) { await new Promise((ok) => setImmediate(ok)); if (refuse) return false; h.acts.push(a); h.m = made(h.m, { at: '2026-11-17T10:00:00.000Z', ...a }); return true; } };
  Walk.go(h.io, on, 0);
  return h;
}
const now = (h) => ({ step: Walk.stepNow(h.m, h.walk, h.on), key: Walk.current(h.m, h.walk, h.on)?.key ?? null });
const keyOf = (h, k) => Walk.itemsOf(h.m, h.on).vessels.filter(Walk.doubtful)[k].key;
const decided = (h, verdict = 'accepted') => { const v = Walk.current(h.m, h.walk, h.on); return Walk.answered(h.io, h.on, { type: 'decide', segments: Walk.ids(h.m, v), verdict }); };

const tests = {
  async 'an answer moves on to the next item once the page has taken it'() {
    const h = history(), [first, second] = [0, 1].map((k) => keyOf(h, k));
    assert.deepEqual(now(h), { step: 'doubts', key: first });
    await decided(h);
    assert.deepEqual([now(h), h.walk.key], [{ step: 'doubts', key: second }, second]);
    await decided(h);
    assert.equal(now(h).step, 'junctions', 'the last doubt answered, the area\'s next task opens');
  },
  async 'an answer the page did not take leaves the walk on its item'() {
    const h = history({ refuse: true }), at = h.walk;
    await decided(h);
    assert.equal(h.walk, at);
  },
  async 'an answer the model holds already sends nothing and moves on all the same'() {
    const h = history();
    h.walk = { ...h.walk, step: 'doubts', key: keyOf(h, 0) };
    await decided(h);
    h.walk = { ...h.walk, step: 'doubts', key: keyOf(h, 0) };
    await decided(h);
    assert.deepEqual([h.acts.length, now(h).key], [1, keyOf(h, 1)]);
  },
  async 'the look over an area done, its task closes; the area done, the walk goes on to the next area'() {
    const h = history();
    await decided(h, 'rejected'); await decided(h, 'rejected');
    await Walk.answered(h.io, h.on, { type: 'check-junction', node: 2, on: true });
    assert.equal(now(h).step, 'missed');
    await Walk.stepButton(h.io, h.on);
    assert.equal(now(h).step, 'vessels');
    for (let k = 0; k < 3; k++) await Walk.agreed(h.io, h.on, h.m, Walk.current(h.m, h.walk, h.on));
    assert.deepEqual([now(h).key, h.walk.area], [null, 0], 'every vessel has its width');
    await Walk.stepButton(h.io, h.on);
    assert.deepEqual([h.walk.area, Walk.done(h.m, 0, h.on), h.acts.at(-1).type], [1, true, 'area-done']);
  },
  async 'no width is said before the stack is read across the vessel, which the algorithm\'s alone does not stand for'() {
    const h = history({ reads: () => undefined }), v = Walk.itemsOf(h.m, h.on).vessels.find((x) => !Walk.doubtful(x));
    assert.equal(Walk.pointNow(h.m, v, v.points[0], h.walk, h.on).um, null);
    await Walk.agreed(h.io, h.on, h.m, v);
    assert.deepEqual(h.acts, []);
    const none = Walk.pointNow(h.m, v, v.points[0], h.walk, onIn(2, () => null));
    assert.deepEqual([none.um, none.how], [4, 'nudge'], 'read, and no clear edges: the algorithm\'s');
  },
};

for (const [name, fn] of Object.entries(tests)) { await fn(); console.log('ok', name); }
