// The Bookshelf Reader's books as its page reads them (web/model/books.js), and the pure pieces its page straightens and
// turns a book's picture with (web/model/straighten.js, web/model/rotate.js), under Node, on inputs frozen through, so a
// function writing what it was given throws.
// Run: node unsupported-studies/shelves/web-tests/test_books.mjs
import assert from 'node:assert/strict';
import * as B from '../web/model/books.js';
import { start, run } from '../web/model/gt_actions.js';
import { homography } from '../web/model/straighten.js';
import { rotate } from '../web/model/rotate.js';

const frozen = (x) => { if (x && typeof x === 'object' && !ArrayBuffer.isView(x)) { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// two shelves: on the upper one a spine at x 60 and one at x 10, found in that order; on the lower a cover
const model = () => frozen(start({ image: 'shelf.png', W: 400, H: 300, reader: 'lines', books: [
  { corners: rect(60, 20, 95, 130), view: 'spine', turn: 3, text: 'Title 1', confidence: .9, reader: 'lines' },
  { corners: rect(10, 20, 50, 130), view: 'spine', turn: 3, text: 'Title 2', confidence: .8, reader: 'lines' },
  { corners: rect(120, 160, 300, 280), view: 'cover', turn: 0, text: 'Title 3', confidence: .7, reader: 'lines' }] }));
const approved = (m, ...ids) => frozen(ids.reduce((x, id) => run(x, { type: 'approve', id }), m));

const tests = {
  'a book by its id, and none for an id not there or none given'() {
    const m = model();
    assert.equal(B.bookById(m.books, 2).text, 'Title 2');
    assert.equal(B.bookById(m.books, 9), null);
    assert.equal(B.bookById(m.books, null), null);
    assert.equal(B.bookById(null, 1), null);
  },
  'the book under a point, of several the last drawn, and none off every book'() {
    const m = model();
    assert.equal(B.bookAt(m.books, [70, 50]).id, 1);
    assert.equal(B.bookAt(m.books, [200, 200]).id, 3);
    assert.equal(B.bookAt(m.books, [5, 5]), null);
    const over = frozen([...m.books, { ...m.books[0], id: 9 }]);
    assert.equal(B.bookAt(over, [70, 50]).id, 9);
  },
  'the walk: shelf by shelf from the top, each left to right'() {
    assert.deepEqual(B.walk(model().books).map((b) => b.id), [2, 1, 3]);
  },
  'the next book still open along the walk after one, round to the first; none once every book is decided'() {
    const m = model();
    assert.equal(B.nextOpen(m.books, 2), 1);
    assert.equal(B.nextOpen(m.books, 3), 2);
    assert.equal(B.nextOpen(m.books, null), 2);
    assert.equal(B.nextOpen(approved(m, 1).books, 2), 3);
    assert.equal(B.nextOpen(approved(m, 1, 2, 3).books, 2), null);
  },
  'Back and Next: the book beside one along the walk, whatever its verdict, round at either end'() {
    const m = approved(model(), 1);
    assert.equal(B.stepFrom(m.books, 2, 1), 1);
    assert.equal(B.stepFrom(m.books, 2, -1), 3);
    assert.equal(B.stepFrom(m.books, 3, 1), 2);
    assert.equal(B.stepFrom(m.books, null, 1), 2);
    assert.equal(B.stepFrom(m.books, null, -1), 3);
    assert.equal(B.stepFrom([], null, 1), null);
  },
  'the book before one along the walk, and none before the first'() {
    const m = model();
    assert.equal(B.previousOf(m.books, 1), 2);
    assert.equal(B.previousOf(m.books, 2), null);
  },
  'a book opened: it is the one selected, and its title selected to retype unless it is approved'() {
    const m = approved(model(), 1);
    assert.deepEqual(B.opening(m.books, 2), { selected: 2, selectFor: 2 });
    assert.deepEqual(B.opening(m.books, 1), { selected: 1, selectFor: null });
    assert.deepEqual(B.opening(m.books, 9), { selected: null, selectFor: null });
    assert.deepEqual(B.opening(m.books, null), { selected: null, selectFor: null });
  },
  'a book’s bounds on the photo'() {
    assert.deepEqual(B.bounds(model().books[0]), [60, 20, 95, 130]);
  },
  'a book added at a point: upright, as wide and as tall as the books so far (the median), in the middle; on a photo with none, a fifteenth of its width and a third of its height'() {
    const m = model();
    assert.deepEqual(B.addedAt(m.books, [200, 100], 400, 300), [[180, 45], [220, 45], [220, 155], [180, 155]]);
    assert.deepEqual(B.addedAt(frozen([]), [150, 150], 450, 300), [[135, 100], [165, 100], [165, 200], [135, 200]]);
  },
  'the fields typed that differ from the book’s; none when nothing does'() {
    const b = model().books[0];
    assert.deepEqual(B.changedFields(b, frozen({ title: 'Title 1', author: 'Someone' })), { author: 'Someone' });
    assert.equal(B.changedFields(b, frozen({ title: 'Title 1' })), null);
  },
  'how far the task has come: the books decided of all, whether the model is final, and what Save says'() {
    const m = model();
    assert.deepEqual(B.progress(m), { decided: 0, total: 3, whole: false, state: 'todo' });
    const all = frozen(run(approved(m, 1, 2, 3), { type: 'checked', kind: 'missed', box: [0, 0, 400, 300] }));
    assert.deepEqual(B.progress(all), { decided: 3, total: 3, whole: true, state: 'done' });
    assert.deepEqual(B.progress(null), { decided: 0, total: 0, whole: false, state: 'todo' });
  },
  'the books, spines and covers counted'() {
    assert.deepEqual(B.tally(model().books), { books: 3, spines: 2, covers: 1 });
  },
  'a curated file’s books shown read-only: those a person approved, as its work says, else every one'() {
    const books = [{ id: 1, corners: rect(10, 20, 50, 130), fields: { title: 'A', author: 'B' } }, { id: 2, corners: rect(60, 20, 95, 130), text: 'C' }];
    const byWork = B.approvedOf(frozen({ books, work: { approved: [2] } }));
    assert.deepEqual(byWork.map((b) => [b.id, b.text, b.view]), [[2, 'C', 'spine']]);
    assert.deepEqual(B.approvedOf(frozen({ books })).map((b) => [b.id, b.text]), [[1, 'A / B'], [2, 'C']]);
    // a verdict a book says of itself, as a file of before held it, is none
    assert.deepEqual(B.approvedOf(frozen({ books: [{ corners: rect(0, 0, 9, 9), verdict: 'right' }, { corners: rect(0, 0, 9, 9), checked: false }] })).map((b) => b.id), [1, 2]);
  },
  'the books shown: the curated file’s while one is on view, else the model’s'() {
    const m = model(), file = frozen([m.books[0]]);
    assert.equal(B.shownBooks(file, m), file);
    assert.equal(B.shownBooks(null, m), m.books);
    assert.deepEqual(B.shownBooks(null, null), []);
  },
  'whether any book carries a library mark'() {
    const m = model();
    assert.equal(B.libraryMarked(m.books), false);
    assert.equal(B.libraryMarked(frozen(run(m, { type: 'set-fields', book: 1, fields: { library: '892.4 A' } })).books), true);
  },
  'the homography takes the four points it is built from onto the four others'() {
    const from = frozen([[0, 0], [10, 0], [10, 20], [0, 20]]), to = frozen([[5, 5], [30, 8], [28, 40], [3, 35]]), M = homography(from, to);
    from.forEach(([x, y], i) => {
      const d = M[6] * x + M[7] * y + M[8];
      assert.ok(Math.abs((M[0] * x + M[1] * y + M[2]) / d - to[i][0]) < 1e-9 && Math.abs((M[3] * x + M[4] * y + M[5]) / d - to[i][1]) < 1e-9);
    });
  },
  'a picture turned a quarter turn clockwise is a new picture, the one given left as it was'() {
    const im = frozen({ width: 2, height: 1, data: new Uint8ClampedArray([1, 2, 3, 4, 5, 6, 7, 8]) }), was = [...im.data];
    const up = rotate(im, 1);
    assert.deepEqual([up.width, up.height, [...up.data]], [1, 2, [1, 2, 3, 4, 5, 6, 7, 8]]);
    assert.deepEqual([...rotate(im, 2).data], [5, 6, 7, 8, 1, 2, 3, 4]);
    assert.deepEqual([...im.data], was);
    assert.equal(rotate(im, 4), im);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e); }
}
if (failed) process.exit(1);
