// The Bookshelf Reader's files as the page writes them, printed as JSON for test_gt_actions.py to hold to the study's model
// schema and scorer: {output, runs: {name: {doc, again}}, old: [{file, doc}]}, `again` being the document of the file read back.
import * as S from '../web/ground-truth-tasks/gt_actions.js';

const at = '2026-11-17T10:00:00.000Z';
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const output = { image: 'shelf.png', W: 400, H: 300, reader: 'tesseract', books: [
  { corners: rect(60, 40, 95, 280), view: 'spine', turn: 3, text: 'Title 1', confidence: .9, reader: 'tesseract' },
  { corners: rect(10, 20, 50, 280), view: 'spine', turn: 3, text: 'Title 2', confidence: .8, reader: 'tesseract' },
  { corners: rect(120, 100, 300, 280), view: 'cover', turn: 0, text: 'Dune / Frank Herbert', fields: { title: 'Dune', author: 'Frank Herbert' }, confidence: .7, reader: 'tesseract' }] };
const after = (...acts) => acts.reduce((m, a) => { const r = S.run(m, { at, ...a }); return 'skip' in r ? m : r; }, S.start(output));

const runs = {
  run: after(),
  right: after({ type: 'approve', book: 'b2' }, { type: 'approve', book: 'b3', fields: { title: 'Dune', author: 'Frank Herbert', volume: 'I' } }),
  wrong: after({ type: 'delete', book: 'b1' }),
  edited: after({ type: 'move-corners', book: 'b1', corners: rect(58, 41, 96, 279) }, { type: 'flip', book: 'b1' }, { type: 'set-fields', book: 'b1', fields: { title: 'Emma', author: 'Austen' } },
    { type: 'swap-fields', book: 'b3', a: 'title', b: 'author' }, { type: 'read', book: 'b2', text: 'Again', fields: { title: 'Again' }, regions: { title: [12, 30, 48, 270] }, confidence: .5, reader: 'lines', turn: 1 }),
  added: after({ type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) }, { type: 'set-fields', book: 'u1', fields: { title: 'Added' } }, { type: 'approve', book: 'u1' }),
  done: after({ type: 'approve', book: 'b1' }, { type: 'approve', book: 'b2' }, { type: 'delete', book: 'b3' }, { type: 'add', book: 'u1', corners: rect(330, 60, 380, 280) },
    { type: 'add', book: 'u2', corners: rect(1, 1, 9, 90) }, { type: 'delete', book: 'u2' }, { type: 'approve', book: 'u1' }, { type: 'none-missed', on: true }),
  blank: S.load(S.blank({ image: 'shelf.png', W: 400, H: 300, reader: 'lines' })),
};

// files the page wrote before the model schema
const old = [
  { image: 'shelf.png', W: 400, H: 300, reader: 'lines', books: [
    { id: 'b2', source: 'found', verdict: 'right', corners: rect(10, 20, 50, 280), turn: 3, text: 'A', proposed: { corners: rect(10, 20, 50, 280), text: 'a' } },
    { id: 'b1', source: 'found', verdict: null, corners: rect(60, 40, 95, 280), turn: 3, text: 'B / C', fields: { title: 'B', author: 'C' }, regions: { title: [60, 40, 95, 150] },
      proposed: { corners: rect(60, 40, 95, 280), text: 'B' } },
    { id: 'b3', source: 'found', verdict: 'wrong', corners: rect(120, 100, 300, 280), turn: 0, text: '' },
    { id: 'u1', source: 'missed', verdict: 'right', corners: rect(330, 60, 380, 280), turn: 0, text: 'D' }], none_missed: true, next: { b: 4, u: 2 } },
  { image: 'shelf.png', W: 400, H: 300, reader: 'lines', books: [
    { source: 'found', verdict: 'right', corners: rect(10, 20, 50, 280), turn: 3, text: 'A' },
    { source: 'missed', verdict: 'right', corners: rect(330, 60, 380, 280), turn: 0, text: 'B' }] },
];

const again = (d) => S.document(S.load(JSON.parse(JSON.stringify(d))));
console.log(JSON.stringify({
  output,
  runs: Object.fromEntries(Object.entries(runs).map(([k, m]) => [k, { doc: S.document(m), again: again(S.document(m)) }])),
  old: old.map((file) => ({ file, doc: S.document(S.load(file)) })),
}));
