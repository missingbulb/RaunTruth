// Drives the image's layers (req/shell/image/layers, req/shell/image/markings-key) in headless Chromium on the fixture study, against the stand-in Google
// of stand_in_drive.mjs: the overlay's three kinds in their order, each study layer inside its kind's, a layer asked for with
// no kind or another refused, and which kinds show in view mode, in edit mode and with the markings turned off, by the Show
// menu's Markings or by key 2 (req/shell/image/markings-key); the 2D viewer's Model alone on 1 and Side by side on 3
// (req/shell/image/views-2d), each held or kept by a click.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_layers_driver.mjs ANSWERS STUDIES ROOT
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { until, idle } from "./page_until.mjs";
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

// the keys legend's numbered views as tiles (req/shell/image/keys): in one row, each faded or not, and its picture as
// pixels, to tell the views it shows apart
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll(".key-tiles > .key-row")].filter((r) => r.checkVisibility()).map((r) => {
  const b = r.querySelector(".key-chip"), cv = b.querySelector(".key-thumb canvas"), box = b.getBoundingClientRect();
  // read through a canvas of the test's own, made for reading, so the page's is never read back
  const copy = cv && Object.assign(document.createElement("canvas"), { width: cv.width, height: cv.height }), g = copy?.getContext("2d", { willReadFrequently: true });
  g?.drawImage(cv, 0, 0);
  const px = g ? g.getImageData(0, 0, cv.width, cv.height).data : [];
  let lit = 0, sum = 0;
  for (let i = 0; i < px.length; i += 4) { const v = px[i] + px[i + 1] + px[i + 2]; if (v > 30) lit++; sum = (sum * 31 + v) % 1000003; }
  return { label: b.querySelector(".key-label").textContent, key: r.querySelector(".key-hint").textContent, faded: b.getAttribute("aria-disabled") === "true",
    top: Math.round(box.top), left: Math.round(box.left), lit, sum };
}));

let page = await open(true);
await openImage(page);
const unmodelled = await tiles(page);
await check(unmodelled.map((t) => `${t.label} ${t.key}`).join(", ") === "Model 1, No markings 2, Side by side 3" && unmodelled.every((t) => t.faded),
  "an image open with no model yet: the tiles of 1, 2 and 3 stay in the tray, faded", unmodelled);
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

// the numbered views (req/shell/image/keys, req/shell/image/views-2d): 1 Model alone, 2 No markings, 3 Side by side, the
// shell's in the 2D viewer; each held shows its view until let go, and a click on its row keeps it
const ticked = () => page.evaluate(() => $("#show-markings").checked);
const look = () => page.evaluate(() => ({ image: getComputedStyle($("#base")).visibility !== "hidden" && getComputedStyle($("#shrunk")).visibility !== "hidden",
  beside: !!$("#beside")?.checkVisibility(), right: $("#beside") ? $("#beside").getBoundingClientRect().left >= $("#base").getBoundingClientRect().right : null }));
let rows = await legend(page);
await idle(page);
const drawn = await tiles(page);
await check(drawn.every((t) => !t.faded && t.lit > 0 && t.top === drawn[0].top) && drawn[1].left > drawn[0].left && drawn[2].left > drawn[1].left,
  "with a model, the three tiles sit in one row, none faded, each with a picture of the image", drawn);
await check(new Set(drawn.map((t) => t.sum)).size === 3, "each tile's picture shows its own view: the model alone, the image bare, the two side by side", drawn);
await check(rows.map((r) => `${r.label} ${r.key}`).join(", ") === "Model 1, No markings 2, Side by side 3" && !rows.some((r) => r.lit),
  "with a model on the image, the keys legend lists Model on 1, No markings on 2 and Side by side on 3, none blue", rows);
await page.keyboard.down("Digit1");
const alone = { look: await look(), kinds: await shownKinds(page), lit: (await legend(page))[0].lit };
await page.keyboard.up("Digit1");
await check(!alone.look.image && alone.kinds === "tools model" && alone.lit && (await look()).image,
  "1 held hides the image and keeps the model over it, its row blue; let go, the image is back", alone);
await page.click("#alone-key");
const keptAlone = await look();
await page.click("#alone-key");
await check(!keptAlone.image && (await look()).image, "a click on Model keeps the model alone, another shows the image again", keptAlone);
await page.keyboard.down("Digit3");
const side = { look: await look(), kinds: await shownKinds(page) };
await page.keyboard.up("Digit3");
await check(side.look.image && side.look.beside && side.look.right && side.kinds === "tools model" && !(await look()).beside,
  "3 held shows the image alone beside the image with the model; let go, one image", side);
await page.click("#side-key");
const keptSide = await look();
await page.click("#side-key");
await check(keptSide.beside && !(await look()).beside, "a click on Side by side keeps the two, another one", keptSide);
await page.keyboard.down("Digit2");
const bare = { kinds: await shownKinds(page), ticked: await ticked(), lit: (await legend(page))[1].lit };
await page.keyboard.up("Digit2");
await check(bare.kinds === "tools" && !bare.ticked && bare.lit && await shownKinds(page) === "tools model" && await ticked(),
  "2 held hides the markings, Markings unticked and its row blue; let go, they are back", bare);
await page.keyboard.press("Numpad2");
await check(await shownKinds(page) === "tools model", "2 pressed and let go on the number pad leaves the markings as they were", await kinds(page));
await page.click("#markings-key");
rows = await legend(page);
await check(await shownKinds(page) === "tools" && rows[1].lit && !(await ticked()), "clicking No markings hides the model, its row blue and the Show menu's Markings unticked", { kinds: await kinds(page), rows });
await page.click("#markings-key");
await check(await shownKinds(page) === "tools model" && !(await legend(page))[1].lit && await ticked(), "clicking it again shows the markings, row and menu with it", await kinds(page));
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
