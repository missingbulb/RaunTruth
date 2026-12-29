// What the page is meant to do, looked up in its requirements without reading them whole: a QA tester's before it acts
// on a view, a judge's before it names a finding (nor-finder's exploring-the-ui skill).
//   node web-tests/explore/meant.mjs                          every requirement: its id and its first sentence
//   node web-tests/explore/meant.mjs damaged "drag around"    those whose text holds all of these words, whatever their case
//   node web-tests/explore/meant.mjs req/shell/drive/dialog   these ones whole, their details too
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "dev", "requirements", "requirements.md");
const all = [];
for (const line of fs.readFileSync(FILE, "utf8").split("\n")) {
  const id = line.match(/^- `(req\/[^`]+)`/)?.[1];
  if (id) all.push({ id, lines: [line] });
  else if (/^#/.test(line)) all.push({ id: null, lines: [] });
  else all.at(-1)?.lines.push(line);
}
const reqs = all.filter((r) => r.id).map((r) => ({ id: r.id, text: r.lines.join("\n").trimEnd() }));
const args = process.argv.slice(2), ids = args.filter((a) => a.startsWith("req/")), words = args.filter((a) => !a.startsWith("req/")).map((w) => w.toLowerCase());
const plain = (s) => s.toLowerCase().replace(/\s+/g, " ");
const unknown = ids.filter((id) => !reqs.some((r) => r.id === id));
for (const id of unknown) console.error(`no requirement ${id}`);
if (ids.length) console.log(reqs.filter((r) => ids.includes(r.id)).map((r) => r.text).join("\n\n"));
const found = ids.length ? [] : reqs.filter((r) => words.every((w) => plain(r.text).includes(w)));
for (const r of found) console.log(`${r.id}  ${r.text.split("\n")[0].replace(/^- `[^`]+` */, "").slice(0, 220)}`);
if (!ids.length && !found.length) console.error("no requirement holds all of that; try fewer words, or one off the screen");
process.exit(unknown.length || (!ids.length && !found.length) ? 1 : 0);
