// Drives the page (web/) in headless Chromium, with a worker that never answers, and checks
// req/shell/dialogs/close-as-opened: a dialog a press opened closes with a motion that ends with it gone, a part that
// makes room for itself draws out, the button of the step to do shines three times and rests; and with
// animations off or reduced motion asked for each happens at once. Only that a motion is on, starts and ends in the
// right state is checked, never how it looks on the way. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/fold_motion_driver.mjs
// How it works: the motions are recorded by the world's motion recorder and read through its readers; past them, three
// reads are made inside the page: the fold's pace given by the page's motion module, imported into the page and set on
// two elements made there to compare with the stylesheet's; the Image box held open by an observer the test adds, so
// that its part folds with a motion of its own; and whether the part is on show in the frame after it is hidden, noted
// by another. Only that a motion is on, starts and ends in the right state is checked.
import { testWorld, mustHold, played, ran, stillAt as atRest, scripted, animated, image, look, act, until } from "./world.mjs";
import { LOAD } from "./deadlines.mjs";

const w = await testWorld({ serves: { "/web/version_history.json": "[]" } });

// a grey square, as a file a person picks
const GREY = image.greyPng("acme.png", { width: 8, value: 128 }), PNG = { name: GREY.name, mimeType: GREY.mimeType, buffer: GREY.bytes };
// the Image Viewer, which opens a file of this computer, with one open
async function open({ motion = true, reducedMotion = "no-preference", sizeKeywords = true, displayMotion = true } = {}) {
  let device = w.device().with({ reducedMotion }).keeps({ "rauntruth-motion": JSON.stringify(motion) }).recordsMotions();
  if (!sizeKeywords) device = device.withoutSizeKeywordMotion();
  if (!displayMotion) device = device.withoutDisplayMotion();
  const page = await device.opens(null, { until: "none" });
  await page.waitForFunction(() => $("#sb-version").textContent);
  return { device, page };
}
// the motions since `n` on what `sel` names, by name, with whether each ended
const on = (page, n, sel) => look(page, ([n, sel]) => window.cssMotions.slice(n).filter((m) => m.target.matches?.(sel)).map((m) => [m.name, m.ended]), [n, sel]);
const usage = async (page) => { await page.click("#sb-res-icon"); await atRest(page, "#usage-dlg"); };
const gone = (page, sel) => look(page, (s) => !document.querySelector(s).checkVisibility(), sel);

// ---- with animations on ----
{
  const { device, page } = await open();
  // a motion the page plays from script at the fold's pace takes it from the tokens: the same duration and curve as a
  // fold the stylesheet plays
  const paces = await page.evaluate(async () => {
    const { timing } = await import(`${location.origin}/web/base/motion.js`);
    if (typeof timing !== "function") return { failed: "motion.js has no timing" };
    const t = timing("fold"), folds = document.createElement("div"), scripted = document.createElement("div");
    folds.dataset.fold = "";
    scripted.style.transition = `height ${t.duration}ms ${t.easing}`;
    document.body.append(folds, scripted);
    const read = (e) => { const s = getComputedStyle(e); return [s.transitionDuration.split(",")[0], s.transitionTimingFunction.split(/,(?![^(]*\))/)[0]]; };
    const out = { timing: t, stylesheet: read(folds), script: read(scripted) };
    folds.remove(); scripted.remove();
    return out;
  });
  await mustHold(!paces.failed && typeof paces.timing.duration === "number" && JSON.stringify(paces.script) === JSON.stringify(paces.stylesheet),
    "timing(\"fold\") gives a script's motion the duration and curve the stylesheet's folds take from the tokens", paces);
  // the step to do: its button shines three times, then rests, still the one to press
  await page.waitForFunction(() => document.querySelector(".shine"));
  const shining = await look(page, () => { const b = document.querySelector(".shine"); return b && { id: b.id, times: getComputedStyle(b, "::after").animationIterationCount }; });
  await mustHold(shining?.times === "3", "the button of the step to do shines three times", shining);
  await until(page, () => window.cssMotions.some((m) => m.name === "shine" && m.ended), null, { timeout: LOAD });
  await mustHold(await look(page, (id) => document.getElementById(id).classList.contains("shine"), shining.id), "and then rests, still marked as the step to do");
  // a part that makes room for itself: the image's details, as an image opens
  let n = await played(page);
  await page.setInputFiles("#file", PNG);
  await mustHold(await look(page, () => !$("#file-box").hidden), "the image open, its part shows");
  const unfolded = await ran(page, n, [{}]);
  // the Image box folds to its title once the image is open: the part is measured with its box open again
  if (await look(page, () => $("#image-box").classList.contains("folded"))) await page.click("#image-box .sec-head h2");
  await mustHold(await look(page, () => !$("#image-box").classList.contains("folded")), "the Image box is open");
  await atRest(page, "#file-box");
  await mustHold(!unfolded.missing && (await on(page, n, "#file-box")).some(([, ended]) => ended) && await look(page, () => $("#file-box").getBoundingClientRect().height > 10),
    "a part that makes room for itself opens with a motion that ends, at its own height at the end", { unfolded, on: await on(page, n, "#file-box") });
  await usage(page);
  // the dialog closing
  n = await played(page);
  await page.keyboard.press("Escape");
  await mustHold(await look(page, () => !$("#usage-dlg").open), "a dialog closed is closed at once to the page");
  const closing = await ran(page, n, [{ name: "opacity" }]);
  await mustHold(!closing.missing && (await on(page, n, "#usage-dlg")).some(([name, ended]) => name === "opacity" && ended) && await gone(page, "#usage-dlg"),
    "and it closes with a motion of its own, gone at its end", { closing, on: await on(page, n, "#usage-dlg") });
  // a dialog closed by its own action goes at once: what the action started is what shows next
  await act(page, () => $("#open-settings").click());
  await page.waitForFunction(() => $("#settings-dlg").open);
  await atRest(page, "#settings-dlg");
  n = await played(page);
  await page.click("#settings-save");
  await page.waitForFunction(() => !$("#settings-dlg").checkVisibility());
  const acted = await on(page, n, "#settings-dlg");
  await mustHold(!acted.length, "a dialog closed by its own action goes at once", acted);
  await device.close();
}

// ---- with animations off, and with reduced motion asked for ----
for (const [how, opts] of [["animations off", { motion: false }], ["reduced motion asked for", { reducedMotion: "reduce" }]]) {
  const { device, page } = await open(opts);
  const n = await played(page);
  await page.setInputFiles("#file", PNG);
  await mustHold(await look(page, () => !$("#file-box").hidden), "the image open, its part shows");
  await usage(page);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !$("#usage-dlg").checkVisibility());
  const made = await look(page, (n) => window.cssMotions.slice(n).filter((m) => m.target.matches?.("#usage-dlg, #file-box") && ["height", "opacity", "transform"].includes(m.name)).map((m) => m.name), n);
  await mustHold(!made.length, `with ${how}, the part shows and the dialog closes at once`, made);
  await device.close();
}
// ---- on an engine that cannot move a height to a part's own, as Firefox and Safari: the part still draws out and in ----
for (const [how, opts] of [["animations on", {}], ["animations on, moving no display, as Firefox", { displayMotion: false }],
  ["animations off", { motion: false }], ["reduced motion asked for", { reducedMotion: "reduce" }]]) {
  const { device, page } = await open({ ...opts, sizeKeywords: false });
  const moves = how.startsWith("animations on");
  // the Image box kept open, so that its parts fold with motions of their own
  await page.evaluate(() => { new MutationObserver(() => $("#image-box").classList.remove("folded")).observe($("#image-box"), { attributeFilter: ["class"] }); });
  let n = await scripted(page);
  await page.setInputFiles("#file", PNG);
  await mustHold(await look(page, () => !$("#file-box").hidden), "the image open, its part shows");
  if (moves) {
    const opened = await animated(page, n, "#file-box", "height");
    await atRest(page, "#file-box");
    const tall = await look(page, () => $("#file-box").getBoundingClientRect().height);
    await mustHold(!opened.missing && tall > 10, "where the engine cannot move a height to its own, a part opens with a height motion that ends at its own height", { opened, tall });
  }
  await atRest(page, "#file-box");
  const opening = await look(page, (n) => window.scriptMotions.slice(n).filter((m) => m.target.matches("#file-box")).length, n);
  n = await scripted(page);
  await page.focus("#unload");
  // whether the part is still on show in the first frame after it is hidden, as its motion begins
  await page.evaluate(() => {
    const seen = new MutationObserver(() => {
      if (!$("#file-box").hidden) return;
      seen.disconnect();
      requestAnimationFrame(() => { window.foldGoing = $("#file-box").checkVisibility({ opacityProperty: true }); });
    });
    seen.observe(document.body, { subtree: true, attributeFilter: ["hidden"] });
  });
  await page.keyboard.press("Enter");
  await mustHold(await look(page, () => $("#file-box").hidden), "a part closed is hidden at once to the page");
  if (moves) {
    const closed = await animated(page, n, "#file-box", "height");
    await page.waitForFunction(() => !$("#file-box").checkVisibility());
    const going = await look(page, () => window.foldGoing);
    await mustHold(!closed.missing && going, `with ${how}, it closes with a height motion, on show as it goes and hidden at its end`, { closed, going });
  } else {
    await page.waitForFunction(() => !$("#file-box").checkVisibility());
    const closing = await look(page, (n) => window.scriptMotions.slice(n).filter((m) => m.target.matches("#file-box")).length, n);
    await mustHold(!opening && !closing, `with ${how}, the part opens and closes at once there too`, { opening, closing });
  }
  await device.close();
}
await w.end();
