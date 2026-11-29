// Drives the image's layers (req/shell/image/layers, req/shell/image/markings-key) in headless Chromium on the fixture study, against the stand-in Google
// of stand_in_drive.mjs: the overlay's three kinds in their order, each study layer inside its kind's, a layer asked for with
// no kind or another refused, and which kinds show in view mode, in edit mode and with the markings turned off, by the Show
// menu's Markings or by key 2 (req/shell/image/markings-key); a study with no model-alone view has no key 1.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_layers_driver.mjs ANSWERS STUDIES ROOT
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { until } from "./page_until.mjs";
import { kit } from "./gt_history_kit.mjs";
import { legend } from "./keys_legend.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir });
const { FILES, open, check, done } = drive;
const png = FILES.find((f) => /\.png$/.test(f.name));
const { openImage, counted } = kit({ drive, png });

// the overlay's kinds in their order, each shown or not, and the layers inside each
const kinds = (page) => page.evaluate(() => [...document.querySelectorAll("#overlay > g[data-kind]")].map((g) => ({
  kind: g.dataset.kind, shown: getComputedStyle(g).display !== "none", layers: [...g.querySelectorAll(":scope > g[data-layer]")].map((l) => l.dataset.layer) })));
const shownKinds = async (page) => (await kinds(page)).filter((k) => k.shown).map((k) => k.kind).join(" ");
const refused = (page, ...args) => page.evaluate((a) => { try { window.shellForTests.viewer.layer(...a); return null; } catch (e) { return e.message; } }, args);

let page = await open(true);
await openImage(page);
await fromScratch(page, "#run", { edit: false });
await counted(page);
await until(page, () => !!document.querySelector('#overlay g[data-layer="fx"] #fx-mask'));
let k = await kinds(page);
await check(k.map((x) => x.kind).join(" ") === "tools model edit", "the overlay holds the three kinds, bottom to top tools, model, edit", k);
await check(k.find((x) => x.kind === "model").layers.includes("fx"), "the study's drawing is a layer inside the model's", k);
await check(/tools, model, edit/.test(await refused(page, "nameless") ?? "") && /tools, model, edit/.test(await refused(page, "odd", "glyphs") ?? ""),
  "a layer asked for with no kind, or another, is refused, the error naming the three", [await refused(page, "nameless"), await refused(page, "odd", "glyphs")]);
await check(await shownKinds(page) === "tools model", "in view mode the tools and the model show, the edit glyphs do not", await kinds(page));

// the Show menu's Markings turns the model off: the tools stay
await page.click("#show summary");
await check(await page.evaluate(() => $("#show-markings").closest("label").textContent.trim()) === "Markings", "the Show menu's first item is Markings");
await page.click("#show-markings");
await check(await shownKinds(page) === "tools", "with the markings turned off, only the tools show", await kinds(page));
await page.click("#show-markings");
await page.click("#show summary");
await check(await shownKinds(page) === "tools model", "turned on again, the model shows", await kinds(page));

// key 2, the shell's (req/shell/image/markings-key): the same toggle, its row No markings, blue while the markings are hidden;
// the fixture has no model-alone view, so no key 1
const ticked = () => page.evaluate(() => $("#show-markings").checked);
let rows = await legend(page);
await check(rows[0]?.label === "No markings" && rows[0].key === "2" && !rows[0].lit && !rows.some((r) => r.key === "1"),
  "with a model on the image, the keys legend's first row is No markings, on 2, grey, and there is no 1", rows);
await page.keyboard.press("Digit1");
await check(await shownKinds(page) === "tools model", "1 does nothing in a study with no model-alone view", await kinds(page));
await page.click("#markings-key");
rows = await legend(page);
await check(await shownKinds(page) === "tools" && rows[0].lit && !(await ticked()), "clicking No markings hides the model, its row blue and the Show menu's Markings unticked", { kinds: await kinds(page), rows });
await page.click("#markings-key");
await check(await shownKinds(page) === "tools model" && !(await legend(page))[0].lit && await ticked(), "clicking it again shows the markings, row and menu with it", await kinds(page));
await page.click("#markings-key");
await check(await shownKinds(page) === "tools" && !(await ticked()), "and again hides them", await kinds(page));

// edit mode: the model off stays off, its edit glyphs with it; 1 shows both, the selected mark's ring among the glyphs
await page.click("#edit-mode");
await until(page, () => document.documentElement.hasAttribute("data-annotating") && !!window.fixture.model());
await check(await shownKinds(page) === "tools" && !(await ticked()), "entering edit mode keeps the markings off, the edit glyphs hidden with them", await kinds(page));
await page.click("#markings-key");
await check(await shownKinds(page) === "tools model edit", "in edit mode, with the model on, the edit glyphs show over it", await kinds(page));
await page.click("#fx-add");
const center = await until(page, () => { const c = document.querySelector('#fx-marks circle'); if (!c) return null; const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(...center);
k = await kinds(page);
await check(k.find((x) => x.kind === "edit").layers.includes("fx-edit") && await page.evaluate(() => !!document.querySelector('#overlay g[data-kind="edit"] [data-selected]')),
  "the selected mark's ring is the fixture's edit glyph", k);
await page.click("#show summary");
await page.click("#show-markings");
await check(await shownKinds(page) === "tools", "in edit mode too, the markings turned off hide the model and its edit glyphs", await kinds(page));

await done();
