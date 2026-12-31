// Drives how the keys over the image look (req/shell/image/keys-look) in headless Chromium on TestStudy, a stand-in for
// its Python: tip 36's link opens Settings on the keys' part, whose sample follows its controls before Save; Save draws
// the keys so and saves them to the user's settings file; Cancel changes nothing; and a device holding the settings opens
// with them. And a tip's link opens what its words name, and is plain words where the page has no such control to press.
// Exits 1 on a failed check.
// How it works: the 3D view is drawn by the browser's software renderer, chosen by engine, so a stack has all three rows
// of keys, whose boxes are measured against each other.
//   node web-tests/keys_look_driver.mjs
import { SOFTWARE_3D } from "./engine.mjs";
import { testWorld, standInWorker, openFromDrive, image, check, look, idle, stillAt } from "./world.mjs";

const w = await testWorld({ serves: { "/web/worker.js": standInWorker(), "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const STACK = image.tiff("stack.tif", { width: 24, height: 24, planes: 8, bps: 1, resolution: [[1, 1], [1, 1]], value: () => 200, description: "ImageJ=1.54f\nimages=8\nchannels=2\nslices=4\nhyperstack=true\nunit=micron\n" });
const FLAT = image.tiff("two.tif", { width: 24, height: 24, planes: 2, bps: 1, value: () => 200, description: "ImageJ=1.54f\nimages=2\nchannels=2\nhyperstack=true\n" });
w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local", "store"] },
  channels: [{ name: "Acme red", colour: "#ff0000", shown: true }, { name: "Acme blue", colour: "#0000ff", shown: true }] }));
const LOOK = "rauntruth-keys-look", SIZE = "rauntruth-keys-size", CLEAR = "rauntruth-keys-clear";

const drawn = (page, sel) => look(page, (s) => {
  const l = document.querySelector(s), b = l.querySelector("[data-channel] .key-chip").getBoundingClientRect();
  return { look: l.dataset.keysLook, opacity: Number(getComputedStyle(l).opacity), width: Math.round(b.width), body: l.querySelector("[data-channel] .cap").checkVisibility() };
}, sel);
const toTip = async (page, n) => { while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== String(n)) await page.click("#idle-tip-next"); };
const linked = (page) => look(page, () => document.querySelector("#idle-tip-text button")?.textContent ?? null);
const slide = (page, key, v) => page.locator(`#settings-dlg input[name="${key}"]`).fill(String(v));

const ada = w.user("ada@acme.example").named("Ada").annotates("teststudy");
ada.manages(w.studyFolder("teststudy"));
let device = w.device().signedInAs(ada);
let page = await device.opens("teststudy");
await idle(page);
await toTip(page, 36);
await page.click("#idle-tip-text button");
// grown to its size, which what is measured in it takes
await stillAt(page, "#settings-dlg");
const at = await look(page, () => { const g = document.querySelector('#settings-dlg [data-group="keys"]'), l = document.querySelector("#settings-list").getBoundingClientRect(), r = g.getBoundingClientRect();
  return { open: document.querySelector("#settings-dlg").open, ringed: g.classList.contains("tip-ringed"), top: r.top >= l.top - 1 && r.top < l.bottom }; });
check(at.open && at.ringed && at.top, "tip 36's link opens Settings with the keys' part in view and rung", at);
const SAMPLE = "#settings-dlg .keys-sample .keys-legend", first = await drawn(page, SAMPLE);
check(first.look === "keyboard" && first.opacity === 0.8 && first.width === 64 && first.body, "a user who never chose has an old keyboard's keys, a little see-through", first);
await page.selectOption(`#settings-dlg select[name="${LOOK}"]`, "laptop");
await slide(page, SIZE, 125);
await slide(page, CLEAR, 50);
const tried = await drawn(page, SAMPLE);
check(tried.look === "laptop" && tried.opacity === 0.5 && tried.width === 80 && !tried.body, "the sample follows the look, the size and the transparency before Save", tried);
await page.click("#settings-cancel");
check((await look(page, (ks) => ks.map((k) => localStorage.getItem(k)), [LOOK, SIZE, CLEAR])).every((v) => v === null), "Cancel keeps none of them");

await page.click("#idle-tip-text button");
await stillAt(page, "#settings-dlg");
check((await drawn(page, SAMPLE)).look === "keyboard", "... and Settings opens again on what is kept");
await page.selectOption(`#settings-dlg select[name="${LOOK}"]`, "laptop");
await slide(page, SIZE, 125);
await slide(page, CLEAR, 50);
await page.click("#settings-save");
await idle(page);
const saved = ada.settingsSaved();
check(saved?.[LOOK] === '"laptop"' && saved?.[SIZE] === "125" && saved?.[CLEAR] === "50", "Save keeps the three in the user's settings file, to follow them", saved);
await openFromDrive(page, FLAT);
const now = await drawn(page, "#keys-legend");
check(now.look === "laptop" && now.opacity === 0.5 && now.width === 80 && !now.body, "and the keys over the image are drawn so", now);
await idle(page);
await device.close();

// a device holding them, one of them out of range, as a file written by hand may
device = w.device().with(SOFTWARE_3D).drawsTestStudyIn3d().signedInAs(w.user("bea@acme.example").named("Bea").annotates("teststudy")).keeps({ [LOOK]: '"laptop"', [SIZE]: "900", [CLEAR]: "0" });
page = await device.opens("teststudy");
await openFromDrive(page, STACK);
const kept = await drawn(page, "#keys-legend");
check(kept.look === "laptop" && kept.opacity === 1 && kept.width === 96, "a device holding them opens with them, a size past the slider's end taken as its end", kept);
const covered = await look(page, () => {
  const rows = [...document.querySelectorAll("#keys-legend .key-row")].filter((r) => r.checkVisibility()).map((r) => r.getBoundingClientRect());
  return { rows: new Set(rows.map((r) => Math.round(r.top))).size, over: rows.filter((a) => rows.some((b) => b.top > a.top + 1 && b.top < a.bottom && b.left < a.right && b.right > a.left)).length };
});
check(covered.rows === 3 && covered.over === 0, "a laptop's rows stand clear of each other", covered);
await idle(page);
await device.close();

// the other tips' links: each opens what its words name; Study Setup is a link only for whom the page offers it
page = await w.device().signedInAs(ada).opens("teststudy");
await idle(page);
const OPENS = [[15, "Open Image", "#remote-dlg, #image-dlg"], [20, "online icon", "#usage-dlg"], [25, "Add my Study", "#request-dlg"]];
for (const [n, words] of OPENS) {
  await toTip(page, n);
  const says = await linked(page);
  await page.click("#idle-tip-text button");
  await idle(page);
  const open = await look(page, () => [...document.querySelectorAll("dialog[open]")].map((d) => d.id));
  check(says === words && open.length === 1, `tip ${n}'s ${words} opens its dialog`, { says, open });
  await page.keyboard.press("Escape");
}
await toTip(page, 27);
check(await linked(page) === "Study Setup", "a tip names Study Setup as a link to someone who may set the study up", await linked(page));
await idle(page);
page = await w.device().signedInAs(w.user("visitor@acme.example").named("Acme Visitor")).opens("teststudy");
await idle(page);
await toTip(page, 27);
const setup = await look(page, () => ({ offered: !document.querySelector("#open-setup").hidden, words: document.querySelector("#idle-tip-text").textContent }));
check(!setup.offered && await linked(page) === null && setup.words.startsWith("In Study Setup,"), "... and in plain words to someone the page does not offer it", setup);
await w.end();
process.exit(0);
