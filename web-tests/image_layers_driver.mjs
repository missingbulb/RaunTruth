// Drives the image's layers (req/shell/image/layers, req/shell/image/markings-key) in headless Chromium on TestStudy, against the stand-in Google
// of stand_in_drive.mjs: the overlay's three kinds in their order, each study layer inside its kind's, a layer asked for with
// no kind or another refused, and which kinds show in view mode, in edit mode and with the markings turned off, by the Show
// menu's Markings or by key W (req/shell/image/markings-key); the 2D viewer's Model alone on Q (req/shell/image/views-2d),
// held or kept by a click, and no side by side.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_layers_driver.mjs ANSWERS STUDIES ROOT
// How it works: past a person's acts and reads, one case calls the 2D viewer's own layer() in the page with no kind
// and with a kind it lacks, to read the error each is refused with: no control of the page asks for a layer.
import { fromScratch, standIn, kit, until, untilModeled, look, panel } from "./world.mjs";
import { views } from "./keys_legend.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir });
const { w, open, check, done } = drive;
const png = w.driveFiles().find((f) => /\.png$/.test(f.name));
const { openImage, counted } = kit({ drive, png });

// the overlay's kinds in their order, each shown or not, and the layers inside each
const kinds = (page) => look(page, () => [...document.querySelectorAll("#overlay > g[data-kind]")].map((g) => ({
  kind: g.dataset.kind, shown: getComputedStyle(g).display !== "none", layers: [...g.querySelectorAll(":scope > g[data-layer]")].map((l) => l.dataset.layer) })));
const shownKinds = async (page) => (await kinds(page)).filter((k) => k.shown).map((k) => k.kind).join(" ");
const refused = (page, ...args) => look(page, (a) => { try { window.shellForTests.viewer.layer(...a); return null; } catch (e) { return e.message; } }, args);

// the keys legend's views as keycaps (req/shell/image/keys): in one row, whether its label lies
// on its front edge, under its picture, and what shows behind the tray
const tiles = (page) => look(page, () => [...document.querySelectorAll(".key-tiles > .key-row:not([data-channel])")].filter((r) => r.checkVisibility()).map((r) => {
  const b = r.querySelector(".key-chip"), box = b.getBoundingClientRect();
  const icon = b.querySelector(".key-thumb").getBoundingClientRect(), label = b.querySelector(".key-label").getBoundingClientRect();
  return { label: b.querySelector(".key-label").textContent, key: r.querySelector(".key-hint").textContent,
    top: Math.round(box.top), left: Math.round(box.left), onEdge: label.top >= icon.bottom - 0.5 && label.bottom <= box.bottom,
    tray: getComputedStyle(r.parentElement).backgroundColor };
}));

let page = await open(true);
await openImage(page);
const unmodelled = await tiles(page);
await check(unmodelled.length === 0, "an image open with no model yet shows no view tiles: Q, W and E are hidden until there is a model", unmodelled);
await fromScratch(page, "#run", { edit: false });
await counted(page);
await until(page, () => !!document.querySelector('canvas[data-layer="study:counted"]'));
let k = await kinds(page);
await check(k.map((x) => x.kind).join(" ") === "tools model edit", "the overlay holds the three kinds, bottom to top tools, model, edit", k);
await check(k.find((x) => x.kind === "model").layers.includes("study:marks"), "the study's drawing is a layer inside the model's", k);
await check(/tools, model, edit/.test(await refused(page, "nameless") ?? "") && /tools, model, edit/.test(await refused(page, "odd", "glyphs") ?? ""),
  "a layer asked for with no kind, or another, is refused, the error naming the three", [await refused(page, "nameless"), await refused(page, "odd", "glyphs")]);
await check(await shownKinds(page) === "tools model", "in view mode the tools and the model show, the edit glyphs do not", await kinds(page));

// the toolbar has no Show menu: its views are the keys legend's (req/shell/image/toolbar)
await check(!(await page.locator("#show").count()) && !(await page.locator("#show-markings").count()), "the toolbar has no Show menu");

// the views (req/shell/image/keys, req/shell/image/views-2d): Q Model alone and W Markings, the shell's in the
// 2D viewer, and no side by side; each held shows its view until let go, and a click on its row keeps it
const ticked = () => look(page, () => window.shellForTests.page.get("modelShown"));
const layers = () => look(page, () => ({ image: getComputedStyle($("#base")).visibility !== "hidden" && getComputedStyle($("#shrunk")).visibility !== "hidden",
  canvases: document.querySelectorAll("#stage canvas").length }));
let rows = await views(page);
const drawn = await tiles(page);
await check(drawn.length === 2 && drawn[0].top === drawn[1].top && drawn[1].left > drawn[0].left,
  "with a model, the two tiles sit in one row", drawn);
await check(drawn.every((t) => t.onEdge && t.tray === "rgba(0, 0, 0, 0)"), "each cap's label lies on its front edge under its picture, the tray behind them clear", drawn);
await check(rows.map((r) => `${r.label} ${r.key}`).join(", ") === "Model Q, Markings W" && rows.map((r) => r.lit).join() === "false,true",
  "with a model on the image, the keys legend lists Model on Q and Markings on W, only Markings blue, the markings showing", rows);
await page.keyboard.down("KeyQ");
const alone = { look: await layers(), kinds: await shownKinds(page), lit: (await views(page))[0].lit };
await page.keyboard.up("KeyQ");
await check(!alone.look.image && alone.kinds === "tools model" && alone.lit && (await layers()).image,
  "Q held hides the image and keeps the model over it, its row blue; let go, the image is back", alone);
await page.click("#alone-key");
const keptAlone = await layers();
await page.click("#alone-key");
await check(!keptAlone.image && (await layers()).image, "a click on Model keeps the model alone, another shows the image again", keptAlone);
const one = await layers();
await page.keyboard.down("KeyE");
const side = { look: await layers(), kinds: await shownKinds(page) };
await page.keyboard.up("KeyE");
await check(side.look.image && side.look.canvases === one.canvases && side.kinds === "tools model" && !(await page.locator("#side-key").count()),
  "there is no side by side: E on a flat image shows nothing else", side);
await page.keyboard.down("KeyW");
const bare = { kinds: await shownKinds(page), ticked: await ticked(), lit: (await views(page))[1].lit };
await page.keyboard.up("KeyW");
await check(bare.kinds === "tools" && !bare.ticked && !bare.lit && await shownKinds(page) === "tools model" && await ticked() && (await views(page))[1].lit,
  "W held hides the markings, Markings unticked in the menu and off in the legend; let go, they are back, both on again", bare);
await page.keyboard.press("w");
await check(await shownKinds(page) === "tools model", "W pressed and let go leaves the markings as they were", await kinds(page));
await page.click("#markings-key");
rows = await views(page);
await check(await shownKinds(page) === "tools" && !rows[1].lit && !(await ticked()), "clicking Markings hides the model, its tile off", { kinds: await kinds(page), rows });
await page.click("#markings-key");
await check(await shownKinds(page) === "tools model" && (await views(page))[1].lit && await ticked(), "clicking it again shows the markings, its tile with them", await kinds(page));
await page.click("#markings-key");
await check(await shownKinds(page) === "tools" && !(await ticked()), "and again hides them", await kinds(page));

// edit mode: the model off stays off, its edit glyphs with it; W shows both, the selected mark's ring among the glyphs
await page.click("#edit-mode");
await until(page, () => document.documentElement.hasAttribute("data-annotating"));
await untilModeled(page, "teststudy");
await check(await shownKinds(page) === "tools" && !(await ticked()), "entering edit mode keeps the markings off, the edit glyphs hidden with them", await kinds(page));
await page.click("#markings-key");
await check(await shownKinds(page) === "tools model edit", "in edit mode, with the model on, the edit glyphs show over it", await kinds(page));
await panel(page, "tasks").click("#fx-add");
const center = await until(page, () => { const c = document.querySelector('[data-layer="study:marks"] circle'); if (!c) return null; const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(...center);
k = await kinds(page);
await check(k.find((x) => x.kind === "edit").layers.includes("study:selected") && await look(page, () => !!document.querySelector('#overlay g[data-kind="edit"] g[data-layer="study:selected"] [data-id]')),
  "the selected mark's ring is TestStudy's edit glyph", k);
await page.click("#markings-key");
await check(await shownKinds(page) === "tools", "in edit mode too, the markings turned off hide the model and its edit glyphs", await kinds(page));

await done();
