// The migration of the Bookshelf Reader's stored files (dev/tools/model-migration/), on hand-built files of each form
// the store holds, printed as JSON for test_shelves_migration.py: per case, the new file and what reading it gives.
import * as S from "../web/ground-truth-tasks/gt_actions.js";
import { migrate } from "../../../dev/tools/model-migration/migrate.mjs";
import { upgrade } from "../../../dev/tools/model-migration/shelves.mjs";
import { check, readHistory, withWork } from "../../../web/shared/truth_actions.js";
import { parseModel } from "../../../web/shared/model_file.js";

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const image = { name: "shelf.png", sha256: "ab".repeat(32), drive_id: "D1" };
// from before the ids: the books marked right or wrong, who made it and when, no history
const bare = { image, W: 400, H: 300, reader: "lines", created: "2026-11-10T08:00:00.000Z", tagger: "a@x.org", books: [
  { source: "found", verdict: "right", corners: rect(60, 40, 95, 280), turn: 3, text: "A", proposed: { corners: rect(60, 40, 95, 280), text: "a" } },
  { source: "found", verdict: "wrong", corners: rect(120, 100, 300, 280), turn: 0, text: "" },
  { source: "missed", verdict: "right", corners: rect(10, 20, 50, 280), turn: 3, text: "B" }] };
// with ids and a history of before the plain one: the finder's run, then the tagger's actions as they were said then
const output = { image: "shelf.png", W: 400, H: 300, reader: "lines", books: [
  { corners: rect(60, 40, 95, 280), view: "spine", turn: 3, text: "Title 1" }, { corners: rect(10, 20, 50, 280), view: "spine", turn: 3, text: "Title 2" },
  { corners: rect(120, 100, 300, 280), view: "cover", turn: 0, text: "Title 3" }] };
const said = [[0, "run", { algorithm: { key: "r9" }, output }], [1, "approve", { book: "b1" }], [2, "approve", { book: "b2", fields: { title: "Dune", author: "Herbert" } }],
  [3, "delete", { book: "b3" }], [4, "add", { book: "u1", corners: rect(330, 60, 380, 280) }], [5, "set-text", { book: "u1", text: "Added" }], [6, "approve", { book: "u1", text: "Added" }],
  [7, "none-missed", { on: true }]];
const deflate = async (v) => Buffer.from(await new Response(new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()).toString("base64");
const logged = { image, W: 400, H: 300, reader: "lines", created: "2026-11-20T08:00:09.000Z", tagger: "b@y.org", none_missed: true, next: { b: 4, u: 2 }, base: null,
  history: { format: "rauntruth-gt-history/2", replay: "verified", deflate: await deflate({ people: ["b@y.org"], sessions: [{ by: 0, from: "2026-11-20T08:00:00.000Z", parent: null, actions: said }] }) },
  // as the page wrote them then: in the order they stand on the shelf
  books: [{ id: "b2", source: "found", verdict: "right", corners: rect(10, 20, 50, 280), turn: 3, text: "Dune / Herbert", fields: { title: "Dune", author: "Herbert" } },
    { id: "b1", source: "found", verdict: "right", corners: rect(60, 40, 95, 280), turn: 3, text: "Title 1" },
    { id: "u1", source: "missed", verdict: "right", corners: rect(330, 60, 380, 280), turn: 0, text: "Added" }] };

const told = async (file, opts) => {
  const text = await migrate("shelves", S, JSON.stringify(file), opts), raw = JSON.parse(text), doc = parseModel(text);
  return { raw, replay: (await check(S, doc.history, doc)).replay, work: (await withWork(S, doc)).work, final: S.final(S.load(await withWork(S, doc))),
    actions: (await readHistory(doc.history, { columns: S.COLUMNS })).map(({ model: _m, output: _o, ...a }) => a), again: await migrate("shelves", S, JSON.stringify(file), opts) === text };
};
const refused = async (file) => { try { await migrate("shelves", S, JSON.stringify(file), { upgrade }); return null; } catch (e) { return e.message; } };
console.log(JSON.stringify({
  bare: await told(bare, { upgrade }), logged: await told(logged, { upgrade }),
  // a history that makes other books than the file holds is not written as that file's
  other: await refused({ ...logged, books: logged.books.slice(1) }), unapproved: await refused({ ...logged, books: logged.books.map((b, k) => (k ? b : { ...b, verdict: null })) }),
}));
