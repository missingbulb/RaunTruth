// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS
// (tests/test_study_runs.py), its study.json served declaring two actions that mirror the 2D viewer's Ruler and the
// teststudy's Pins buttons, and checks req/shell/image/keys: the key presses the button, only while it is shown and on, with exactly
// its modifiers, once per press, never while typing in a field or with a menu open; the keys legend at the image's
// bottom left lists only the actions that act, a toggle's row filled blue while its button is on and a held key's
// while it is held; and each button carries its key.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/keys_driver.mjs ANSWERS IMAGE.png STUDIES
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { frames } from "./page_frames.mjs";
import { pw, launch, expecting, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { ENGINE, LAUNCH } from "./engine.mjs";
import { world } from "./world.mjs";

const [answers, image, studies] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy, heap: 0, files: 0 });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + STAND_IN,
  "/web/vendor/wheels.json": "[]",
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});

const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };
let failed = false;

// TestStudy as one loading from this computer, declaring two actions of the shell's own buttons
w.studies.fromThisComputer("teststudy");
w.studies.edit("teststudy", (m) => {
  m.actions = [
    { id: "ruler", label: "Ruler", keys: ["KeyR"], kind: "toggle", control: "#ruler-btn", legend: true },
    { id: "pins", label: "Pins", keys: ["Alt+KeyG"], kind: "toggle", control: "#fx-pins", legend: true },
    // no state of the view: it acts and its button carries its key, with no row in the legend
    { id: "zoom", label: "Zoom in", keys: ["KeyZ"], kind: "press", control: "#zoom-in", legend: false },
    // saying nothing of its kind or the legend: a press the legend does not list (req/shell/study/defaults)
    { id: "unsaid", keys: ["KeyX"], control: "#zoom-out" },
    // a numbered view that is no hold (req/shell/image/keys): refused, never wired
    { id: "seventh", label: "Pins", keys: ["Digit7"], kind: "toggle", control: "#fx-pins", legend: true },
  ];
});
const device = w.device();
const consoleErrors = [];
(await device.context()).on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
let page;

const BLUE = /^rgba?\(\s*\d{1,2},\s*\d+,\s*2\d\d(,\s*1)?\)$/;
const legend = () => page.evaluate((blue) => {
  const box = document.querySelector(".keys-legend"), v = $("#image-view").getBoundingClientRect();
  const rows = [...(box?.querySelectorAll(".key-chip") || [])].filter((b) => b.checkVisibility()).map((b) => {
    const k = b.nextElementSibling, r = b.getBoundingClientRect(), kr = k.getBoundingClientRect();
    return { label: b.textContent.trim(), key: k.textContent.trim(), lit: new RegExp(blue).test(getComputedStyle(b).backgroundColor),
      faded: Number(getComputedStyle(k).opacity) < 1, beside: kr.left >= r.right && kr.left - r.right < 16,
      corner: r.left - v.left < 24 && v.bottom - box.getBoundingClientRect().bottom < 40 && r.bottom <= box.getBoundingClientRect().bottom + 0.5 }; // within a layout rounding
  });
  return rows;
}, BLUE.source);
const ruler = () => page.evaluate(() => $("#ruler-btn").getAttribute("aria-pressed") === "true");
const pins = () => page.evaluate(() => $("#fx-pins").getAttribute("aria-pressed") === "true");
// a key pressed where the page hears it, on the element given or the page, writing its Latin letter or the one given:
// whether the page kept it to itself
const press = (code, { on = null, repeat = false, altKey = false, ctrlKey = false, writes = code.replace(/^Key/, "").toLowerCase() } = {}) => page.evaluate(({ code, on, repeat, altKey, ctrlKey, writes }) => {
  const e = new KeyboardEvent("keydown", { code, key: writes, repeat, altKey, ctrlKey, bubbles: true, cancelable: true });
  (on ? document.querySelector(on) : document.body).dispatchEvent(e);
  document.body.dispatchEvent(new KeyboardEvent("keyup", { code, key: e.key, bubbles: true }));
  return e.defaultPrevented;
}, { code, on, repeat, altKey, ctrlKey, writes });

try {
  // the study's numbered view that is no hold is refused as the study comes in, with an error naming it
  await expecting(/seventh/, async () => {
    page = await device.opens("teststudy");
  });
  // no image: the Ruler button is off, so its key does nothing and the legend lists neither
  check((await legend()).length === 0, "with the buttons off the legend lists nothing", await legend());
  check(!(await press("KeyR")) && !(await ruler()), "R does nothing while the Ruler button is off");

  await page.setInputFiles("#file", image);
  check(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
  let rows = await legend();
  check(rows.map((r) => `${r.label} ${r.key}`).join(", ") === "Ruler R, Pins Alt+G" && rows.every((r) => r.faded && r.beside && r.corner && !r.lit),
    "the legend lists the actions that act, in the study's order, at the image's bottom left, each key faded beside its label", rows);
  const spacing = await page.evaluate(() => {
    const [a, b] = [...document.querySelectorAll(".keys-legend > .key-row")].filter((r) => r.checkVisibility());
    const at = (e) => { const r = e.getBoundingClientRect(); return [e.id || e.className, r.top, r.bottom]; }, around = [];
    for (let e = a.parentElement; e; e = e.parentElement) around.push(at(e));
    return { gap: b.getBoundingClientRect().top - a.getBoundingClientRect().bottom, rows: [at(a), at(b)], around,
      view: [...$("#view").children].filter((c) => c.checkVisibility()).map(at), window: innerHeight };
  });
  // Firefox gives a rect's edges as float32, so a 6px gap between fractional edges reads 6.00006
  check(Math.abs(spacing.gap - 6) < 0.01, "the legend's rows stand 6px apart", spacing);
  const hint = await page.evaluate(() => ({ text: $("#ruler-btn kbd")?.textContent, keys: $("#ruler-btn").getAttribute("aria-keyshortcuts") }));
  check(hint.text === "R" && hint.keys === "R", "the Ruler button carries its key", hint);
  const z0 = await page.textContent("#zoom-label");
  const zoomed = await press("KeyZ");
  const zoom = await page.evaluate(() => ({ text: $("#zoom-in kbd")?.textContent, label: $("#zoom-label").textContent }));
  check(zoomed && zoom.label !== z0 && zoom.text === "Z" && !rows.some((r) => r.label === "Zoom in"),
    "an action that is no state of the view acts and its button carries its key, with no row in the legend", { z0, zoom, rows });
  const x0 = await page.textContent("#zoom-label");
  const unsaid = await press("KeyX");
  const out = await page.evaluate(() => $("#zoom-out kbd")?.textContent);
  check(unsaid && (await page.textContent("#zoom-label")) !== x0 && out === "X" && !(await legend()).some((r) => r.label === "Zoom out"),
    "an action saying nothing of its kind or the legend is a press, its button carrying its key, with no row in the legend", { x0, out });
  check(!(await press("Digit7")) && !(await pins()) && consoleErrors.some((t) => /seventh is a numbered view: give it kind hold/.test(t)),
    "a numbered view declared as anything but a hold is refused, never wired, with an error naming it", consoleErrors);

  check(await press("KeyR") && (await ruler()) && (await legend())[0].lit, "R presses Ruler, kept from the page, its row filled blue while it is on");
  check(!(await press("KeyR", { repeat: true })) && (await ruler()), "R held down presses it once");
  check(!(await press("KeyR", { ctrlKey: true })) && (await ruler()), "Ctrl+R is not R");
  // a field of the test's own: the page's studies keep none of theirs beside the image
  await page.evaluate(() => document.body.append(Object.assign(document.createElement("input"), { id: "test-field" })));
  check(!(await press("KeyR", { on: "#test-field" })) && (await ruler()), "R in a field does nothing");
  await page.evaluate(() => document.querySelector("#test-field").remove());
  await page.evaluate(() => { const m = document.querySelector("details.menu"); m.hidden = false; m.open = true; });
  // the menu open takes the keyboard to its search field; Escape there closes it, as a person closes it, and takes the
  // keyboard back out: a menu closed under a field still holding the keyboard leaves it there in WebKit
  await page.waitForFunction(() => document.activeElement?.id === "study-search");
  check(!(await press("KeyR")) && (await ruler()), "R with a menu open does nothing");
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => !document.querySelector("details.menu").open), "Escape closes the menu");
  check(await press("KeyR") && !(await ruler()) && !(await legend())[0].lit, "R again lets Ruler go, its row grey again");
  check(await press("KeyR", { writes: "ר" }) && (await ruler()), "on a Hebrew layout the key at R's place presses Ruler");
  await press("KeyR");

  check(!(await press("KeyG")) && !(await pins()), "G alone is not Alt+G");
  check(await press("KeyG", { altKey: true }) && (await pins()), "Alt+G presses Pins");


  // a key held fills its row blue until let go
  await page.keyboard.down("r");
  const held = (await legend())[0].lit;
  // the key held after it acted: its repeats are kept from the page too, and press nothing more
  const repeatKept = await page.evaluate(() => {
    const e = new KeyboardEvent("keydown", { code: "KeyR", key: "r", repeat: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(e); return e.defaultPrevented;
  });
  const stillOn = await ruler();
  await page.keyboard.up("r");
  await page.keyboard.press("r");
  check(held, "a key held fills its row blue");
  check(repeatKept && stillOn, "a held key that acted keeps its repeats from the page, pressing once", { repeatKept, stillOn });

  // clicking a row does what its key does
  await page.click("#key-ruler");
  check(await ruler(), "clicking the Ruler row presses Ruler");
  await page.click("#key-ruler");

  // a control off takes its row away
  await page.evaluate(() => { $("#ruler-btn").disabled = true; });
  await frames(page);
  rows = await legend();
  check(rows.map((r) => r.key).join() === "Alt+G", "a control turned off takes its row out of the legend", rows);
} catch (e) {
  failed = true; console.error(e);
}
await done(failed ? 1 : 0);
