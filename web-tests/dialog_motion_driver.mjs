// Drives the page (web/) in headless Chromium, with a worker that never answers, and checks
// req/shell/dialogs/open-from-button: a dialog a button opens is animated, and its motion ends with the dialog at its
// own size; one opened with nothing pressed, or with animations off or reduced motion asked for, appears at once.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/dialog_motion_driver.mjs
import { testWorld, mustHold, frames, stillAt, scriptedOn, scriptedEnd, look, act, timePasses } from "./world.mjs";

const w = await testWorld({ serves: { "/web/version_history.json": "[]" } });

// clock: the page's clock one the test can move past the page's own time windows; it runs as the real one does
async function open({ motion = true, reducedMotion = "no-preference", clock = false } = {}) {
  const device = w.device().with({ reducedMotion }).keeps({ "rauntruth-motion": JSON.stringify(motion) }).recordsMotions();
  if (clock) device.dated();
  const page = await device.opens(undefined, { until: "none" });
  await page.waitForFunction(() => $("#sb-version").textContent);
  return { device, page };
}
// whether the dialog opened, and the motions a script made for it: the motion starts in the frame after it opens, so two
// frames on any it has are made
const opened = async (page, dlg) => { await frames(page); return { open: await look(page, (dlg) => document.querySelector(dlg).open, dlg), ...await scriptedOn(page, dlg) }; };
const near = (a, b, by = 2) => Math.abs(a - b) <= by;

// ---- a button opens its dialog out of itself ----
{
  const { device, page } = await open({ clock: true });
  // the history arrives once, and the dialog grows with it: let that happen first
  await page.click("#sb-version");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !/Loading/.test($("#history-list").textContent));
  // its motion runs and ends with the dialog at its own size; how it looks on the way is not checked
  for (const [btn, dlg, what] of [["#sb-version", "#history-dlg", "Version history"], ["#sb-res-icon", "#usage-dlg", "Resources and Offline"]]) {
    await page.click(btn);
    const f = await opened(page, dlg);
    await mustHold(f.open && f.made >= 1, `${btn} opens ${what}, animated`, f);
    await scriptedEnd(page, dlg);
    // and the stylesheet's own transitions of the dialog, which end beside the scripted motion, not with it
    await stillAt(page, dlg);
    const last = await look(page, (dlg) => { const d = document.querySelector(dlg), r = d.getBoundingClientRect(); return { w: r.width, h: r.height, ow: d.offsetWidth, oh: d.offsetHeight, n: d.getAnimations({ subtree: true }).length,
      running: d.getAnimations({ subtree: true }).map((a) => `${a.animationName || a.transitionProperty || a.constructor.name} on ${a.effect?.target?.id || a.effect?.target?.className || a.effect?.target?.localName} ${a.playState} ${Math.round(a.currentTime ?? -1)}/${a.effect?.getComputedTiming().endTime}`) }; }, dlg);
    await mustHold(near(last.w, last.ow) && near(last.h, last.oh) && last.n === 0, `then ends at its own size`, last);
    await page.keyboard.press("Escape");
  }
  // a button that opens nothing, pressed over a second ago, does not lend the dialog its place
  await page.click("#theme"); await page.click("#theme");
  // past the second after a click in which the page takes a dialog opening as that click's (web/base/dialog_motion.js)
  await timePasses(page, 1200);
  const was = (await scriptedOn(page, "#history-dlg")).made;
  await act(page, () => $("#history-dlg").showModal());
  const f = await opened(page, "#history-dlg");
  await mustHold(f.open && f.made === was, "a dialog opened with nothing pressed lately appears at once", f);
  await device.close();
}

// ---- animations off, or reduced motion asked for: at once ----
for (const [opts, what] of [[{ motion: false }, "with animations off"], [{ reducedMotion: "reduce" }, "with reduced motion asked for"]]) {
  const { device, page } = await open(opts);
  await page.click("#sb-version");
  const f = await opened(page, "#history-dlg");
  await mustHold(f.open && f.made === 0, `${what}, Version history appears at once`, f);
  await device.close();
}
await w.end();
