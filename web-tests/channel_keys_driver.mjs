// Drives the channels' keys (req/shell/image/channel-keys) in headless Chromium on TestStudy, a stand-in for its Python,
// on a drawn flat image of three channels the page reads itself: a keycap a channel on 1 to 3, its name on it and a dot
// of its colour, over the views' row; its key held flips the channel until let go, a click keeps it, the Image box's
// row and the picture with it; and none with no image open. Exits 1 on a failed check.
// How it works: which channels show is read off the picture itself: one pixel of the drawn image, copied to a canvas of
// its own, holds a channel's red, green or blue only while that channel shows.
//   node web-tests/channel_keys_driver.mjs
import { testWorld, standInWorker, openFromDrive, image, check, look, idle } from "./world.mjs";

const w = await testWorld({ serves: { "/web/worker.js": standInWorker(), "/web/vendor/wheels.json": "[]" } });
w.site.withoutGoogleClient();
const S = 24;
const FLAT = image.tiff("three.tif", { width: S, height: S, planes: 3, bps: 1, value: () => 200, description: "ImageJ=1.54f\nimages=3\nchannels=3\nhyperstack=true\n" });
w.studies.edit("teststudy", (m) => ({ ...m, view: { stretch: false },
  channels: [{ name: "CD31", colour: "#ff0000", shown: true }, { name: "DAPI", colour: "#0000ff", shown: true }, { name: "Iba1", colour: "#00ff00", shown: false }] }));
const page = await w.device().opens("teststudy");

const caps = () => look(page, () => [...document.querySelectorAll("#keys-legend .key-row[data-channel]")].filter((r) => r.checkVisibility()).map((r) => {
  const b = r.querySelector("button"), at = (el, pseudo) => { const s = getComputedStyle(el, pseudo); return [s.color, s.opacity, s.fill, s.backgroundColor].join(); };
  return { key: r.querySelector(".key-hint").textContent, name: b.textContent.trim(), on: b.getAttribute("aria-pressed") === "true",
    ring: getComputedStyle(b.querySelector(".key-thumb"), "::before").borderTopColor, fill: getComputedStyle(b.querySelector(".key-thumb"), "::before").backgroundColor, edge: getComputedStyle(b.querySelector(".cap-rim")).stroke,
    letter: getComputedStyle(r.querySelector(".key-hint")).color,
    rest: [at(b.querySelector(".key-label")), at(b.querySelector(".key-thumb")), at(b.querySelector(".cap-top"))].join(" | "), help: b.dataset.help, top: b.getBoundingClientRect().top };
}));
// how many thin lines bound a channel's circle on the light page, and on the dark one
const lines = (theme) => look(page, (theme) => {
  const was = document.documentElement.dataset.theme;
  document.documentElement.dataset.theme = theme;
  const n = [...document.querySelectorAll("#keys-legend .key-row[data-channel] .key-thumb")].map((t) => (getComputedStyle(t, "::before").boxShadow.match(/rgba?\([^)]*\)|color\([^)]*\)/g) || []).filter((c) => !/[,/] 0\)$/.test(c)).length);
  if (was) document.documentElement.dataset.theme = was; else delete document.documentElement.dataset.theme;
  return n.join();
}, theme);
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
check(at.map((c) => c.ring).join(" ") === "rgb(255, 0, 0) rgb(0, 0, 255) rgb(0, 255, 0)" && at[0].fill === at[0].ring && at[1].fill === at[1].ring && at[2].fill === "rgba(0, 0, 0, 0)",
  "each cap has a circle of its channel's colour, full while the channel shows and empty while it is hidden", at);
check(await lines("light") === "1,1,2" && await lines("dark") === "0,0,0", "on the light page a thin line bounds each circle, and the inside of an empty one, so a white channel is seen", { light: await lines("light"), dark: await lines("dark") });
check(at[0].edge === at[1].edge && at[1].edge !== at[2].edge && at[0].letter === at[1].letter && at[1].letter !== at[2].letter && new Set(at.map((c) => c.rest)).size === 1, "its lit edge and letter alone say a key is on: the label and the top are the same off", at);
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
await page.$eval("#show-1", (b) => b.click());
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
