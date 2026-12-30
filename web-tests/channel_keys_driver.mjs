// Drives the channels' keys (req/shell/image/channel-keys) in headless Chromium on TestStudy, a stand-in for its Python,
// on a drawn flat image of three channels the page reads itself: a keycap a channel on 1 to 3, its name on it and its
// colour alone its picture, over the views' row; its key held flips the channel until let go, a click keeps it, the
// Image box's row and the picture with it; and none with no image open. Exits 1 on a failed check.
//   node web-tests/channel_keys_driver.mjs
import { testWorld, standInWorker, openFromDrive, image, check, look, idle } from "./world.mjs";

const w = await testWorld({ serves: { "/web/worker.js": standInWorker(), "/web/vendor/wheels.json": "[]" } });
w.site.withoutGoogleClient();
const S = 24;
const FLAT = image.tiff("three.tif", { width: S, height: S, planes: 3, bps: 1, value: () => 200, description: "ImageJ=1.54f\nimages=3\nchannels=3\nhyperstack=true\n" });
w.studies.edit("teststudy", (m) => ({ ...m, view: { stretch: false },
  channels: [{ name: "CD31", colour: "#ff0000", shown: true }, { name: "DAPI", colour: "#0000ff", shown: true }, { name: "Iba1", colour: "#00ff00", shown: false }] }));
const page = await w.device().opens("teststudy");

const caps = () => look(page, () => [...document.querySelectorAll("#keys-legend .key-row[data-ink]")].filter((r) => r.checkVisibility()).map((r) => {
  const b = r.querySelector("button"), t = b.querySelector(".cap-top");
  return { key: r.querySelector(".key-hint").textContent, name: b.textContent.trim(), on: b.getAttribute("aria-pressed") === "true",
    colour: getComputedStyle(t).fill.match(/[\d.]+/g).map(Number), bare: !b.querySelector(".key-thumb").childElementCount, help: b.dataset.help, top: b.getBoundingClientRect().top };
}));
const said = async () => (await caps()).map((c) => `${c.key} ${c.name}${c.on ? "*" : ""}`).join(", ");
// what the picture shows in its middle, and which rows of the Image box are ticked
const shown = () => look(page, () => {
  const g = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  g.drawImage($("#base"), 12, 12, 1, 1, 0, 0, 1, 1);
  return { pixel: [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v > 0), rows: [0, 1, 2].map((k) => document.querySelector(`#show-${k}`).checked) };
});
const same = (s, on) => JSON.stringify([s.pixel, s.rows]) === JSON.stringify([[on[0], on[2], on[1]], on]);

check(!(await caps()).length, "with no image open no channel has a key");
await openFromDrive(page, FLAT);
const at = await caps();
check(await said() === "1 CD31*, 2 DAPI*, 3 Iba1", "each channel has a keycap on its number, on while it shows", at);
// how far a cap's top leans to the colour at k of red, green and blue
const lean = (c, k) => c.colour[k] - Math.max(...c.colour.filter((_, i) => i < 3 && i !== k));
check(at.every((c) => c.bare) && lean(at[0], 0) > 0.6 && lean(at[1], 2) > 0.6 && lean(at[2], 1) > 0.1 && lean(at[2], 1) < 0.4,
  "a cap's top is its channel's colour alone, a trace of it while it is hidden", at);
check(at[0].help === "CD31: hold 1 to show or hide it while held; click to keep it", "its tooltip says what it does", at[0]);
check(same(await shown(), [true, true, false]), "the image opens as the study shows it", await shown());

await page.keyboard.down("Digit1");
const held = await shown(), heldSaid = await said();
await page.keyboard.up("Digit1");
check(same(held, [false, true, false]) && heldSaid.startsWith("1 CD31,") && same(await shown(), [true, true, false]), "1 held hides its channel, and let go shows it again", { held, heldSaid });
await page.keyboard.down("Numpad3");
const third = await shown();
await page.keyboard.up("Numpad3");
check(same(third, [true, true, true]) && same(await shown(), [true, true, false]), "3 held on the number pad shows a hidden channel, and let go hides it", third);
await page.click("#channel-key-2");
check(same(await shown(), [true, false, false]) && await said() === "1 CD31*, 2 DAPI, 3 Iba1", "a click keeps the channel hidden, its row in the Image box unticked", await shown());
await page.keyboard.down("Digit2");
const back = await shown();
await page.keyboard.up("Digit2");
check(same(back, [true, true, false]) && same(await shown(), [true, false, false]), "its key held flips what is kept", back);
await look(page, () => { const b = document.querySelector("#show-1"); b.checked = true; b.dispatchEvent(new Event("change")); });
await idle(page);
check(await said() === "1 CD31*, 2 DAPI*, 3 Iba1", "a row ticked in the Image box turns its key on", await said());
// the image opened again under a held key: its channels start over, and the key let go flips none of them
await page.keyboard.down("Digit1");
const before = await shown();
await openFromDrive(page, FLAT);
await page.keyboard.up("Digit1");
check(same(before, [false, true, false]) && same(await shown(), [true, true, false]), "a key let go after another image has opened changes nothing in it", { before, now: await shown() });
await w.end();
process.exit(0);
