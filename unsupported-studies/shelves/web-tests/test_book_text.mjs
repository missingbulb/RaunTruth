// req/shelves/books/text: how a book's text is laid over it on the photo (web/model-view-layer/book_text.js), under Node: the lines it
// shows, along the book as its text runs and never upside down, inside the book's box, and the backing picked against
// the photo's own colours. Run: node tests/test_book_text.mjs
import assert from 'node:assert/strict';
import { lines, placement, backing, BACKINGS } from '../web/model-view-layer/book_text.js';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SPINE = rect(0, 0, 30, 300), COVER = rect(0, 0, 200, 160);
// a photo of n pixels all of one colour, as RGBA bytes
const photo = (rgb, n = 400) => { const d = new Uint8ClampedArray(4 * n); for (let i = 0; i < n; i++) d.set([...rgb, 255], 4 * i); return d; };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const tests = {
  'the title first, then the other fields read, in their order, none empty'() {
    assert.deepEqual(lines({ fields: { author: 'Herbert', title: 'Dune', volume: '', publisher: 'Ace' } }), ['Dune', 'Herbert', 'Ace']);
    assert.deepEqual(lines({ text: 'Dune' }), ['Dune'], 'a book read before its fields: its text');
    assert.deepEqual(lines({ fields: {}, text: '' }), [], 'a book with no text: no line');
  },
  'a tall spine read at a quarter turn: the text runs along it, never upside down'() {
    assert.equal(placement(SPINE, 1, ['Dune']).angle, -90, 'read turned a quarter clockwise: it runs bottom to top');
    assert.equal(placement(SPINE, 3, ['Dune']).angle, 90, 'read turned three quarters: top to bottom');
    assert.equal(placement(COVER, 0, ['Dune']).angle, 0, 'a cover read upright: across it');
    assert.equal(placement(COVER, 2, ['Dune']).angle, 0, 'a cover read upside down: drawn upright all the same');
  },
  'the block sits in the middle of the book, inside its box'() {
    for (const [c, turn] of [[SPINE, 1], [COVER, 0], [rect(10, 10, 40, 210), 3]]) {
      const p = placement(c, turn, ['A long title of a book', 'Its author']);
      const xs = c.map((q) => q[0]), ys = c.map((q) => q[1]);
      assert.deepEqual(p.at, [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
      const [along, across] = Math.abs(p.angle) === 90 ? [Math.max(...ys) - Math.min(...ys), Math.max(...xs) - Math.min(...xs)] : [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
      assert.ok(p.width <= along && p.height <= across, `the block, ${p.width} by ${p.height}, fits the book, ${along} by ${across}`);
      assert.ok(p.size > 0);
    }
  },
  'the other fields only where there is room for them'() {
    const four = ['Title', 'Author', 'Publisher', 'Volume 2'];
    assert.equal(placement(COVER, 0, four).lines.length, 4, 'a cover holds every line');
    const thin = placement(rect(0, 0, 12, 300), 1, four);
    assert.ok(thin.lines.length < 4 && thin.lines[0] === 'Title', `a thin spine keeps the title and drops what does not fit: ${thin.lines}`);
  },
  'the backing is picked against the photo: never the hue the photo carries most'() {
    const grey = backing(photo([128, 128, 128]));
    assert.equal(grey.back, BACKINGS[0].back, 'a photo with no hue of its own takes the first backing');
    for (const b of BACKINGS) {
      const now = backing(photo(hex(b.back).map((v) => Math.min(255, v * 2))));
      assert.notEqual(now.back, b.back, `a photo of ${b.back}'s hue takes another backing`);
    }
    // a photo half one backing's hue, half another's: the third
    const d = new Uint8ClampedArray([...photo(hex(BACKINGS[0].back).map((v) => v * 2), 200), ...photo(hex(BACKINGS[1].back).map((v) => v * 2), 200)]);
    assert.equal(backing(d).back, BACKINGS[2].back);
    for (const b of BACKINGS) assert.match(b.ink, /^#fff$/i, 'light ink on every dark backing');
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n  ${e.message}`); }
}
process.exit(failed ? 1 : 0);
