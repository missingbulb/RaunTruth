// Drives the vascular study's page in a GT stage (web/) in headless Chromium against a stand-in worker
// (stand_in.mjs) whose Execute answers with a model fixture, over a drawn stack. Checks req/vascular/truth/keys: F keeps
// each doubt, F and J judge the area's junction as Junction and They cross do, Space does the Missed step at once, F agrees each width and Space does the area, S skips it;
// no key acts out of tagging, typing in a field, with a menu open, held down, or when its button is off, and a key that
// did not act is left to the page; each button shows its key. The image's keys legend (req/shell/image/keys) lists exactly the keys that act,
// each filled blue while held; the number keys switch the views (req/vascular/model/view): 1 held shows the model alone,
// Ctrl no longer does, 2, the shell's No markings (req/shell/image/markings-key), held hides the lines over the stack,
// 3 held shows side by side, each kept on by clicking its row, no key for Vessel widths or Missed, and a digit typed in
// a field does nothing. Exits 1 on a failed check, 2 when it cannot run.
//   node studies/vascular/web-tests/vessel_keys_driver.mjs STUDIES
import { annotateIfAsked } from "../../../web-tests/annotating.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { frames } from "../../../web-tests/page_frames.mjs";
import { serve, atStage, drawnStack, legend, legendKeys } from "./stand_in.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { pw, launch, check } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "..", "..", "..");
const [studies] = process.argv.slice(2);
const model = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "cd31_frontal_x20_r_1_slices1-12.vessels.json"), "utf8"));
const site = await serve(studies, model);

const browser = await launch(pw), w = world(browser, site.origin);
let failed = false;
// the page at a stage, the stack opened and the algorithm run; where the study asks how to get annotations (its GT stage),
// from scratch chosen: the view toggles are tried in a published study, which is only viewed, and the keys of the walk in a GT one
atStage(browser, "Develop");
let device, page;
async function begin(stage) {
  device = w.device().signedInAs(w.tagger("vascular")).with({ ...SOFTWARE_3D }).withStudy("vascular", { stage });
  page = await device.opens("vascular");
  await openFromDrive(page, { name: model.source, mimeType: "image/tiff", buffer: drawnStack(model) });
  await page.waitForFunction(() => !$("#run").disabled);
  await annotateIfAsked(page, "#run");
  await page.evaluate(() => { $("#notice").hidden = true; });
  check(await page.evaluate(() => !$("#vm-review").hidden), "the review shows");
}

const tasks = () => page.evaluate(() => window.vascular.tasks());
const doc = () => page.evaluate(() => window.vascular.model().model);
// a key pressed where the page hears it, on the element given or the page: whether the page kept it to itself
const press = (code, { on = null, repeat = false } = {}) => page.evaluate(({ code, on, repeat }) => {
  const key = { Space: " ", Backspace: "Backspace" }[code] || code.replace(/^(Key|Digit|Numpad)/, "").toLowerCase();
  const e = new KeyboardEvent("keydown", { code, key, repeat, bubbles: true, cancelable: true });
  (on ? document.querySelector(on) : document.body).dispatchEvent(e);
  document.body.dispatchEvent(new KeyboardEvent("keyup", { code, key, bubbles: true }));
  return e.defaultPrevented;
}, { code, on, repeat });
const state = async () => { const t = await tasks(), m = await doc(); return { area: t.area, key: t.key, junctions: t.junctions.length,
  checked: (m.checked_junctions || []).length, regions: (m.reviewed_regions || []).length, nodes: m.nodes.length }; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// what the main view shows; a row of the keys legend by its key
const mode = () => page.evaluate(() => window.vascular.model().view);
// the view toggles as the Show menu and the keys legend each draw them: label and pressed, in order
const toggles = () => page.evaluate(() => ({
  menu: [...document.querySelectorAll("#model-mode button, #model-dim button")].map((b) => `${b.textContent.trim()}${b.getAttribute("aria-pressed") === "true" ? "*" : ""}`).join(" "),
  legend: ["#alone-key", "#markings-key", "#side-key", "#swap-key"].map((id) => { const b = $(id); return `${b.textContent.trim()}${b.getAttribute("aria-pressed") === "true" ? "*" : ""}`; }).join(" "),
}));
// a tile's look while its key is held: its picture's dashed ring, rimmed as on or not
const ring = (id) => page.evaluate((id) => { const b = $(`#${{ model: "alone", side: "side", swap: "swap" }[id]}-key`), cs = getComputedStyle(b.querySelector(".key-thumb"));
  return { held: b.classList.contains("held"), dashed: cs.outlineStyle === "dashed", pressed: b.getAttribute("aria-pressed") }; }, id);
const row = async (key) => (await legend(page)).find((r) => r.key === key);

try {
  await begin("Public");
  let s0, keys;
  // 2 held hides the lines over the stack, its row filled; let go, they are back; clicking its row keeps them hidden
  const m0 = await mode();
  await page.keyboard.down("2");
  const bare0 = await mode(), bare0Row = await row("2");
  await page.keyboard.up("2");
  check(m0 === "overlay" && bare0 === "image" && !bare0Row.lit && (await mode()) === "overlay" && (await row("2")).lit,
    `holding 2 hides the lines over the stack, its tile off, letting go shows them again, its tile on: ${m0} → ${bare0} → ${await mode()}`);
  await page.keyboard.down("Numpad2");
  const padBare = await mode();
  await page.keyboard.up("Numpad2");
  check(padBare === "image" && (await mode()) === "overlay", `2 on the number pad does the same: ${padBare}`);
  await page.click("#markings-key");
  const keptBare = await mode(), unticked = await page.evaluate(() => !$("#show-markings").checked);
  await page.click("#markings-key");
  check(keptBare === "image" && unticked && (await mode()) === "overlay" && await page.evaluate(() => $("#show-markings").checked),
    `clicking the 2 row keeps the lines hidden, the Show menu's Markings unticked, again shows them: ${keptBare} → ${await mode()}`);
  check(!(await press("Digit2", { on: "#gt-areas" })) && (await mode()) === "overlay", "2 typed in a field does nothing");
  await page.evaluate(() => { $("#show").open = true; });
  check(!(await press("Digit2")) && (await mode()) === "overlay", "2 with the Show menu open does nothing");
  await page.evaluate(() => { $("#show").open = false; });
  // 3 held: side by side; let go, the view as it was; clicking its row keeps side by side on
  await page.keyboard.down("3");
  const side = await mode(), sideRow = await row("3"), split = await page.evaluate(() => $("#v3-stage").classList.contains("split"));
  await page.keyboard.up("3");
  check(split, "the shell's 3D view splits the stage for side by side (req/shell/image/views-2d)");
  await page.keyboard.down("1");
  const hid = await page.evaluate(() => getComputedStyle($("#v3-gl")).visibility === "hidden");
  await page.keyboard.up("1");
  check(hid && await page.evaluate(() => getComputedStyle($("#v3-gl")).visibility === "visible"), "and hides the stack for the model alone, showing it again once let go");
  check(side === "side" && sideRow.lit && sideRow.label === "Both" && (await mode()) === "overlay" && !(await row("3")).lit,
    `holding 3 shows side by side, its row filled, letting go the view as it was: ${side} → ${await mode()}`);
  await page.click("#side-key");
  const keptSide = await mode();
  await page.click("#side-key");
  check(keptSide === "side" && (await mode()) === "overlay", `clicking the 3 row keeps side by side on, again off: ${keptSide} → ${await mode()}`);
  // Markings off leaves side by side as it is, held over it or kept with it (owner, 2026-11-30)
  await page.click("#side-key");
  await page.keyboard.down("2");
  const side2 = await mode();
  await page.keyboard.up("2");
  await page.click("#markings-key");
  const sideKept2 = await mode();
  await page.click("#markings-key");
  await page.click("#side-key");
  check(side2 === "side" && sideKept2 === "side" && (await mode()) === "overlay",
    `markings off over side by side leaves it side by side: 2 held ${side2}, kept ${sideKept2} → ${await mode()}`);
  // 5 is the grey picture with the widths on the whole stack too, and 4, the area's, no key out of an area; no key switches Vessel widths or Missed
  const w0 = await page.evaluate(() => $("#m-widths").checked);
  const seen = [];
  for (const k of ["5", "4"]) { await page.keyboard.down(k); seen.push(await page.evaluate(() => window.vascular.model().view)); await page.keyboard.up(k); }
  check(seen.join() === "widths,overlay" && (await mode()) === "overlay" && (await page.evaluate(() => $("#m-widths").checked)) === w0
    && (await page.evaluate(() => $("#review-mode [aria-pressed=true]").dataset.v)) === "all",
    `holding 5 shows the whole stack grey with its widths, 4 nothing, and no key switches Vessel widths or Missed: ${seen}`);

  // req/vascular/model/view, 2026-11-18: the Show menu and the legend hold the same four toggles, a click on either
  // keeps one for both, and a held number flips its toggle over what is kept, whatever the view
  let t = await toggles();
  check(t.menu === "Model Side by side 3D* 2D" && t.legend === "Model Markings* Both 2D",
    `the Show menu and the keys legend hold the same toggles, 3D shown: ${JSON.stringify(t)}`);
  await page.evaluate(() => { $("#show").open = true; });
  await page.click('#model-dim [data-v="2d"]');
  await page.evaluate(() => { $("#show").open = false; });
  t = await toggles();
  check((await mode()) === "widths" && t.legend.endsWith("Both 3D") && t.menu.endsWith("3D 2D*"), `2D clicked in the Show menu shows 2D, the legend's tile on 5 offering 3D: ${await mode()} ${JSON.stringify(t)}`);
  // in 2D a plain drag pans, Panning shown on without being pressed, and it is a view's drag: no Escape hint
  {
    const pan = () => page.evaluate(() => $("#v3-pan")?.getAttribute("aria-pressed") === "true");
    const pivot = () => page.evaluate(() => JSON.stringify(window.shellForTests.viewer.three.S.pivot));
    const b = await page.locator("#v3-stage").boundingBox(), mid = [b.x + b.width / 2, b.y + b.height / 2];
    const before = await pivot();
    await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0] + 60, mid[1] + 40, { steps: 6 });
    const hint = await page.evaluate(() => !!$("#drag-hint")?.checkVisibility());
    await page.mouse.up();
    check(await pan() && (await pivot()) !== before && !hint, `in 2D Panning is on by itself and a drag pans the view, with no Escape hint: ${JSON.stringify({ pan: await pan(), before, after: await pivot(), hint })}`);
    await page.click("#v3-reset");
  }
  await page.keyboard.down("5");
  const inverse4 = await mode(), ring4 = await ring("swap");
  await page.keyboard.up("5");
  check(inverse4 === "overlay" && ring4.held && ring4.dashed && ring4.pressed === "false" && (await mode()) === "widths",
    `with 2D kept, holding 5 shows 3D, its tile ringed and never on, letting go 2D again: ${inverse4} ${JSON.stringify(ring4)} → ${await mode()}`);
  await page.click("#side-key");
  t = await toggles();
  check((await mode()) === "wside" && t.menu === "Model Side by side* 3D 2D*", `Side by side clicked in the legend shows in the Show menu too: ${await mode()} ${t.menu}`);
  await page.keyboard.down("3");
  const inverse3 = await mode(), ring3 = await ring("side");
  await page.keyboard.up("3");
  check(inverse3 === "widths" && ring3.held && ring3.dashed && ring3.pressed === "false" && (await mode()) === "wside",
    `with Side by side kept, holding 3 turns it off while held: ${inverse3} ${JSON.stringify(ring3)} → ${await mode()}`);
  await page.keyboard.down("1");
  const over1 = await mode(), ring1 = await ring("model");
  await page.keyboard.up("1");
  check(over1 === "wmodel" && ring1.held && ring1.pressed === "true" && (await mode()) === "wside",
    `holding 1 over what is kept shows the model alone, in 2D from straight above: ${over1} → ${await mode()}`);
  await page.evaluate(() => { $("#show").open = true; });
  await page.click('#model-mode [data-v="side"]');
  const menuOff = await mode();
  await page.click('#model-dim [data-v="3d"]');
  await page.evaluate(() => { $("#show").open = false; });
  check(menuOff === "widths" && (await mode()) === "overlay", `clicking an on toggle in the Show menu turns it off, as in the legend: ${menuOff} → ${await mode()}`);
  const offer3 = (await toggles()).legend;
  await page.click("#swap-key");
  const flat2 = await mode(), offer2 = (await toggles()).legend;
  await page.click("#swap-key");
  check(offer3.endsWith(" 2D") && flat2 === "widths" && offer2.endsWith(" 3D") && (await mode()) === "overlay",
    `the legend's tile on 5 names the view a click turns to, and turns to it: ${offer3} → ${flat2} ${offer2} → ${await mode()}`);
  // never shown on, tile 5 is drawn as an off tile is, Model's on 1 here
  const looks = await page.evaluate(() => ["#alone-key", "#swap-key"].map((id) => {
    const b = $(id), t = getComputedStyle(b.querySelector(".key-thumb")), l = getComputedStyle(b.querySelector(".key-label")), c = getComputedStyle(b);
    return JSON.stringify({ chip: c.backgroundColor, thumb: [t.backgroundColor, t.padding, t.width, t.borderColor], label: [l.backgroundColor, l.color, l.padding] });
  }));
  check(looks[0] === looks[1], `the tile on 5 looks as the off tile on 1 does: ${looks[0]} | ${looks[1]}`);
  // the model alone is 1 and the Show menu's Model: kept from the menu, the markings hidden over it show the stack alone
  await page.evaluate(() => { $("#show").open = true; });
  await page.click('#model-mode [data-v="alone"]');
  await page.evaluate(() => { $("#show").open = false; });
  const alone = await mode(), aloneRow = await row("1");
  await page.keyboard.down("3");
  const over3 = await mode();
  await page.keyboard.up("3");
  await page.click("#markings-key");
  const over2 = await mode();
  await page.click("#markings-key");
  check(alone === "model" && aloneRow?.label === "Model" && aloneRow.lit && over3 === "side" && over2 === "image" && (await mode()) === "model",
    `Model in the Show menu keeps the model alone, its 1 row blue; 3 held applies over it, and Markings turned off shows the stack alone: ${alone} → ${over3}, ${over2} → ${await mode()}`);
  await page.click("#alone-key");
  check((await mode()) === "overlay" && !(await row("1")).lit, `clicking the 1 row turns the model alone off: ${await mode()}`);

  await device.close();
  await begin("Develop");
  check(!!(await tasks()).key, "a task item is up", { t: await tasks(), nodes: (await doc())?.nodes?.length, log: await page.evaluate(() => [...document.querySelectorAll("#eh-list li")].map((l) => l.textContent.slice(0, 40))), run: await page.evaluate(() => !!$("#run")?.checkVisibility()), steps: await page.evaluate(() => window.shellForTests.steps) });
  check(await page.evaluate(() => !!window.vascular.summary().summary && $("#summary-box").checkVisibility()), "in edit mode the summary is made and shown as in view mode (owner, 2026-11-30)");
  // the area's doubts first: F keeps each faint line, until its junctions come
  for (let k = 0; k < 50 && (await tasks()).step === "doubts"; k++) await press("KeyF");
  check((await tasks()).step === "junctions", `F keeps each doubt, then the junctions come: ${(await tasks()).step}`);
  check(await page.evaluate(() => $("#task-menu").hidden), "a junction not yet judged offers no options menu: no look from the side in the task");
  // annotating, a junction to judge: its verdicts, Skip, Back, the views and Panning
  keys = await legendKeys(page);
  check(keys === "shift 1 2 3 4 5", `tagging a junction, the keys legend lists only Panning, then the views and the area's, F, J, S and W on their buttons or none: ${keys}`);
  const labels = Object.fromEntries((await legend(page)).map((r) => [r.key, r.label]));
  check(labels["1"] === "Model" && labels["2"] === "Markings" && labels["3"] === "Both", `each row says what its key does: ${JSON.stringify(labels)}`);
  await frames(page);
  const hints = await page.evaluate(() => ({ yes: $("#task-card .verdict .yes kbd")?.textContent, no: $("#task-card .verdict .no kbd")?.textContent,
    unclear: $("#task-card .verdict .unclear kbd")?.textContent, skip: !!$("#task-skip"), back: !!$("#task-back") }));
  check(same(hints, { yes: "F", no: "J", unclear: "Q", skip: false, back: false }), `each button shows its key, and the area walk has no Back or Skip: the minimap moves between areas (owner, 2026-11-30): ${JSON.stringify(hints)}`);

  // 1 held in an area: the model alone, its row filled; let go, the lines over the stack; Ctrl does nothing
  await page.keyboard.down("1");
  const held = await mode(), heldRow = await row("1");
  await page.keyboard.up("1");
  check(held === "model" && heldRow.lit && (await mode()) === "overlay" && !(await row("1")).lit,
    `holding 1 shows the model alone, its row filled blue, letting go the lines over the stack: ${held} → ${await mode()}`);
  await page.keyboard.down("Control");
  const ctrl = await mode();
  await page.keyboard.up("Control");
  check(ctrl === "overlay", `Ctrl does not show the model alone: ${ctrl}`);
  // 2 in an area: the lines hidden while it is held
  await page.keyboard.down("2");
  const bare = await mode(), bareRow = await row("2");
  await page.keyboard.up("2");
  check(bare === "image" && !bareRow.lit && (await mode()) === "overlay" && (await row("2")).lit, `holding 2 in an area hides the lines over the stack, its tile off, letting go shows them, its tile on: ${bare}`);
  // 4 and 5 held together show the same view whichever went down first: the whole stack in 2D (owner, 2026-11-30)
  {
    const seen = async () => JSON.stringify({ view: await mode(), clip: await page.evaluate(() => window.shellForTests.viewer.three.S.clip) });
    const both = async (first, second) => {
      await page.keyboard.down(first); await page.keyboard.down(second);
      const v = await seen();
      await page.keyboard.up(second); await page.keyboard.up(first);
      return v;
    };
    const area0 = await seen(), fourFive = await both("4", "5"), fiveFour = await both("5", "4");
    check(fourFive === fiveFour && JSON.parse(fourFive).view === "widths" && JSON.parse(fourFive).clip === null && (await seen()) === area0,
      `4 and 5 held together show the whole stack in 2D in either order, let go the area again: 4 then 5 ${fourFive}, 5 then 4 ${fiveFour} → ${await seen()}`);
  }

  // F: Junction, the junction found right and the next one current
  s0 = await state();
  const fKept = await press("KeyF");
  let s1 = await state();
  check(fKept && s1.checked === s0.checked + 1 && s1.key !== s0.key && (await doc()).checked_junctions.includes(+s0.key.slice(1)),
    `F gives the junction Junction's verdict, kept from the page: ${JSON.stringify([s0, s1])}`);
  // J: They cross, the junction split
  s0 = s1;
  const jKept = await press("KeyJ");
  s1 = await state();
  check(jKept && s1.junctions < s0.junctions && s1.checked === s0.checked && !(await tasks()).junctions.some((j) => j.key === s0.key),
    `J gives They cross's verdict, the junction split: ${JSON.stringify([s0, s1])}`);

  // held down, in a field, with a menu open: nothing
  s0 = s1;
  check(!(await press("KeyF", { repeat: true })) && same(await state(), s0), "F held down judges no second junction");
  check(!(await press("KeyF", { on: "#gt-areas" })) && same(await state(), s0), "F in a field does nothing");
  await page.evaluate(() => { $("#task-menu").hidden = false; $("#task-menu").open = true; });
  check(!(await press("KeyF")) && same(await state(), s0), "F with a menu open does nothing");
  await page.evaluate(() => { $("#task-menu").open = false; });

  // Space with no button of its step shown, Backspace with no width to reset, a key of no task: nothing, left to the page
  check(await page.evaluate(() => $("#area-ok").hidden), "the junctions step has no button of its own");
  check(!(await press("Space")) && same(await state(), s0), "Space does nothing then, and is left to the page");
  check(!(await press("Backspace")) && same(await state(), s0), "Backspace does nothing with no width asked");
  check(!(await press("KeyZ")) && same(await state(), s0), "a key of no task is left to the page");

  // every junction of this area judged with F, then the look for what was missed: its one answer on at once
  for (let k = 0; k < 200 && (await tasks()).step === "junctions"; k++) await press("KeyF");
  check((await tasks()).step === "missed" && await page.evaluate(() => !$("#area-ok").disabled), "every junction judged by F, the Missed step's button is on at once");
  s0 = await state();
  check(!(await press("Period")) && !(await press("Comma")), ". and , are no keys now, left to the page");
  keys = await legendKeys(page);
  check(keys === "shift 1 2 3 4 5", `the legend still lists only Panning, then the views and the area's: ${keys}`);
  // Space on a focused button presses that button, not the step's
  check(!(await press("Space", { on: "#gt-redo" })) && same(await state(), s0), "Space on a focused button is that button's");
  const spaceKept = await press("Space");
  let s2 = await state();
  check(spaceKept && s2.regions === s0.regions + 1 && s2.area === s0.area && (await tasks()).step === "vessels", `Space, Nothing else missing, opens the vessels: ${JSON.stringify([s0, s2])}`);
  // each vessel agreed with F, then Space does the area
  for (let k = 0; k < 200 && (await tasks()).key; k++) await press("KeyF");
  s0 = await state();
  await press("Space");
  s1 = await state();
  check(s1.regions === s0.regions + 1 && s1.area !== s0.area, `Space, Area done, does the area and moves on: ${JSON.stringify([s0, s1])}`);

  // S and B are no keys of the walk now
  s0 = s1;
  const sKept = await press("KeyS"), bKept = await press("KeyB");
  s1 = await state();
  check(!sKept && !bKept && same(s1, s0), `S and B do nothing: ${s0.area} → ${s1.area}`);

} catch (e) {
  failed = true; console.error(e);
}
await browser.close(); site.close();
process.exit(failed ? 1 : 0);
