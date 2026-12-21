// The vascular study's right-click menu (web/context-menu/menu3d.js, menuAnswers in web/model/walk.js), on a small drawn
// model, under Node: an item for another kind of thing than the one clicked is not on the menu; one for this kind that
// does not apply now stays, greyed, saying why (req/vascular/model/correct, req/vascular/truth/menu).
// Run: node web-tests/test_vessel_menu.mjs
import assert from 'node:assert/strict';
import * as Mo from '../web/model/model.js';
import { fresh, menuAnswers } from '../web/model/walk.js';
import { menuItems } from '../web/context-menu/menu3d.js';

// a vessel 1 - 7 - 2 with a curve point 7, a junction at 2 where it meets 2 - 3 and 2 - 4, and a low-confidence vessel 5 - 6
const EDGES = [{ a: 1, b: 2, state: 'vessel', via: [{ x: 10, y: 4, z: 0, r: 2 }] }, { a: 2, b: 3, state: 'vessel', via: [] },
  { a: 2, b: 4, state: 'vessel', via: [] }, { a: 5, b: 6, state: 'vessel', probability: .3, via: [] }];
const model = (over = {}) => Mo.parse({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1,
  nodes: [[1, 0, 0], [2, 20, 0], [3, 20, 20], [4, 40, 0], [5, 60, 60], [6, 80, 60]].map(([id, x, y]) => ({ id, x, y, z: 0, r: 2 })),
  edges: EDGES, ...over });
const TIP = { node: 1 }, BEND = { node: 7 }, JUNCTION = { node: 2 }, LINE = { segment: 2, t: .5 }, DOUBT = { segment: 4, t: .5 };
// the whole field one area, its steps not yet done
const on = { areas: { count: () => 1, areaAt: () => 0, box: () => [0, 0, 100, 100] }, zum: 1, pixels: null };
const nothing = () => null;

// the menu at h, as the view lends it, the handles shown: each item's label to its why, or '' where it acts
function menu(m, h, editing = true) {
  const io = { model: () => m, walk: () => fresh(), act: nothing, set: nothing, offer: nothing };
  const k = { model: m, zScale: 1, editing: () => editing, handles: () => true, waiting: (x) => x.segment != null && Mo.unanswered(m.segments[x.segment]),
    act: nothing, ref: (x) => x, lookAt: nothing, splitAt: nothing, answers: (x) => menuAnswers(io, on, x) };
  return Object.fromEntries(menuItems(h, k).filter((x) => 'label' in x).map((x) => [x.label, 'run' in x ? '' : x.why]));
}
const labels = (o) => Object.keys(o);
const LOOK = 'Look at it from the side: crossing or split?', CROSS = 'Wrong junction: these vessels cross, split them';
const BENDS = 'Remove this point: its two lines become one', TIP_DEL = 'Delete this tip and its segment', POINT_DEL = 'Delete this point and its segments';

const tests = {
  'on a sure vessel\'s line, the line\'s edits, its verdicts and widths; no edit of a point, no junction\'s or doubt\'s item'() {
    const at = menu(model(), LINE);
    for (const l of ['Approve this vessel (A)', 'Decline this vessel (D)', 'Delete this segment', 'Split this segment here', 'Add a curve point here', "Can't tell this width"])
      assert.equal(at[l], '', `${l} acts on the line: ${JSON.stringify(at)}`);
    for (const l of [LOOK, CROSS, BENDS, TIP_DEL, POINT_DEL, 'Keep', 'Reject', 'Junction', "Can't tell", 'Take back the verdict'])
      assert.ok(!(l in at), `no ${l} on a sure vessel's line: ${labels(at)}`);
  },
  'on a tip, its delete; no edit of a line, no verdict, no junction\'s item, no bend\'s'() {
    const at = menu(model(), TIP);
    assert.equal(at[TIP_DEL], '');
    for (const l of ['Delete this segment', 'Split this segment here', 'Add a curve point here', BENDS, LOOK, CROSS, 'Approve this vessel (A)', 'Decline this vessel (D)', 'Junction'])
      assert.ok(!(l in at), `no ${l} on a tip: ${labels(at)}`);
  },
  'on a point between two lines, Remove this point and its delete; no junction\'s item'() {
    const at = menu(model(), BEND);
    assert.equal(at[BENDS], ''); assert.equal(at[POINT_DEL], '');
    for (const l of [LOOK, CROSS, 'Junction', "Can't tell", 'Take back the verdict'])
      assert.ok(!(l in at), `no ${l} on a bend: ${labels(at)}`);
  },
  'on a junction, its look, its split and its answers, Take back greyed until judged; no width, no bend'() {
    const at = menu(model(), JUNCTION);
    for (const l of [LOOK, CROSS, 'Junction', "Can't tell", POINT_DEL]) assert.equal(at[l], '', l);
    assert.ok(at['Take back the verdict'], `Take back the verdict greyed, saying why: ${JSON.stringify(at)}`);
    for (const l of [BENDS, 'Agree with this width', "Can't tell this width", 'Keep', 'Reject', 'Delete this segment'])
      assert.ok(!(l in at), `no ${l} on a junction: ${labels(at)}`);
    const judged = menu(model({ checked_junctions: [2] }), JUNCTION);
    assert.ok(judged.Junction && judged['Take back the verdict'] === '', `judged, Junction greyed and Take back on: ${JSON.stringify(judged)}`);
  },
  'Keep and Reject on a low-confidence vessel alone'() {
    const at = menu(model(), DOUBT);
    assert.equal(at.Keep, ''); assert.equal(at.Reject, '');
    assert.ok(!('Keep' in menu(model(), LINE)) && !('Reject' in menu(model(), LINE)));
  },
  'a declined vessel keeps its verdicts and its widths, greyed, saying why'() {
    const at = menu(model({ edges: EDGES.map((e, i) => (i === 3 ? { ...e, state: 'rejected' } : e)) }), DOUBT);
    for (const l of ['Approve this vessel (A)', 'Decline this vessel (D)', 'Agree with this width', "Can't tell this width"])
      assert.ok(at[l], `${l} greyed with why: ${JSON.stringify(at)}`);
  },
  'in an area, Nothing else missing on and Area done greyed while a step of it is open'() {
    const at = menu(model(), LINE);
    assert.equal(at['Nothing else missing'], '');
    assert.ok(at['Tile done'], JSON.stringify(at));
  },
  'in view mode, the look from the side at a junction, and nothing elsewhere'() {
    assert.deepEqual(labels(menu(model(), JUNCTION, false)), [LOOK]);
    for (const h of [LINE, BEND, TIP]) assert.deepEqual(labels(menu(model(), h, false)), [], JSON.stringify(h));
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
}
process.exit(failed ? 1 : 0);
