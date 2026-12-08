// The Bookshelf Reader's GT actions (web/ground-truth-tasks/gt_actions.js), on small hand-built books, under Node.
// Run: node tests/test_gt_actions.mjs
import assert from 'node:assert/strict';
import * as S from '../web/ground-truth-tasks/gt_actions.js';
import { actionLog, check, readHistory, writeHistory, withWork } from '../../../web/shared/truth_actions.js';
import { straighten } from '../web/ground-truth-tasks/straighten.js';
import { rotate } from '../web/services/reading.js';

const DAY = '2026-11-17T10:00:00.000Z';
const act = (a) => ({ at: DAY, ...a });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// a book's corners from the one at its text's top left, the text upright once the picture is turned k quarter turns clockwise
const reading = (corners, k) => corners.map((_, i) => corners[(i + 4 - k) % 4]);
// what Find books and its first Read titles hand over: two standing spines and a cover, read as "Title 1", "Title 2", "Title 3"
const output = (over = {}) => ({ image: 'shelf.png', W: 400, H: 300, reader: 'tesseract', books: [
  { corners: rect(60, 40, 95, 280), view: 'spine', turn: 3, text: 'Title 1', confidence: .9, reader: 'tesseract' },
  { corners: rect(10, 20, 50, 280), view: 'spine', turn: 3, text: 'Title 2', confidence: .8, reader: 'tesseract' },
  { corners: rect(120, 100, 300, 280), view: 'cover', turn: 0, text: 'Title 3', confidence: .7, reader: 'tesseract' }], ...over });
const start = (over) => S.start(output(over));
const book = (m, id) => m.books.find((b) => b.id === id);
const doc = (m) => S.document(m);
const frozen = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };

const tests = {
  'a run gives each book an id b1, b2, b3 in the order found, with what the finder and the reader said kept as proposed'() {
    const m = start();
    assert.deepEqual(m.books.map((b) => b.id), [1, 2, 3]);
    assert.deepEqual(m.books.map((b) => b.source), ['found', 'found', 'found']);
    assert.deepEqual(book(m, 2).proposed, { corners: rect(10, 20, 50, 280), text: 'Title 2', fields: { title: 'Title 2' } });
    assert.equal(book(m, 1).verdict, null);
    assert.equal(m.noneMissed, false);
    assert.equal(m.reader, 'tesseract');
  },
  'move-corners stores the corners clockwise from the top left and sets the view from their shape'() {
    const m = start();
    const o = S.run(m, act({ type: 'move-corners', book: 1, corners: [[300, 200], [100, 100], [100, 200], [300, 100]] }));
    assert.deepEqual(book(o, 1).corners, [[100, 100], [300, 100], [300, 200], [100, 200]]);
    assert.equal(book(o, 1).view, 'cover');
    assert.equal(book(m, 1).view, 'spine', 'the model before is not changed');
  },
  'flip turns a book half a turn and marks the turn as the tagger\'s'() {
    const o = S.run(start(), act({ type: 'flip', book: 1 }));
    assert.equal(book(o, 1).turn, 1);
    assert.equal(book(o, 1).turnSet, true);
    assert.equal(book(S.run(o, act({ type: 'flip', book: 1 })), 1).turn, 3);
  },
  'set-text sets the title and marks it typed; the same title again changes nothing'() {
    const m = start(), o = S.run(m, act({ type: 'set-text', book: 1, text: 'Dune' }));
    assert.equal(book(o, 1).text, 'Dune');
    assert.equal(book(o, 1).typed, true);
    assert.deepEqual(S.run(o, act({ type: 'set-text', book: 1, text: 'Dune' })), { skip: 'nothing to change' });
  },
  'approve marks a book right, once'() {
    const o = S.run(start(), act({ type: 'approve', book: 3 }));
    assert.equal(book(o, 3).verdict, 'right');
    assert.deepEqual(S.run(o, act({ type: 'approve', book: 3 })), { skip: 'nothing to change' });
  },
  'approve carrying a title sets it as typed and marks the book right in one action, undone whole'() {
    const m = start(), o = S.run(m, act({ type: 'approve', book: 1, text: 'Dune' }));
    assert.deepEqual([book(o, 1).text, book(o, 1).typed, book(o, 1).verdict], ['Dune', true, 'right']);
    assert.deepEqual(S.run(o, act({ type: 'approve', book: 1, text: 'Dune' })), { skip: 'nothing to change' });
    assert.equal(book(S.run(o, act({ type: 'approve', book: 1, text: 'Dune II' })), 1).text, 'Dune II', 'a book already right takes a title typed since');
    assert.equal(book(S.run(m, act({ type: 'approve', book: 1, text: '' })), 1).text, '', 'a title cleared is a title typed');
    assert.equal(S.describe(act({ type: 'approve', book: 1, text: 'Dune' }), 1), 'Approved a book: Dune');
    assert.equal(S.describe(act({ type: 'approve', book: 1, text: 'Dune' }), 2), 'Approved 2 books');
    const log = actionLog(S);
    log.open({ name: 'shelf.png' }, 'shelves');
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    log.act(act({ type: 'approve', book: 1, text: 'Dune' }));
    log.undo();
    assert.deepEqual([book(log.model, 1).text, book(log.model, 1).typed, book(log.model, 1).verdict], ['Title 1', false, null]);
  },
  'add makes a book of the tagger\'s own kind of id, missed, undecided, and takes back none missed'() {
    let m = S.run(start(), act({ type: 'none-missed', on: true }));
    assert.equal(m.noneMissed, true);
    const o = S.run(m, act({ type: 'add', book: 4, corners: rect(330, 60, 380, 280) }));
    const b = book(o, 4);
    assert.deepEqual([b.source, b.verdict, b.text, b.proposed, b.view, b.turn], ['missed', null, '', null, 'spine', 0]);
    assert.equal(o.noneMissed, false);
    assert.deepEqual(S.run(o, act({ type: 'add', book: 4, corners: rect(1, 1, 2, 2) })), { skip: 'it is already there' });
    assert.equal(o.books.length, 4);
  },
  'delete takes a book away, found or added alike'() {
    const o = S.run(start(), act({ type: 'delete', book: 2 }));
    assert.deepEqual(o.books.map((b) => b.id), [1, 3]);
    assert.deepEqual(S.run(o, act({ type: 'delete', book: 2 })), { skip: 'its book is gone' });
  },
  'none-missed says it, and takes it back'() {
    const m = start();
    assert.equal(S.run(m, act({ type: 'none-missed', on: true })).noneMissed, true);
    assert.deepEqual(S.run(m, act({ type: 'none-missed', on: false })), { skip: 'nothing to change' });
  },
  'read keeps a title the tagger typed, takes the reader\'s answer otherwise, and fills proposed once'() {
    const m = start();
    const o = S.run(m, act({ type: 'read', book: 1, text: 'Again 1', confidence: .6, reader: 'lines', turn: 1 }));
    assert.deepEqual([book(o, 1).text, book(o, 1).confidence, book(o, 1).reader, book(o, 1).turn], ['Again 1', .6, 'lines', 1]);
    assert.equal(book(o, 1).proposed.text, 'Title 1', 'what was first proposed stays');
    const typed = S.run(S.run(m, act({ type: 'set-text', book: 1, text: 'Dune' })), act({ type: 'read', book: 1, text: 'Again 1', confidence: .6, reader: 'lines', turn: 1 }));
    assert.equal(book(typed, 1).text, 'Dune');
    assert.equal(book(typed, 1).turn, 1);
    assert.deepEqual(S.run(m, act({ type: 'read', book: 9, text: 'x', confidence: 1, reader: 'lines', turn: 0 })), { skip: 'its book is gone' });
    // an added book is proposed by none: what is read for it is no proposal
    const added = S.run(m, act({ type: 'add', book: 4, corners: rect(330, 60, 380, 280) }));
    assert.equal(book(S.run(added, act({ type: 'read', book: 4, text: 'Read', confidence: .5, reader: 'lines', turn: 3 })), 4).proposed, null);
  },
  'an action on a book that is gone is skipped'() {
    for (const a of [{ type: 'move-corners', corners: rect(1, 1, 5, 5) }, { type: 'flip' }, { type: 'set-text', text: 'x' }, { type: 'approve' }, { type: 'delete' }]) {
      assert.deepEqual(S.run(start(), act({ ...a, book: 9 })), { skip: 'its book is gone' }, a.type);
    }
  },
  'the document is the model alone: the photo\'s size and every book in the order they stand, its id, corners and text, and nothing of the tagger\'s work'() {
    let m = start();
    m = S.run(m, act({ type: 'approve', id: 2 }));
    m = S.run(m, act({ type: 'add', book: 4, corners: rect(330, 60, 380, 280) }));
    m = S.run(m, act({ type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }));
    const d = doc(m);
    assert.deepEqual(d, { image: { size: [400, 300] }, books: [
      { id: 1, corners: reading(rect(60, 40, 95, 280), 3), text: 'Title 1' }, { id: 2, corners: reading(rect(10, 20, 50, 280), 3), text: 'Title 2' },
      { id: 3, corners: rect(120, 100, 300, 280), text: 'Title 3' }, { id: 4, corners: rect(330, 60, 380, 280), text: '' }] },
    'each book where the model has it: the finder\'s in the order found, one added at the end');
    const less = doc(S.run(m, act({ type: 'delete', book: 2 })));
    assert.deepEqual(less.books, [d.books[0], d.books[2], d.books[3]], 'a book deleted, the others keep their ids and their places');
    assert.deepEqual(doc(start()), { ...d, books: d.books.slice(0, 3) }, 'approving and checking write nothing in it');
  },
  'the work done on a model is the ids approved and the photo checked for a missed book, and a stored model takes it back'() {
    let m = start();
    assert.deepEqual(S.work(m), { approved: [], checked: [] });
    m = S.run(S.run(m, act({ type: 'approve', id: 2 })), act({ type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }));
    const w = S.work(m);
    assert.deepEqual(w, { approved: [2], checked: [{ kind: 'missed', box: [0, 0, 400, 300] }] });
    const stored = JSON.parse(JSON.stringify(doc(m)));
    const bare = S.load(stored), back = S.load({ ...stored, work: w });
    assert.deepEqual([S.work(bare), bare.noneMissed], [{ approved: [], checked: [] }, false], 'the file alone says nothing of it');
    assert.deepEqual([S.work(back), back.noneMissed, book(back, 2).verdict, book(back, 1).verdict], [w, true, 'right', null]);
  },
  'the shell\'s approve and checked are the study\'s Right and None missed, as the actions of before were'() {
    const m = start();
    const now = S.run(m, act({ type: 'approve', id: 1, fields: { title: 'Dune' } })), was = S.run(m, act({ type: 'approve', book: 1, fields: { title: 'Dune' } }));
    assert.deepEqual(now, was);
    assert.deepEqual(S.run(now, act({ type: 'approve', id: 1 })), { skip: 'nothing to change' });
    assert.equal(book(S.run(now, act({ type: 'unapprove', id: 1 })), 1).verdict, null);
    const none = S.run(m, act({ type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }));
    assert.deepEqual(none, S.run(m, act({ type: 'none-missed', on: true })));
    assert.deepEqual(S.run(none, act({ type: 'checked', kind: 'missed', box: [0, 0, 400, 300] })), { skip: 'nothing to change' });
    assert.equal(S.run(none, act({ type: 'unchecked', kind: 'missed', box: [0, 0, 400, 300] })).noneMissed, false);
    assert.deepEqual(S.run(m, act({ type: 'checked', kind: 'misread', box: [0, 0, 400, 300] })), { skip: 'not an action of this study' });
    assert.equal(S.describe(act({ type: 'approve', id: 1, fields: { title: 'Dune' } }), 1), 'Approved a book: Dune');
    assert.equal(S.describe(act({ type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }), 1), S.describe(act({ type: 'none-missed', on: true }), 1));
    assert.equal(S.describe(act({ type: 'unchecked', kind: 'missed', box: [0, 0, 400, 300] }), 1), S.describe(act({ type: 'none-missed', on: false }), 1));
    assert.deepEqual(S.where(act({ type: 'approve', id: 3 }), m), [120, 100, 300, 280]);
    assert.equal(S.where(act({ type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }), m), null);
  },
  async 'a history is written by position, replays to its model, and gives a stored model its work'() {
    const log = actionLog(S, { now: () => DAY });
    log.open({ name: 'shelf.png' }, 'shelves');
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    const acts = [{ type: 'move-corners', book: 1, corners: rect(58, 40, 95, 281) }, { type: 'flip', book: 1 }, { type: 'set-fields', book: 1, fields: { author: 'Herbert' } },
      { type: 'swap-fields', book: 1, a: 'title', b: 'author' }, { type: 'approve', id: 1, fields: { volume: 'I' } }, { type: 'add', book: 4, corners: rect(330, 60, 380, 280) },
      { type: 'delete', book: 3 }, { type: 'approve', id: 2 }, { type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }];
    for (const a of acts) assert.ok(log.act(a).model, a.type);
    const history = await writeHistory(log.actions, { columns: S.COLUMNS });
    assert.deepEqual(history.lines.slice(2), [
      [0, 'move-corners', 1, rect(58, 40, 95, 281)], [0, 'flip', 1], [0, 'set-fields', 1, { author: 'Herbert' }], [0, 'swap-fields', 1, 'title', 'author'],
      [0, 'approve', 1, { fields: { volume: 'I' } }], [0, 'add', 4, rect(330, 60, 380, 280)], [0, 'delete', 3], [0, 'approve', 2], [0, 'checked', 'missed', 0, 0, 400, 300]]);
    const back = await readHistory(history, { columns: S.COLUMNS });
    assert.deepEqual(back.slice(1).map(({ at: _a, session: _s, ...a }) => a), acts);
    const stored = { ...JSON.parse(JSON.stringify(doc(log.model))), history };
    assert.equal((await check(S, history, stored)).replay, 'verified');
    assert.deepEqual((await withWork(S, stored)).work, { approved: [1, 2], checked: [{ kind: 'missed', box: [0, 0, 400, 300] }] });
  },
  'a file read again gives a new book an id no book of the file has; a history replayed never gives a deleted book\'s id again'() {
    const log = actionLog(S, { now: () => DAY });
    log.open({ name: 'shelf.png' }, 'shelves');
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    for (const a of [{ type: 'add', book: 4, corners: rect(1, 1, 9, 90) }, { type: 'add', book: 5, corners: rect(11, 1, 19, 90) }, { type: 'delete', book: 5 }, { type: 'delete', book: 3 }]) log.act(a);
    assert.equal(S.nextAdded(log.model), 6);
    const back = S.load(JSON.parse(JSON.stringify(doc(log.model))));
    assert.equal(S.nextAdded(back), 5, 'above the ids the file holds');
  },
  'a book added on the photo alone keeps its id when the finder then answers: the finder\'s books are numbered after it'() {
    const log = actionLog(S, { now: () => DAY });
    log.open({ name: 'shelf.png' }, 'shelves');
    log.load([...log.actions, { type: 'base', at: DAY, model: S.blank({ W: 400, H: 300 }), from: { blank: true } }]);
    const first = S.nextAdded(log.model);
    log.act({ type: 'add', book: first, corners: rect(330, 60, 380, 280) });
    log.act({ type: 'approve', id: first });
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    assert.deepEqual([first, log.model.books.map((b) => [b.id, b.source, b.verdict]), [...log.skipped], S.nextAdded(log.model)],
      [1, [[2, 'found', null], [3, 'found', null], [4, 'found', null], [1, 'missed', 'right']], [], 5]);
    // a log of before the numbers, made the same way: u1 is that first book, b1 the finder's first, u2 the next added
    const old = actionLog(S, { now: () => DAY });
    old.load([{ type: 'base', at: DAY, model: S.blank({ W: 400, H: 300 }) }, act({ type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }),
      { type: 'run', at: DAY, output: output() }, act({ type: 'approve', book: 'b1' }), act({ type: 'approve', book: 'u1' }), act({ type: 'add', book: 'u2', corners: rect(1, 1, 9, 90) })]);
    assert.deepEqual([old.model.books.map((b) => [b.id, b.verdict]), [...old.skipped]], [[[2, 'right'], [3, null], [4, null], [1, 'right'], [5, null]], []]);
  },
  'a file of the model schema of before, its books checked and none missed said in it, still loads'() {
    const v1 = { format: 'shelves-model/1', image: 'shelf.png', W: 400, H: 300, reader: 'lines', none_missed: true, next: { b: 4, u: 3 }, books: [
      { id: 'b1', corners: rect(10, 20, 50, 280), turn: 3, text: 'A', checked: true },
      { id: 'u1', corners: rect(330, 60, 380, 280), turn: 0, text: 'B / C', fields: { title: 'B', author: 'C' }, checked: false }] };
    const m = S.load(v1);
    assert.deepEqual([S.work(m), S.nextAdded(m), m.W, m.H], [{ approved: [1], checked: [{ kind: 'missed', box: [0, 0, 400, 300] }] }, 6, 400, 300]);
    // an action of a log of before names a book as that file did
    assert.deepEqual(S.run(m, act({ type: 'approve', book: 'u1' })), S.run(m, act({ type: 'approve', id: 4 })));
    assert.equal(S.run(m, act({ type: 'delete', book: 'b1' })).books.length, 1);
    assert.deepEqual(S.where(act({ type: 'flip', book: 'u1' }), m), [330, 60, 380, 280]);
    assert.deepEqual(doc(m), { image: { size: [400, 300] }, books: [{ id: 1, corners: reading(rect(10, 20, 50, 280), 3), text: 'A' },
      { id: 4, corners: rect(330, 60, 380, 280), fields: { title: 'B', author: 'C' } }] });
    // what its history says of a book the file itself decided does not change it
    assert.equal(book(S.load({ ...v1, work: { approved: [4], checked: [] } }), 4).verdict, null);
  },
  'load is the document\'s inverse: a document of the loaded model is the document'() {
    let m = start();
    m = S.run(m, act({ type: 'approve', book: 2 }));
    m = S.run(m, act({ type: 'set-text', book: 1, text: 'Dune' }));
    m = S.run(m, act({ type: 'flip', book: 3 }));
    m = S.run(m, act({ type: 'add', book: 4, corners: rect(330, 60, 380, 280) }));
    m = S.run(m, act({ type: 'none-missed', on: true }));
    const d = doc(m), back = S.load({ ...JSON.parse(JSON.stringify(d)), work: S.work(m) });
    assert.deepEqual([doc(back), S.work(back)], [d, S.work(m)]);
    assert.equal(S.run(back, act({ type: 'delete', book: 4 })).books.length, 3, 'its ids are the file\'s');
    // the next ids are above those the file holds, so a book added after the file is loaded takes a free id
    const more = S.run(back, act({ type: 'add', book: S.nextAdded(back), corners: rect(1, 1, 9, 90) }));
    assert.equal(new Set(more.books.map((b) => b.id)).size, 5);
  },
  'a file from before the ids is loaded: the books given ids in order, only the books marked right there'() {
    const old = { image: 'shelf.png', W: 400, H: 300, reader: 'lines', books: [
      { source: 'found', verdict: 'right', corners: rect(10, 20, 50, 280), turn: 3, text: 'A', proposed: { corners: rect(10, 20, 50, 280), text: 'a' } },
      { source: 'missed', verdict: 'right', corners: rect(330, 60, 380, 280), turn: 0, text: 'B' }] };
    const m = S.load(old);
    assert.deepEqual(m.books.map((b) => [b.id, b.verdict, b.text, b.source]), [[1, 'right', 'A', 'found'], [2, 'right', 'B', 'missed']]);
    assert.equal(m.noneMissed, true, 'a file that was submitted had said none was missed');
    assert.equal(S.nextAdded(m), 3);
    // a book a person added is numbered after every book the finder found, wherever the file lists it; each keeps its place
    const mixed = S.load({ ...old, books: [old.books[1], old.books[0], { ...old.books[0], text: 'C' }] });
    assert.deepEqual([mixed.books.map((b) => [b.id, b.text]), mixed.found, S.nextAdded(mixed)], [[[3, 'B'], [1, 'A'], [2, 'C']], 2, 4]);
  },
  'every action undone and redone through the action log gives an equal document, step by step'() {
    const log = actionLog(S);
    log.open({ name: 'shelf.png' }, 'shelves');
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    const state = () => [doc(log.model), S.work(log.model)];
    const docs = [state()];
    const acts = [
      { type: 'move-corners', book: 1, corners: rect(58, 40, 95, 281) }, { type: 'flip', book: 1 }, { type: 'set-text', book: 1, text: 'Dune' },
      { type: 'set-fields', book: 1, fields: { author: 'Herbert' } }, { type: 'swap-fields', book: 1, a: 'title', b: 'author' },
      { type: 'approve', book: 1 }, { type: 'read', book: 2, text: 'Re', confidence: .4, reader: 'lines', turn: 1 },
      { type: 'add', book: 4, corners: rect(330, 60, 380, 280) }, { type: 'delete', book: 3 }, { type: 'none-missed', on: true }];
    for (const a of acts) { assert.ok(log.act(act(a)).model, a.type); docs.push(state()); }
    assert.equal(new Set(docs.map((d) => JSON.stringify(d))).size, docs.length, 'every action changed the document or the work done on it');
    for (let k = acts.length; k > 0; k--) { log.undo(); assert.deepEqual(state(), docs[k - 1], `undone ${acts[k - 1].type}`); }
    for (let k = 1; k <= acts.length; k++) { log.redo(); assert.deepEqual(state(), docs[k], `redone ${acts[k - 1].type}`); }
  },
  'no model is changed in place'() {
    let m = frozen(start());
    for (const a of [{ type: 'move-corners', book: 1, corners: rect(1, 1, 9, 90) }, { type: 'flip', book: 1 }, { type: 'set-text', book: 1, text: 'x' }, { type: 'approve', book: 1 },
      { type: 'add', book: 4, corners: rect(330, 60, 380, 280) }, { type: 'read', book: 1, text: 'y', confidence: 1, reader: 'lines', turn: 0 }, { type: 'none-missed', on: true }, { type: 'delete', book: 2 },
      { type: 'set-fields', book: 1, fields: { author: 'z' } }, { type: 'swap-fields', book: 1, a: 'title', b: 'author' }]) {
      m = frozen(S.run(m, act(a)));
    }
  },
  'where is the book\'s box in image pixels, and null once the book is gone'() {
    const m = start();
    assert.deepEqual(S.where(act({ type: 'approve', book: 3 }), m), [120, 100, 300, 280]);
    assert.deepEqual(S.where(act({ type: 'flip', book: 1 }), m), [60, 40, 95, 280]);
    assert.equal(S.where(act({ type: 'delete', book: 2 }), S.run(m, act({ type: 'delete', book: 2 }))), null);
    assert.equal(S.where(act({ type: 'none-missed', on: true }), m), null);
    assert.equal(S.where(act({ type: 'run' }), m), null);
  },
  'describe reads every action'() {
    for (const a of [{ type: 'move-corners', book: 1 }, { type: 'flip', book: 1 }, { type: 'set-text', book: 1, text: 'Dune' }, { type: 'approve', book: 1 },
      { type: 'add', book: 4 }, { type: 'delete', book: 1 }, { type: 'none-missed', on: true }, { type: 'none-missed', on: false }, { type: 'read', book: 1, text: 'x' },
      { type: 'set-fields', book: 1, fields: { author: 'x' } }, { type: 'swap-fields', book: 1, a: 'title', b: 'author' }]) {
      const one = S.describe(act(a), 1), many = S.describe(act(a), 3);
      assert.ok(one && one !== a.type && many !== one, a.type);
    }
    assert.equal(S.describe(act({ type: 'set-text', book: 1, text: 'Dune' }), 1), 'Set a title: Dune');
    assert.equal(S.describe({ type: 'run', output: output() }), '3 books');
  },
  'set-fields sets each field given, marks it typed, keeps the others, and an empty one removes the field'() {
    const m = start(), o = S.run(m, act({ type: 'set-fields', book: 1, fields: { author: 'Frank Herbert', volume: 'II' } }));
    const b = book(o, 1);
    assert.deepEqual(b.fields, { title: 'Title 1', author: 'Frank Herbert', volume: 'II' });
    assert.equal(b.text, 'Title 1 / Frank Herbert / II', 'the text is every field joined, in the fields\' order');
    assert.deepEqual([b.typed, b.typedFields], [true, { author: true, volume: true }]);
    const cleared = book(S.run(o, act({ type: 'set-fields', book: 1, fields: { volume: '' } })), 1);
    assert.deepEqual(cleared.fields, { title: 'Title 1', author: 'Frank Herbert' });
    assert.deepEqual(S.run(o, act({ type: 'set-fields', book: 1, fields: { author: 'Frank Herbert' } })), { skip: 'nothing to change' });
    assert.equal(S.describe(act({ type: 'set-fields', book: 1, fields: { author: 'Frank Herbert' } }), 1), 'Set an author: Frank Herbert');
    assert.equal(S.describe(act({ type: 'set-fields', book: 1, fields: { library: '' } }), 1), 'Cleared a library mark');
  },
  'set-text, as logs kept before the fields hold it, sets the title field'() {
    const o = S.run(S.run(start(), act({ type: 'set-fields', book: 1, fields: { author: 'A' } })), act({ type: 'set-text', book: 1, text: 'Dune' }));
    assert.deepEqual(book(o, 1).fields, { title: 'Dune', author: 'A' });
  },
  'swap-fields exchanges two fields\' text and regions, both then typed, and is its own inverse'() {
    const m = start({ books: [{ ...output().books[0], text: 'Herbert / Dune', fields: { title: 'Herbert', author: 'Dune' }, regions: { title: [0, 0, 1, .5], author: [0, .5, 1, 1] } }] });
    const o = S.run(m, act({ type: 'swap-fields', book: 1, a: 'title', b: 'author' }));
    assert.deepEqual([book(o, 1).fields, book(o, 1).regions], [{ title: 'Dune', author: 'Herbert' }, { title: [0, .5, 1, 1], author: [0, 0, 1, .5] }]);
    assert.deepEqual(book(o, 1).typedFields, { title: true, author: true });
    assert.deepEqual(book(S.run(o, act({ type: 'swap-fields', book: 1, a: 'title', b: 'author' })), 1).fields, book(m, 1).fields);
    const one = S.run(m, act({ type: 'swap-fields', book: 1, a: 'author', b: 'publisher' }));
    assert.deepEqual(book(one, 1).fields, { title: 'Herbert', publisher: 'Dune' }, 'swapped with an empty field, the text moves');
    assert.deepEqual(S.run(m, act({ type: 'swap-fields', book: 1, a: 'volume', b: 'library' })), { skip: 'nothing to change' });
    assert.equal(S.describe(act({ type: 'swap-fields', book: 1, a: 'title', b: 'author' }), 1), 'Swapped the title and the author');
  },
  'approve carrying fields sets them and marks the book right in one action'() {
    const o = S.run(start(), act({ type: 'approve', book: 1, fields: { title: 'Dune', author: 'Herbert' } }));
    assert.deepEqual([book(o, 1).fields, book(o, 1).verdict], [{ title: 'Dune', author: 'Herbert' }, 'right']);
  },
  'read lands field by field, never over one the tagger typed, and proposes the fields once'() {
    const m = S.run(start(), act({ type: 'set-fields', book: 1, fields: { author: 'Herbert' } }));
    const o = S.run(m, act({ type: 'read', book: 1, text: 'Dune / Frank / 3', fields: { title: 'Dune', author: 'Frank', volume: '3' }, regions: { title: [0, 0, 1, .4], author: [0, .4, 1, .8], volume: [0, .8, 1, 1] }, confidence: .6, reader: 'lines', turn: 1 }));
    assert.deepEqual(book(o, 1).fields, { title: 'Dune', author: 'Herbert', volume: '3' });
    assert.deepEqual(book(o, 1).regions, { title: [0, 0, 1, .4], volume: [0, .8, 1, 1] }, 'a typed field keeps no region of the reader\'s');
    assert.deepEqual(book(o, 1).proposed.fields, { title: 'Title 1' }, 'what was first proposed stays');
  },
  'the file keeps no turn: a book\'s corners are listed from its text\'s top left, and its regions are shares of it as it reads'() {
    const corners = [[100, 50], [140, 60], [120, 260], [80, 250]], region = { title: [.1, .2, .9, .5] };
    // the same share of the book once it is turned each number of quarter turns clockwise
    const shares = [[.1, .2, .9, .5], [.5, .1, .8, .9], [.1, .5, .9, .8], [.2, .1, .5, .9]];
    for (const k of [0, 1, 2, 3]) {
      const old = { format: 'shelves-model/1', W: 400, H: 300, books: [{ id: 'b1', corners, turn: k, text: 'A / B', fields: { title: 'A', author: 'B' }, regions: region, checked: true }] };
      const m = S.load(old), [b] = doc(m).books;
      assert.deepEqual([b.corners, 'turn' in b], [reading(corners, k), false], `turn ${k}`);
      b.regions.title.forEach((v, i) => assert.ok(Math.abs(v - shares[k][i]) < 1e-12, `turn ${k}: ${b.regions.title}`));
      const back = S.load(JSON.parse(JSON.stringify(doc(m))));
      assert.deepEqual([book(back, 1).corners, book(back, 1).turn, book(back, 1).view], [corners, k, 'spine'], `read again, turn ${k}`);
      Object.entries(book(back, 1).regions.title).forEach(([i, v]) => assert.ok(Math.abs(v - region.title[i]) < 1e-12, `read again, turn ${k}`));
      assert.deepEqual(doc(back), doc(m));
    }
  },
  'the book\'s upright picture is the same from the corners the file lists as from the picture\'s corners and the turn'() {
    const W = 64, H = 48, planes = Uint8Array.from({ length: W * H * 3 }, (_, i) => (i * 7919 + (i >> 5) * 31) % 256), image = { W, H, planes };
    const boxes = [rect(10, 8, 30, 40), [[20.3, 5.7], [41.9, 11.2], [30.4, 40.6], [8.2, 35.1]], [[5, 5], [50, 12], [47, 30], [9, 41]], rect(-6, 10, 20, 30)];
    let seen = 0;
    for (const corners of boxes) for (const k of [0, 1, 2, 3]) {
      const m = S.load({ books: [{ id: 1, corners, turn: k, text: 'A', checked: true }] });
      const was = rotate(straighten(image, corners), k), now = straighten(image, doc(m).books[0].corners);
      assert.deepEqual([now.width, now.height], [was.width, was.height]);
      assert.deepEqual(now.data, was.data, `${JSON.stringify(corners)} at turn ${k}`);
      seen++;
    }
    assert.equal(seen, 16);
  },
  'flip lists the file\'s corners from the opposite one'() {
    const m = start(), o = S.run(m, act({ type: 'flip', book: 3 }));
    const [a, b, c, d] = doc(m).books[2].corners;
    assert.deepEqual(doc(o).books[2].corners, [c, d, a, b]);
  },
  'a run\'s books listed from their text\'s top left, with no turn, are the books of one that gave the turn'() {
    const turned = { title: [.5, .1, .8, .9] }, first = { title: [.1, .2, .9, .5] };
    const old = output({ books: [{ ...output().books[0], turn: 1, text: 'A / B', fields: { title: 'A', author: 'B' }, regions: first }, output().books[2]] });
    const now = { ...old, books: old.books.map(({ turn, ...b }) => ({ ...b, corners: reading(b.corners, turn), ...(b.regions ? { regions: turned } : {}) })) };
    const [was, is] = [S.start(old), S.start(now)];
    assert.deepEqual([is.books[0].corners, is.books[0].turn, is.books[1].turn], [was.books[0].corners, 1, 0]);
    is.books[0].regions.title.forEach((v, i) => assert.ok(Math.abs(v - first.title[i]) < 1e-12));
    assert.deepEqual(doc(is).books.map((b) => b.corners), doc(was).books.map((b) => b.corners));
  },
  'a book with a title alone writes no fields; one with more fields writes them and its regions'() {
    let m = start({ books: [{ ...output().books[0], text: 'Dune / Herbert', fields: { title: 'Dune', author: 'Herbert' }, regions: { title: [0, 0, 1, .5] } }, output().books[1]] });
    const d = doc(m);
    const [b1, b2] = d.books;
    assert.deepEqual(Object.keys(b2).sort(), ['corners', 'id', 'text']);
    assert.deepEqual([b1.fields, 'text' in b1, b1.regions], [{ title: 'Dune', author: 'Herbert' }, false, { title: [0, 0, .5, 1] }], 'a region is a share of the book as its text reads');
    m = S.run(m, act({ type: 'swap-fields', book: 1, a: 'title', b: 'author' }));
    const back = S.load(JSON.parse(JSON.stringify(doc(m))));
    assert.deepEqual(doc(back), doc(m));
    assert.deepEqual(book(back, 1).typedFields, { title: true, author: true }, 'a field the file holds is the tagger\'s, so reading again does not take it');
  },
  'a file of before the model schema still loads: what was proposed is kept, a book marked wrong is no book, and b1 is book 1, u1 a person\'s first'() {
    const old = { image: 'shelf.png', W: 400, H: 300, reader: 'lines', none_missed: false, next: { b: 4, u: 2 }, books: [
      { id: 'b1', source: 'found', verdict: 'right', corners: rect(10, 20, 50, 280), turn: 3, text: 'B / C', fields: { title: 'B', author: 'C' }, proposed: { corners: rect(10, 20, 50, 280), text: 'B' } },
      { id: 'b3', source: 'found', verdict: 'wrong', corners: rect(120, 100, 300, 280), turn: 0, text: '' },
      { id: 'u1', source: 'missed', verdict: null, corners: rect(330, 60, 380, 280), turn: 0, text: 'D' }] };
    const m = S.load(old);
    assert.deepEqual(m.books.map((b) => [b.id, b.verdict, b.source]), [[1, 'right', 'found'], [4, null, 'missed']]);
    assert.deepEqual([book(m, 1).proposed.text, book(m, 1).typedFields], ['B', { author: true }], 'a field unlike the proposal is the tagger\'s');
    assert.deepEqual(S.work(m).approved, [1]);
  },
  'a check against the document it replays to says verified'() {
    return check(S, [{ type: 'open', at: DAY }, { type: 'run', at: DAY, output: output() }, act({ type: 'approve', book: 1 })],
      doc(S.run(start(), act({ type: 'approve', book: 1 }))), { now: () => DAY }).then((r) => assert.equal(r.replay, 'verified'));
  },
};

tests['the model is final once every book is right and none was missed (req/shell/ground-truth/final)'] = () => {
  let m = start();
  assert.equal(S.final(m), false, 'the finder\'s books alone are not final');
  for (const id of [1, 2]) m = S.run(m, act({ type: 'approve', book: id }));
  assert.equal(S.final(S.run(m, act({ type: 'none-missed', on: true }))), false, 'a book still open is not final');
  m = S.run(S.run(m, act({ type: 'delete', book: 3 })), act({ type: 'none-missed', on: true }));
  assert.equal(S.final(m), true, 'every book right or taken out, and none missed');
  assert.equal(S.final(S.run(m, act({ type: 'none-missed', on: false }))), false, 'not until none is missed');
  assert.equal(S.final(S.load(S.blank({ image: 'shelf.png', W: 400, H: 300 }))), false, 'a photo with no book is never final');
};

let n = 0;
for (const [name, fn] of Object.entries(tests)) { await fn(); n++; console.log('ok', name); }
assert.equal(n, Object.keys(tests).length);
