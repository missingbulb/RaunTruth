// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS
// (tests/test_study_runs.py), its study.json served declaring two actions that mirror the 2D viewer's Ruler and the
// teststudy's Pins buttons, the second in its panel's own frame, and checks req/shell/image/keys: the key presses the button, only while it is shown and on, with exactly
// its modifiers, once per press, never while typing in a field or with a menu open; the keys legend at the image's
// bottom left lists only the actions that act, a toggle's row filled blue while its button is on and a held key's
// while it is held; and each button carries its key.
// How it works: whether the page kept a key to itself is the keydown event's defaultPrevented, which nothing on the
// page shows, so it dispatches each key as a keydown of its own in the page (a repeat and each modifier set as the case
// needs) and reads that back; and it turns the Ruler button off in the page, a state no act of a person's gives with
// Pins still on, to see its row leave the legend.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/keys_driver.mjs ANSWERS IMAGE.png STUDIES
import { testWorld, expecting, check, frames, fromScratch, look, act, panel } from "./world.mjs";

const [answers, image, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies, opensImages: true, serves: { "/web/vendor/wheels.json": "[]" } });
let failed = false;

// TestStudy as one loading from this computer, declaring two actions of the shell's own buttons
w.studies.fromThisComputer("teststudy");
w.studies.edit("teststudy", (m) => {
  m.actions = [
    { id: "ruler", label: "Ruler", keys: ["KeyL"], kind: "toggle", control: "#ruler-btn", legend: true },
    { id: "pins", label: "Pins", keys: ["Alt+KeyG"], kind: "toggle", control: "#fx-pins", legend: true },
    // no state of the view: it acts and its button carries its key, with no row in the legend
    { id: "zoom", label: "Zoom in", keys: ["KeyZ"], kind: "press", control: "#zoom-in", legend: false },
    // saying nothing of its kind or the legend: a press the legend does not list (req/shell/study/defaults)
    { id: "unsaid", keys: ["KeyX"], control: "#zoom-out" },
    // on a key the shell keeps for the channels and the views (req/shell/image/keys): refused, never wired
    { id: "seventh", label: "Pins", keys: ["Digit7"], kind: "toggle", control: "#fx-pins", legend: true },
  ];
});
const consoleErrors = [];
const device = w.device().hearsConsole((m) => { if (m.type === "error") consoleErrors.push(m.text); });
let page;

const BLUE = /^rgba?\(\s*\d{1,2},\s*\d+,\s*2\d\d(,\s*1)?\)$/;
const legend = () => look(page, (blue) => {
  const box = document.querySelector(".keys-legend"), v = $("#image-view").getBoundingClientRect();
  const rows = [...(box?.querySelectorAll(".key-row:not(.key-tile) > .key-chip") || [])].filter((b) => b.checkVisibility()).map((b) => {
    const k = b.nextElementSibling, r = b.getBoundingClientRect(), kr = k.getBoundingClientRect();
    return { label: b.textContent.trim(), key: k.textContent.trim(), lit: new RegExp(blue).test(getComputedStyle(b).backgroundColor),
      faded: Number(getComputedStyle(k).opacity) < 1, beside: kr.left >= r.right && kr.left - r.right < 16,
      corner: r.left - v.left < 24 && v.bottom - box.getBoundingClientRect().bottom < 40 && r.bottom <= box.getBoundingClientRect().bottom + 0.5 }; // within a layout rounding
  });
  return rows;
}, BLUE.source);
const ruler = () => look(page, () => $("#ruler-btn").getAttribute("aria-pressed") === "true");
const pins = () => look(panel(page, "summary"), () => document.querySelector("#fx-pins").getAttribute("aria-pressed") === "true");
// a key pressed where the page hears it, on the element given or the page, writing its Latin letter or the one given:
// whether the page kept it to itself
const press = (code, { on = null, repeat = false, altKey = false, ctrlKey = false, writes = code.replace(/^Key/, "").toLowerCase() } = {}) => act(page, ({ code, on, repeat, altKey, ctrlKey, writes }) => {
  const e = new KeyboardEvent("keydown", { code, key: writes, repeat, altKey, ctrlKey, bubbles: true, cancelable: true });
  (on ? document.querySelector(on) : document.body).dispatchEvent(e);
  document.body.dispatchEvent(new KeyboardEvent("keyup", { code, key: e.key, bubbles: true }));
  return e.defaultPrevented;
}, { code, on, repeat, altKey, ctrlKey, writes });

try {
  // the study's action on a key the shell keeps is refused as the study comes in, with an error naming it
  await expecting(/seventh/, async () => {
    page = await device.opens("teststudy");
  });
  // no image: the Ruler button is off, so its key does nothing and the legend lists neither
  check((await legend()).length === 0, "with the buttons off the legend lists nothing", await legend());
  check(!(await press("KeyL")) && !(await ruler()), "L does nothing while the Ruler button is off");

  await page.setInputFiles("#file", image);
  check(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
  // Pins is in the Summary, folded until there is a model, its key off till then
  check((await legend()).map((r) => r.label).join() === "Ruler", "a control in a box folded away has no row", await legend());
  await expecting(/seventh/, () => fromScratch(page, "#run", { edit: false }));
  let rows = await legend();
  check(rows.map((r) => `${r.label} ${r.key}`).join(", ") === "Ruler L, Pins Alt+G" && rows.every((r) => r.faded && r.beside && r.corner && !r.lit),
    "the legend lists the actions that act, in the study's order, at the image's bottom left, each key faded beside its label", rows);
  const spacing = await look(page, () => {
    const [a, b] = [...document.querySelectorAll(".keys-legend > .key-row")].filter((r) => r.checkVisibility());
    const at = (e) => { const r = e.getBoundingClientRect(); return [e.id || e.className, r.top, r.bottom]; }, around = [];
    for (let e = a.parentElement; e; e = e.parentElement) around.push(at(e));
    return { gap: b.getBoundingClientRect().top - a.getBoundingClientRect().bottom, rows: [at(a), at(b)], around,
      view: [...$("#view").children].filter((c) => c.checkVisibility()).map(at), window: innerHeight };
  });
  // Firefox gives a rect's edges as float32, so a 6px gap between fractional edges reads 6.00006
  check(Math.abs(spacing.gap - 6) < 0.01, "the legend's rows stand 6px apart", spacing);
  const hint = await look(page, () => ({ text: $("#ruler-btn kbd")?.textContent, keys: $("#ruler-btn").getAttribute("aria-keyshortcuts") }));
  check(hint.text === "L" && hint.keys === "L", "the Ruler button carries its key", hint);
  const z0 = await page.textContent("#zoom-label");
  const zoomed = await press("KeyZ");
  const zoom = await look(page, () => ({ text: $("#zoom-in kbd")?.textContent, label: $("#zoom-label").textContent }));
  check(zoomed && zoom.label !== z0 && zoom.text === "Z" && !rows.some((r) => r.label === "Zoom in"),
    "an action that is no state of the view acts and its button carries its key, with no row in the legend", { z0, zoom, rows });
  const x0 = await page.textContent("#zoom-label");
  const unsaid = await press("KeyX");
  const out = await look(page, () => $("#zoom-out kbd")?.textContent);
  check(unsaid && (await page.textContent("#zoom-label")) !== x0 && out === "X" && !(await legend()).some((r) => r.label === "Zoom out"),
    "an action saying nothing of its kind or the legend is a press, its button carrying its key, with no row in the legend", { x0, out });
  check(!(await press("Digit7")) && !(await pins()) && consoleErrors.some((t) => /seventh is on Digit7, a key the shell keeps/.test(t)),
    "an action on a key the shell keeps for the channels and the views is refused, never wired, with an error naming it", consoleErrors);

  check(await press("KeyL") && (await ruler()) && (await legend())[0].lit, "L presses Ruler, kept from the page, its row filled blue while it is on");
  check(!(await press("KeyL", { repeat: true })) && (await ruler()), "L held down presses it once");
  check(!(await press("KeyL", { ctrlKey: true })) && (await ruler()), "Ctrl+L is not R");
  // a field of the page's own, its image's file chooser: the page's studies keep none of theirs beside the image
  check(!(await press("KeyL", { on: "#file" })) && (await ruler()), "L in a field does nothing");
  await page.click("#study-menu summary");
  // the menu open takes the keyboard to its search field; Escape there closes it, as a person closes it, and takes the
  // keyboard back out: a menu closed under a field still holding the keyboard leaves it there in WebKit
  await page.waitForFunction(() => document.activeElement?.id === "study-search");
  check(!(await press("KeyL")) && (await ruler()), "L with a menu open does nothing");
  await page.keyboard.press("Escape");
  check(await look(page, () => !document.querySelector("details.menu").open), "Escape closes the menu");
  check(await press("KeyL") && !(await ruler()) && !(await legend())[0].lit, "L again lets Ruler go, its row grey again");
  check(await press("KeyL", { writes: "ך" }) && (await ruler()), "on a Hebrew layout the key at L's place presses Ruler");
  await press("KeyL");

  check(!(await press("KeyG")) && !(await pins()), "G alone is not Alt+G");
  check(await press("KeyG", { altKey: true }) && (await pins()), "Alt+G presses Pins");


  // a key held fills its row blue until let go
  await page.keyboard.down("l");
  const held = (await legend())[0].lit;
  // the key held after it acted: its repeats are kept from the page too, and press nothing more
  const repeatKept = await act(page, () => {
    const e = new KeyboardEvent("keydown", { code: "KeyL", key: "l", repeat: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(e); return e.defaultPrevented;
  });
  const stillOn = await ruler();
  await page.keyboard.up("l");
  await page.keyboard.press("l");
  check(held, "a key held fills its row blue");
  check(repeatKept && stillOn, "a held key that acted keeps its repeats from the page, pressing once", { repeatKept, stillOn });

  // clicking a row does what its key does
  await page.click("#key-ruler");
  check(await ruler(), "clicking the Ruler row presses Ruler");
  await page.click("#key-ruler");

  const litPins = async () => (await legend()).find((r) => r.label === "Pins").lit, on = await litPins();
  await panel(page, "summary").click("#fx-pins");
  check(on && !(await litPins()), "pressed in its own panel, Pins's row in the legend follows");
  await panel(page, "summary").click("#fx-pins");

  // a control off takes its row away
  await page.evaluate(() => { $("#ruler-btn").disabled = true; });
  await frames(page);
  rows = await legend();
  check(rows.map((r) => r.key).join() === "Alt+G", "a control turned off takes its row out of the legend", rows);
} catch (e) {
  failed = true; console.error(e);
}
await w.end();
process.exit(failed ? 1 : 0);
