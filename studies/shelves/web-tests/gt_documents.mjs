// The Bookshelf Reader's file of a run as the page writes it, printed as JSON for test_gt_actions.py to hold to the
// algorithm's own model of it and to the scorer: {output, doc}.
import * as S from '../web/model/gt_actions.js';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const output = { image: 'shelf.png', W: 400, H: 300, reader: 'tesseract', books: [
  { corners: rect(60, 40, 95, 280), view: 'spine', turn: 3, text: 'Title 1', confidence: .9, reader: 'tesseract' },
  { corners: rect(10, 20, 50, 280), view: 'spine', turn: 3, text: 'Title 2', confidence: .8, reader: 'tesseract' },
  { corners: rect(120, 100, 300, 280), view: 'cover', turn: 0, text: 'Dune / Frank Herbert', fields: { title: 'Dune', author: 'Frank Herbert' }, confidence: .7, reader: 'tesseract' }] };

console.log(JSON.stringify({ output, doc: S.document(S.start(output)) }));
