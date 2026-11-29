// Drives the image's layers (req/shell/image/layers) in headless Chromium on the fixture study, against the stand-in Google
// of stand_in_drive.mjs: the overlay's three kinds in their order, each study layer inside its kind's, a layer asked for with
// no kind or another refused, and which kinds show in view mode, in edit mode and with the model turned off.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_layers_driver.mjs ANSWERS STUDIES ROOT
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { until } from "./page_until.mjs";
import { kit } from "./gt_history_kit.mjs";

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

// the Show menu's toggle turns the model off: the tools stay
await page.click("#show summary");
await page.click("#show-markings");
await check(await shownKinds(page) === "tools", "with the model turned off, only the tools show", await kinds(page));
await page.click("#show-markings");
await page.click("#show summary");
await check(await shownKinds(page) === "tools model", "turned on again, the model shows", await kinds(page));

// edit mode: the edit glyphs show, the selected mark's ring among them; the model off hides them too
await page.click("#edit-mode");
await until(page, () => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && !!window.fixture.model());
await until(page, () => !!document.querySelector('#overlay g[data-layer="fx"] #fx-mask'));
await check(await shownKinds(page) === "tools model edit", "in edit mode the edit glyphs show over the model", await kinds(page));
await page.click("#fx-add");
const center = await until(page, () => { const c = document.querySelector('#fx-marks circle'); if (!c) return null; const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(...center);
k = await kinds(page);
await check(k.find((x) => x.kind === "edit").layers.includes("fx-edit") && await page.evaluate(() => !!document.querySelector('#overlay g[data-kind="edit"] [data-selected]')),
  "the selected mark's ring is the fixture's edit glyph", k);
await page.click("#show summary");
await page.click("#show-markings");
await check(await shownKinds(page) === "tools", "in edit mode too, the model turned off hides the model and its edit glyphs", await kinds(page));

await done();
