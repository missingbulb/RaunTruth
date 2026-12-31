// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), and checks that Escape pressed in the middle of the shell's drags cancels
// each: the ruler, the image's pan and the left bar's width all go back to where the press found
// them, the Escape reaches nothing else on the page, and letting go afterwards does nothing.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drag_escape_driver.mjs ANSWERS IMAGE.png STUDIES
// How it works: past a person's presses and drags, the test counts every Escape the page itself hears, by a listener it
// adds before the page's own scripts run, after the drag's own wrapper has had its say: that an Escape cancelling a
// drag reaches nothing else has no other sign on the page.
import { testWorld, mustHold, look, act, frames } from "./world.mjs";

const [answers, image, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });

w.studies.fromThisComputer("teststudy");
const device = w.device();
// every Escape the page itself hears, after the drag's own wrapper has had its say
await (await device.context()).addInitScript(() => {
  window.heardEscape = 0;
  addEventListener("keydown", (e) => { if (e.key === "Escape") heardEscape++; });
});
const page = await device.opens("teststudy");
await page.setInputFiles("#file", image);
await mustHold(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));

// a press at `from` dragged to `to`, Escape while it is held, then a little more motion and the release
// and, while it is held, the Esc key over the keys legend that says Escape cancels it (req/shell/drag/hint), which
// follows the drag with the next frame
const hint = () => frames(page).then(() => look(page, () => {
  const cap = $("#esc-key");
  if (!cap?.checkVisibility()) return null;
  const others = [...document.querySelectorAll("#keys-legend .key-chip")].filter((k) => k !== cap && k.checkVisibility()).map((k) => k.getBoundingClientRect().top);
  return { key: cap.nextElementSibling.textContent, label: cap.textContent.trim(), over: others.every((t) => t >= cap.querySelector(".key-label").getBoundingClientRect().bottom) };
}));
// a drag that only changes the view shows no Esc key, and Escape cancels it all the same
async function escaped(from, to, during, { view = false } = {}) {
  await page.mouse.move(...from); await page.mouse.down();
  await page.mouse.move(...to, { steps: 5 });
  const mid = during ? await during() : null;
  const shown = await hint();
  if (view) await mustHold(shown === null, "mid-drag, a change of view shows no Esc key", shown);
  else await mustHold(shown?.key === "Esc" && shown.label === "Cancel" && shown.over, "mid-drag, the Esc key shows over the other keys", shown);
  await page.keyboard.press("Escape");
  await mustHold(await hint() === null, "Escape takes the Esc key away");
  await page.mouse.move(to[0] + 15, to[1] + 10, { steps: 3 });
  await page.mouse.up();
  return mid;
}
const scroll = () => look(page, () => [$("#scroller").scrollLeft, $("#scroller").scrollTop]);
const middleOf = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const heard = () => look(page, () => heardEscape);

// in far enough (or as far as the viewer goes, 16 times) that the image is larger than the view, with room to pan every way
const zoomedIn = () => look(page, () => { const sc = $("#scroller"); return st.zoom >= Math.min(16, Math.max(4, 3 * sc.clientWidth / st.W, 3 * sc.clientHeight / st.H)); });
for (let k = 0; k < 40 && !await zoomedIn(); k++) await page.click("#zoom-in");
await mustHold(await zoomedIn(), "Zoom in takes the image far larger than the view");
const home = () => act(page, () => { const sc = $("#scroller"); sc.scrollTo((sc.scrollWidth - sc.clientWidth) / 2, (sc.scrollHeight - sc.clientHeight) / 2); });
await home();

// the image's pan
{
  const before = await scroll(), at = await middleOf("#scroller");
  const mid = await escaped(at, [at[0] - 60, at[1] - 40], scroll, { view: true });
  const after = await scroll();
  await mustHold(mid.join() !== before.join(), "dragging the image pans it", { before, mid });
  await mustHold(after.join() === before.join(), "Escape mid-pan puts the view back where the press found it", { before, after });
}

// the ruler
{
  await page.click("#ruler-btn");
  const before = await scroll(), at = await middleOf("#scroller");
  const mid = await escaped(at, [at[0] + 90, at[1] + 60], () => look(page, () => document.querySelectorAll("#ruler path").length));
  const r = await look(page, () => ({ pressed: $("#ruler-btn").getAttribute("aria-pressed"), paths: document.querySelectorAll("#ruler path").length }));
  await mustHold(mid > 0, "dragging the ruler draws it");
  await mustHold(r.paths === 0 && r.pressed === "true", "Escape mid-measure leaves no ruler, the ruler still armed", r);
  await mustHold((await scroll()).join() === before.join(), "and the release after it pans nothing");
  await page.click("#ruler-btn");
}

// the left bar's width
{
  const width = () => look(page, () => Math.round($("#left").getBoundingClientRect().width));
  const stored = () => look(page, () => localStorage.length && JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
  const before = await width(), kept = await stored(), at = await middleOf("#gutter-left");
  const mid = await escaped(at, [at[0] + 120, at[1]], width);
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.transitionProperty === "grid-template-columns"));
  await mustHold(Math.abs(mid - before) > 60, "dragging the gutter widens the left bar", { before, mid });
  await mustHold(await width() === before && await stored() === kept, "Escape mid-resize puts the bar back at its width, nothing saved", { before, after: await width() });
}

// a drag let go, not Escaped, takes the Esc key with it; a click that does not move never shows it
{
  await home();
  await page.click("#ruler-btn");
  const at = await middleOf("#scroller");
  await page.mouse.move(...at); await page.mouse.down();
  await mustHold(await hint() === null, "a press that has not moved shows no Esc key");
  await page.mouse.move(at[0] - 30, at[1] - 20, { steps: 3 });
  await mustHold(await hint() !== null, "the Esc key shows once the press moves");
  await page.mouse.up();
  await mustHold(await hint() === null, "letting go takes the Esc key away");
  await page.click("#ruler-btn");
  await home();
}

await mustHold(await heard() === 0, "no Escape that cancelled a drag reached the page", await heard());
// with nothing dragged, Escape is the page's again
await page.keyboard.press("Escape");
await mustHold(await heard() === 1, "an Escape with no drag reaches the page as before", await heard());
await w.end();
