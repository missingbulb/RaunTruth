// Drives what is selected on the image while the user annotates (req/shell/ground-truth/selection) in headless Chromium on
// the fixture study, against the stand-in Google of stand_in_drive.mjs: a mark picked on the image, by a click or by
// pressing it to drag, is the open task's item, its ring the only selected one; a pick on nothing changes nothing; another
// task opened leaves no mark selected; and a study listing tasks with no items on the image is an error as annotating
// starts. Of a thing more than one task's, the one a pick opens is the first not done.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/task_selection_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { until } from "./page_until.mjs";
import { kit } from "./gt_history_kit.mjs";
import { expecting } from "./harness.mjs";
import { firstOpen } from "../web/truth_tasks.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir });
const { FILES, open, check, done } = drive;
const png = FILES.find((f) => /\.png$/.test(f.name));
const { tagger, counted, center, dragMark } = kit({ drive, png });

// of a thing's task items, the first not done, else the first
await check(firstOpen([{ task: "a", item: "x", done: true }, { task: "b", item: "x", done: false }])?.task === "b",
  "of a thing two tasks hold, a pick opens the one not done");
await check(firstOpen([{ task: "a", item: "x", done: true }, { task: "b", item: "x", done: true }])?.task === "a" && firstOpen([]) === null,
  "where every one is done, the first; where there is none, nothing");

// the open task's item, the row open and the ring the fixture draws round the selected mark
const now = (page) => page.evaluate(() => ({ current: window.shellForTests.tasks.current(),
  open: document.querySelector("#gt-tasks > li.now")?.dataset.task ?? null,
  rings: [...document.querySelectorAll("#overlay [data-selected]")].map((c) => c.dataset.selected) }));

const page = await open(true);
await tagger(page);
await counted(page);
const ids = await page.evaluate(() => window.fixture.model().marks.map((m) => m.id));
await check(ids.length >= 2, "the count leaves two marks or more to pick", ids);
const rows = await page.evaluate(() => [...document.querySelectorAll("#gt-tasks > li")].map((li) => li.dataset.task));
await check(rows.includes("marks"), "the fixture's marks are a task of their own, each mark its item", rows);

await page.mouse.click(...await center(page, ids[0]));
let s = await now(page);
await check(s.current?.task === "marks" && s.current?.item === ids[0] && s.open === "marks" && s.rings.join() === ids[0],
  "a mark clicked on the image opens the Marks task at it, its ring the only one", s);

// a pick on nothing: a point of the image no mark is near
const blank = await page.evaluate((ids) => {
  const marks = ids.map((id) => document.querySelector(`#fx-marks circle[data-mark="${id}"]`).getBoundingClientRect()), base = document.querySelector("#base").getBoundingClientRect();
  for (let y = base.top + 3; y < base.bottom - 3; y += 6) for (let x = base.left + 3; x < base.right - 3; x += 6)
    if (marks.every((r) => Math.hypot(x - (r.x + r.width / 2), y - (r.y + r.height / 2)) > 30)) return [x, y];
  return null;
}, ids);
await check(!!blank, "the image has a point no mark is near", blank);
await page.mouse.click(...blank);
s = await now(page);
await check(s.current?.item === ids[0] && s.rings.join() === ids[0], "a click on nothing leaves the item as it was", s);

await dragMark(page, ids[1], 6, 6);
await until(page, (id) => window.shellForTests.tasks.current()?.item === id, ids[1]).catch(() => null);
s = await now(page);
await check(s.current?.task === "marks" && s.current?.item === ids[1] && s.rings.join() === ids[1],
  "a mark pressed to drag is picked as a click picks it, the item it is and the only ring", s);

await page.click('#gt-counters > [data-task="check"]');
s = await now(page);
await check(s.current?.task === "check" && s.current?.item == null && s.rings.length === 0 && await page.evaluate(() => $("#fx-del").disabled),
  "another task opened, no mark stays selected, and Delete mark has none to delete", s);
await page.close();

// a study whose tasks name no items on the image: an error as annotating starts
const source = fs.readFileSync(path.join(import.meta.dirname, "..", "studies", "fixture", "web", "fixture.js"), "utf8");
const bare = source.replace(/itemsOf:/g, "itemsOfNot:");
await check(bare !== source, "the fixture names its items on the image as its tasks' itemsOf");
await expecting(/req\/shell\/ground-truth\/selection/, async () => {
  const other = await open(true, { prepare: (ctx) => ctx.route("**/studies/fixture/web/fixture.js", (r) => r.fulfill({ contentType: "text/javascript", body: bare })) });
  await tagger(other);
  await counted(other);
  await other.close();
});

await done();
