// The Bookshelf Reader's GT actions (web/ground-truth-tasks/gt_actions.js), on small hand-built books, under Node.
// Run: node tests/test_gt_actions.mjs
import assert from 'node:assert/strict';
import * as S from '../web/ground-truth-tasks/gt_actions.js';
import { actionLog, check } from '../../../web/shared/truth_actions.js';

const DAY = '2026-11-17T10:00:00.000Z';
const act = (a) => ({ at: DAY, ...a });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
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
    assert.deepEqual(m.books.map((b) => b.id), ['b1', 'b2', 'b3']);
    assert.deepEqual(m.books.map((b) => b.source), ['found', 'found', 'found']);
    assert.deepEqual(book(m, 'b2').proposed, { corners: rect(10, 20, 50, 280), text: 'Title 2', fields: { title: 'Title 2' } });
    assert.equal(book(m, 'b1').verdict, null);
    assert.equal(m.noneMissed, false);
    assert.equal(m.reader, 'tesseract');
  },
  'move-corners stores the corners clockwise from the top left and sets the view from their shape'() {
    const m = start();
    const o = S.run(m, act({ type: 'move-corners', book: 'b1', corners: [[300, 200], [100, 100], [100, 200], [300, 100]] }));
    assert.deepEqual(book(o, 'b1').corners, [[100, 100], [300, 100], [300, 200], [100, 200]]);
    assert.equal(book(o, 'b1').view, 'cover');
    assert.equal(book(m, 'b1').view, 'spine', 'the model before is not changed');
  },
  'flip turns a book half a turn and marks the turn as the tagger\'s'() {
    const o = S.run(start(), act({ type: 'flip', book: 'b1' }));
    assert.equal(book(o, 'b1').turn, 1);
    assert.equal(book(o, 'b1').turnSet, true);
    assert.equal(book(S.run(o, act({ type: 'flip', book: 'b1' })), 'b1').turn, 3);
  },
  'set-text sets the title and marks it typed; the same title again changes nothing'() {
    const m = start(), o = S.run(m, act({ type: 'set-text', book: 'b1', text: 'Dune' }));
    assert.equal(book(o, 'b1').text, 'Dune');
    assert.equal(book(o, 'b1').typed, true);
    assert.deepEqual(S.run(o, act({ type: 'set-text', book: 'b1', text: 'Dune' })), { skip: 'nothing to change' });
  },
  'approve marks a book right, once'() {
    const o = S.run(start(), act({ type: 'approve', book: 'b3' }));
    assert.equal(book(o, 'b3').verdict, 'right');
    assert.deepEqual(S.run(o, act({ type: 'approve', book: 'b3' })), { skip: 'nothing to change' });
  },
  'approve carrying a title sets it as typed and marks the book right in one action, undone whole'() {
    const m = start(), o = S.run(m, act({ type: 'approve', book: 'b1', text: 'Dune' }));
    assert.deepEqual([book(o, 'b1').text, book(o, 'b1').typed, book(o, 'b1').verdict], ['Dune', true, 'right']);
    assert.deepEqual(S.run(o, act({ type: 'approve', book: 'b1', text: 'Dune' })), { skip: 'nothing to change' });
    assert.equal(book(S.run(o, act({ type: 'approve', book: 'b1', text: 'Dune II' })), 'b1').text, 'Dune II', 'a book already right takes a title typed since');
    assert.equal(book(S.run(m, act({ type: 'approve', book: 'b1', text: '' })), 'b1').text, '', 'a title cleared is a title typed');
    assert.equal(S.describe(act({ type: 'approve', book: 'b1', text: 'Dune' }), 1), 'Approved a book: Dune');
    assert.equal(S.describe(act({ type: 'approve', book: 'b1', text: 'Dune' }), 2), 'Approved 2 books');
    const log = actionLog(S);
    log.open({ name: 'shelf.png' }, 'shelves');
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    log.act(act({ type: 'approve', book: 'b1', text: 'Dune' }));
    log.undo();
    assert.deepEqual([book(log.model, 'b1').text, book(log.model, 'b1').typed, book(log.model, 'b1').verdict], ['Title 1', false, null]);
  },
  'add makes a book of the tagger\'s own kind of id, missed, undecided, and takes back none missed'() {
    let m = S.run(start(), act({ type: 'none-missed', on: true }));
    assert.equal(m.noneMissed, true);
    const o = S.run(m, act({ type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }));
    const b = book(o, 'u1');
    assert.deepEqual([b.source, b.verdict, b.text, b.proposed, b.view, b.turn], ['missed', null, '', null, 'spine', 0]);
    assert.equal(o.noneMissed, false);
    assert.deepEqual(S.run(o, act({ type: 'add', book: 'u1', corners: rect(1, 1, 2, 2) })), { skip: 'it is already there' });
    assert.equal(o.books.length, 4);
  },
  'delete takes a book away, found or added alike'() {
    const o = S.run(start(), act({ type: 'delete', book: 'b2' }));
    assert.deepEqual(o.books.map((b) => b.id), ['b1', 'b3']);
    assert.deepEqual(S.run(o, act({ type: 'delete', book: 'b2' })), { skip: 'its book is gone' });
  },
  'none-missed says it, and takes it back'() {
    const m = start();
    assert.equal(S.run(m, act({ type: 'none-missed', on: true })).noneMissed, true);
    assert.deepEqual(S.run(m, act({ type: 'none-missed', on: false })), { skip: 'nothing to change' });
  },
  'read keeps a title the tagger typed, takes the reader\'s answer otherwise, and fills proposed once'() {
    const m = start();
    const o = S.run(m, act({ type: 'read', book: 'b1', text: 'Again 1', confidence: .6, reader: 'lines', turn: 1 }));
    assert.deepEqual([book(o, 'b1').text, book(o, 'b1').confidence, book(o, 'b1').reader, book(o, 'b1').turn], ['Again 1', .6, 'lines', 1]);
    assert.equal(book(o, 'b1').proposed.text, 'Title 1', 'what was first proposed stays');
    const typed = S.run(S.run(m, act({ type: 'set-text', book: 'b1', text: 'Dune' })), act({ type: 'read', book: 'b1', text: 'Again 1', confidence: .6, reader: 'lines', turn: 1 }));
    assert.equal(book(typed, 'b1').text, 'Dune');
    assert.equal(book(typed, 'b1').turn, 1);
    assert.deepEqual(S.run(m, act({ type: 'read', book: 'b9', text: 'x', confidence: 1, reader: 'lines', turn: 0 })), { skip: 'its book is gone' });
    // an added book is proposed by none: what is read for it is no proposal
    const added = S.run(m, act({ type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }));
    assert.equal(book(S.run(added, act({ type: 'read', book: 'u1', text: 'Read', confidence: .5, reader: 'lines', turn: 3 })), 'u1').proposed, null);
  },
  'an action on a book that is gone is skipped'() {
    for (const a of [{ type: 'move-corners', corners: rect(1, 1, 5, 5) }, { type: 'flip' }, { type: 'set-text', text: 'x' }, { type: 'approve' }, { type: 'delete' }]) {
      assert.deepEqual(S.run(start(), act({ ...a, book: 'b9' })), { skip: 'its book is gone' }, a.type);
    }
  },
  'the document is a model: every book in the order they stand with its id, corners, turn, text and whether it is checked, and nothing proposed'() {
    let m = start();
    m = S.run(m, act({ type: 'approve', book: 'b2' }));
    m = S.run(m, act({ type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }));
    m = S.run(m, act({ type: 'none-missed', on: true }));
    const d = doc(m);
    assert.deepEqual(Object.keys(d), ['format', 'image', 'W', 'H', 'reader', 'books', 'none_missed', 'next']);
    assert.equal(d.format, 'shelves-model/1');
    assert.deepEqual(d.books.map((b) => b.id), ['b2', 'b1', 'b3', 'u1'], 'shelf by shelf, left to right');
    assert.deepEqual(d.books[0], { id: 'b2', corners: rect(10, 20, 50, 280), turn: 3, text: 'Title 2', checked: true });
    assert.deepEqual(d.books.map((b) => b.checked), [true, false, false, false]);
    assert.equal(d.none_missed, true);
    for (const w of ['typed', 'confidence', 'proposed', 'verdict', 'source']) assert.ok(!JSON.stringify(d).includes(w), w);
  },
  'a file keeps the next ids, so one given up before it was written is not given again once it is read'() {
    let m = start();
    m = S.run(S.run(S.run(m, act({ type: 'add', book: 'u1', corners: rect(1, 1, 9, 90) })), act({ type: 'add', book: 'u2', corners: rect(11, 1, 19, 90) })), act({ type: 'delete', book: 'u2' }));
    m = S.run(m, act({ type: 'delete', book: 'b3' }));
    const back = S.load(JSON.parse(JSON.stringify(doc(m))));
    assert.equal(S.nextAdded(back), 'u3');
    assert.equal(back.next, 4, 'b3 was deleted and its id is not given again');
  },
  'load is the document\'s inverse: a document of the loaded model is the document'() {
    let m = start();
    m = S.run(m, act({ type: 'approve', book: 'b2' }));
    m = S.run(m, act({ type: 'set-text', book: 'b1', text: 'Dune' }));
    m = S.run(m, act({ type: 'flip', book: 'b3' }));
    m = S.run(m, act({ type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }));
    m = S.run(m, act({ type: 'none-missed', on: true }));
    const d = doc(m), back = S.load(JSON.parse(JSON.stringify(d)));
    assert.deepEqual(doc(back), d);
    assert.equal(S.run(back, act({ type: 'delete', book: 'u1' })).books.length, 3, 'its ids are the file\'s');
    // the next ids are above those the file holds, so a book added after the file is loaded takes a free id
    const more = S.run(back, act({ type: 'add', book: S.nextAdded(back), corners: rect(1, 1, 9, 90) }));
    assert.equal(new Set(more.books.map((b) => b.id)).size, 5);
  },
  'a file from before the ids is loaded: the books given ids in order, only the books marked right there'() {
    const old = { image: 'shelf.png', W: 400, H: 300, reader: 'lines', books: [
      { source: 'found', verdict: 'right', corners: rect(10, 20, 50, 280), turn: 3, text: 'A', proposed: { corners: rect(10, 20, 50, 280), text: 'a' } },
      { source: 'missed', verdict: 'right', corners: rect(330, 60, 380, 280), turn: 0, text: 'B' }] };
    const m = S.load(old);
    assert.deepEqual(m.books.map((b) => [b.id, b.verdict, b.text, b.source]), [['b1', 'right', 'A', 'found'], ['b2', 'right', 'B', 'missed']]);
    assert.equal(m.noneMissed, true, 'a file that was submitted had said none was missed');
    assert.equal(doc(m).books[0].id, 'b1');
  },
  'every action undone and redone through the action log gives an equal document, step by step'() {
    const log = actionLog(S);
    log.open({ name: 'shelf.png' }, 'shelves');
    log.ran({ algorithm: { key: 'r9' }, output: output() });
    const docs = [doc(log.model)];
    const acts = [
      { type: 'move-corners', book: 'b1', corners: rect(58, 40, 95, 281) }, { type: 'flip', book: 'b1' }, { type: 'set-text', book: 'b1', text: 'Dune' },
      { type: 'set-fields', book: 'b1', fields: { author: 'Herbert' } }, { type: 'swap-fields', book: 'b1', a: 'title', b: 'author' },
      { type: 'approve', book: 'b1' }, { type: 'read', book: 'b2', text: 'Re', confidence: .4, reader: 'lines', turn: 1 },
      { type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }, { type: 'delete', book: 'b3' }, { type: 'none-missed', on: true }];
    for (const a of acts) { assert.ok(log.act(act(a)).model, a.type); docs.push(doc(log.model)); }
    assert.equal(new Set(docs.map((d) => JSON.stringify(d))).size, docs.length, 'every action changed the document');
    for (let k = acts.length; k > 0; k--) { log.undo(); assert.deepEqual(doc(log.model), docs[k - 1], `undone ${acts[k - 1].type}`); }
    for (let k = 1; k <= acts.length; k++) { log.redo(); assert.deepEqual(doc(log.model), docs[k], `redone ${acts[k - 1].type}`); }
  },
  'no model is changed in place'() {
    let m = frozen(start());
    for (const a of [{ type: 'move-corners', book: 'b1', corners: rect(1, 1, 9, 90) }, { type: 'flip', book: 'b1' }, { type: 'set-text', book: 'b1', text: 'x' }, { type: 'approve', book: 'b1' },
      { type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }, { type: 'read', book: 'b1', text: 'y', confidence: 1, reader: 'lines', turn: 0 }, { type: 'none-missed', on: true }, { type: 'delete', book: 'b2' },
      { type: 'set-fields', book: 'b1', fields: { author: 'z' } }, { type: 'swap-fields', book: 'b1', a: 'title', b: 'author' }]) {
      m = frozen(S.run(m, act(a)));
    }
  },
  'where is the book\'s box in image pixels, and null once the book is gone'() {
    const m = start();
    assert.deepEqual(S.where(act({ type: 'approve', book: 'b3' }), m), [120, 100, 300, 280]);
    assert.deepEqual(S.where(act({ type: 'flip', book: 'b1' }), m), [60, 40, 95, 280]);
    assert.equal(S.where(act({ type: 'delete', book: 'b2' }), S.run(m, act({ type: 'delete', book: 'b2' }))), null);
    assert.equal(S.where(act({ type: 'none-missed', on: true }), m), null);
    assert.equal(S.where(act({ type: 'run' }), m), null);
  },
  'describe reads every action'() {
    for (const a of [{ type: 'move-corners', book: 'b1' }, { type: 'flip', book: 'b1' }, { type: 'set-text', book: 'b1', text: 'Dune' }, { type: 'approve', book: 'b1' },
      { type: 'add', book: 'u1' }, { type: 'delete', book: 'b1' }, { type: 'none-missed', on: true }, { type: 'none-missed', on: false }, { type: 'read', book: 'b1', text: 'x' },
      { type: 'set-fields', book: 'b1', fields: { author: 'x' } }, { type: 'swap-fields', book: 'b1', a: 'title', b: 'author' }]) {
      const one = S.describe(act(a), 1), many = S.describe(act(a), 3);
      assert.ok(one && one !== a.type && many !== one, a.type);
    }
    assert.equal(S.describe(act({ type: 'set-text', book: 'b1', text: 'Dune' }), 1), 'Set a title: Dune');
    assert.equal(S.describe({ type: 'run', output: output() }), '3 books');
  },
  'set-fields sets each field given, marks it typed, keeps the others, and an empty one removes the field'() {
    const m = start(), o = S.run(m, act({ type: 'set-fields', book: 'b1', fields: { author: 'Frank Herbert', volume: 'II' } }));
    const b = book(o, 'b1');
    assert.deepEqual(b.fields, { title: 'Title 1', author: 'Frank Herbert', volume: 'II' });
    assert.equal(b.text, 'Title 1 / Frank Herbert / II', 'the text is every field joined, in the fields\' order');
    assert.deepEqual([b.typed, b.typedFields], [true, { author: true, volume: true }]);
    const cleared = book(S.run(o, act({ type: 'set-fields', book: 'b1', fields: { volume: '' } })), 'b1');
    assert.deepEqual(cleared.fields, { title: 'Title 1', author: 'Frank Herbert' });
    assert.deepEqual(S.run(o, act({ type: 'set-fields', book: 'b1', fields: { author: 'Frank Herbert' } })), { skip: 'nothing to change' });
    assert.equal(S.describe(act({ type: 'set-fields', book: 'b1', fields: { author: 'Frank Herbert' } }), 1), 'Set an author: Frank Herbert');
    assert.equal(S.describe(act({ type: 'set-fields', book: 'b1', fields: { library: '' } }), 1), 'Cleared a library mark');
  },
  'set-text, as logs kept before the fields hold it, sets the title field'() {
    const o = S.run(S.run(start(), act({ type: 'set-fields', book: 'b1', fields: { author: 'A' } })), act({ type: 'set-text', book: 'b1', text: 'Dune' }));
    assert.deepEqual(book(o, 'b1').fields, { title: 'Dune', author: 'A' });
  },
  'swap-fields exchanges two fields\' text and regions, both then typed, and is its own inverse'() {
    const m = start({ books: [{ ...output().books[0], text: 'Herbert / Dune', fields: { title: 'Herbert', author: 'Dune' }, regions: { title: [0, 0, 1, .5], author: [0, .5, 1, 1] } }] });
    const o = S.run(m, act({ type: 'swap-fields', book: 'b1', a: 'title', b: 'author' }));
    assert.deepEqual([book(o, 'b1').fields, book(o, 'b1').regions], [{ title: 'Dune', author: 'Herbert' }, { title: [0, .5, 1, 1], author: [0, 0, 1, .5] }]);
    assert.deepEqual(book(o, 'b1').typedFields, { title: true, author: true });
    assert.deepEqual(book(S.run(o, act({ type: 'swap-fields', book: 'b1', a: 'title', b: 'author' })), 'b1').fields, book(m, 'b1').fields);
    const one = S.run(m, act({ type: 'swap-fields', book: 'b1', a: 'author', b: 'publisher' }));
    assert.deepEqual(book(one, 'b1').fields, { title: 'Herbert', publisher: 'Dune' }, 'swapped with an empty field, the text moves');
    assert.deepEqual(S.run(m, act({ type: 'swap-fields', book: 'b1', a: 'volume', b: 'library' })), { skip: 'nothing to change' });
    assert.equal(S.describe(act({ type: 'swap-fields', book: 'b1', a: 'title', b: 'author' }), 1), 'Swapped the title and the author');
  },
  'approve carrying fields sets them and marks the book right in one action'() {
    const o = S.run(start(), act({ type: 'approve', book: 'b1', fields: { title: 'Dune', author: 'Herbert' } }));
    assert.deepEqual([book(o, 'b1').fields, book(o, 'b1').verdict], [{ title: 'Dune', author: 'Herbert' }, 'right']);
  },
  'read lands field by field, never over one the tagger typed, and proposes the fields once'() {
    const m = S.run(start(), act({ type: 'set-fields', book: 'b1', fields: { author: 'Herbert' } }));
    const o = S.run(m, act({ type: 'read', book: 'b1', text: 'Dune / Frank / 3', fields: { title: 'Dune', author: 'Frank', volume: '3' }, regions: { title: [0, 0, 1, .4], author: [0, .4, 1, .8], volume: [0, .8, 1, 1] }, confidence: .6, reader: 'lines', turn: 1 }));
    assert.deepEqual(book(o, 'b1').fields, { title: 'Dune', author: 'Herbert', volume: '3' });
    assert.deepEqual(book(o, 'b1').regions, { title: [0, 0, 1, .4], volume: [0, .8, 1, 1] }, 'a typed field keeps no region of the reader\'s');
    assert.deepEqual(book(o, 'b1').proposed.fields, { title: 'Title 1' }, 'what was first proposed stays');
  },
  'a book with a title alone writes no fields; one with more fields writes them and its regions'() {
    let m = start({ books: [{ ...output().books[0], text: 'Dune / Herbert', fields: { title: 'Dune', author: 'Herbert' }, regions: { title: [0, 0, 1, .5] } }, output().books[1]] });
    const d = doc(m);
    const [b2, b1] = d.books;
    assert.deepEqual(Object.keys(b2).sort(), ['checked', 'corners', 'id', 'text', 'turn']);
    assert.deepEqual([b1.fields, b1.text, b1.regions], [{ title: 'Dune', author: 'Herbert' }, 'Dune / Herbert', { title: [0, 0, 1, .5] }]);
    m = S.run(m, act({ type: 'swap-fields', book: 'b1', a: 'title', b: 'author' }));
    const back = S.load(JSON.parse(JSON.stringify(doc(m))));
    assert.deepEqual(doc(back), doc(m));
    assert.deepEqual(book(back, 'b1').typedFields, { title: true, author: true }, 'a field the file holds is the tagger\'s, so reading again does not take it');
  },
  'a file of before the model schema still loads: what was proposed is kept, a book marked wrong is no book'() {
    const old = { image: 'shelf.png', W: 400, H: 300, reader: 'lines', none_missed: false, next: { b: 4, u: 2 }, books: [
      { id: 'b1', source: 'found', verdict: 'right', corners: rect(10, 20, 50, 280), turn: 3, text: 'B / C', fields: { title: 'B', author: 'C' }, proposed: { corners: rect(10, 20, 50, 280), text: 'B' } },
      { id: 'b3', source: 'found', verdict: 'wrong', corners: rect(120, 100, 300, 280), turn: 0, text: '' },
      { id: 'u1', source: 'missed', verdict: null, corners: rect(330, 60, 380, 280), turn: 0, text: 'D' }] };
    const m = S.load(old);
    assert.deepEqual(m.books.map((b) => [b.id, b.verdict, b.source]), [['b1', 'right', 'found'], ['u1', null, 'missed']]);
    assert.deepEqual([book(m, 'b1').proposed.text, book(m, 'b1').typedFields], ['B', { author: true }], 'a field unlike the proposal is the tagger\'s');
    assert.deepEqual(doc(m).books.map((b) => b.checked), [true, false]);
    assert.equal(m.next, 4, 'the id of the book marked wrong is not given again');
  },
  'a check against the document it replays to says verified'() {
    return check(S, [{ type: 'open', at: DAY }, { type: 'run', at: DAY, output: output() }, act({ type: 'approve', book: 'b1' })],
      doc(S.run(start(), act({ type: 'approve', book: 'b1' }))), { now: () => DAY }).then((r) => assert.equal(r.replay, 'verified'));
  },
};

tests['the model is final once every book is right and none was missed (req/shell/ground-truth/final)'] = () => {
  let m = start();
  assert.equal(S.final(m), false, 'the finder\'s books alone are not final');
  for (const id of ['b1', 'b2']) m = S.run(m, act({ type: 'approve', book: id }));
  assert.equal(S.final(S.run(m, act({ type: 'none-missed', on: true }))), false, 'a book still open is not final');
  m = S.run(S.run(m, act({ type: 'delete', book: 'b3' })), act({ type: 'none-missed', on: true }));
  assert.equal(S.final(m), true, 'every book right or taken out, and none missed');
  assert.equal(S.final(S.run(m, act({ type: 'none-missed', on: false }))), false, 'not until none is missed');
  assert.equal(S.final(S.load(S.blank({ image: 'shelf.png', W: 400, H: 300 }))), false, 'a photo with no book is never final');
};

let n = 0;
for (const [name, fn] of Object.entries(tests)) { await fn(); n++; console.log('ok', name); }
assert.equal(n, Object.keys(tests).length);
