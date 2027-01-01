// Drives req/shell/rendering/no-rebuild in headless Chromium against the Drive fake: the study switcher opened while
// Drive's logo turns, its answers held until then, keeps each study's row and icon as Drive answers, and no study's own
// icon gives way to the generic one again. Exits 1 on a failed check.
// How it works: a rebuild is a moment, not a state, so it records in the page, from before Drive answers, every row
// and icon the switcher's list takes away (a mutation observer) and, each frame, which rows have shown their own icon and
// which showed the generic one after it; once Drive has answered it compares those records with the rows listed.
//   node web-tests/study_switcher_icons_driver.mjs
import { testWorld, check, idle, unsettled, held, frames, look } from "./world.mjs";

const w = await testWorld();
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada");
  w.studyFolder("teststudy").readableBy(ada);
  // Drive slower than the user: every answer waits until the switcher is open
  const slow = held();
  w.driveHolds(() => slow.hold());
  const page = await w.device().signedInAs(ada).listsStudies("teststudy", ...w.studiesOnDrive()).opens("teststudy", { until: "none" });
  await slow.asked;
  await page.waitForFunction(() => document.querySelector(".net-call.on")?.dataset.server === "drive");
  // from here on, each row of the switcher and each icon in it as the page drew it, and every row taken away; each frame,
  // the rows whose own icon has shown and those that showed the generic one after it
  await page.evaluate(() => {
    const seen = (window.switcher = { gone: [], iconsGone: [], back: new Set(), shown: new Set() });
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.removedNodes) {
        if (n.nodeType !== 1) continue;
        if (r.target.id === "study-list" && n.localName === "a") seen.gone.push(n.dataset.id);
        for (const img of n.matches("img.study-icon") ? [n] : n.querySelectorAll("img.study-icon")) seen.iconsGone.push(img.src);
      }
    }).observe(document.querySelector("#study-list"), { childList: true, subtree: true });
    const frame = () => {
      for (const a of document.querySelectorAll("#study-list > a")) {
        const own = !!a.querySelector("img.study-icon:not([hidden])");
        if (own) seen.shown.add(a.dataset.id); else if (seen.shown.has(a.dataset.id)) seen.back.add(a.dataset.id);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await unsettled(page).click("#study-menu summary");
  check(await look(page, () => document.querySelector("#study-menu").open), "the switcher opens while Drive's logo turns");
  w.driveHolds(() => Promise.resolve());
  slow.release();
  await idle(page);
  await page.waitForFunction(() => document.querySelectorAll("#study-list > a").length > 0 && [...document.querySelectorAll("#study-list > a")].every((a) => a.querySelector("img.study-icon:not([hidden])")));
  // a frame more, so the last one is sampled
  await frames(page);
  const seen = await look(page, () => ({ ...window.switcher, back: [...window.switcher.back], shown: [...window.switcher.shown],
    listed: [...document.querySelectorAll("#study-list > a")].map((a) => a.dataset.id) }));
  check(seen.listed.length > 1 && seen.shown.length === seen.listed.length, "once Drive answers, the switcher lists the studies, each with its own icon", seen);
  const kept = seen.gone.filter((id) => seen.listed.includes(id));
  check(!kept.length, "as Drive answers, no row of a study still listed is taken away and drawn again", kept);
  check(!seen.iconsGone.length, "and no study's icon is loaded again", seen.iconsGone);
  check(!seen.back.length, "and no study's own icon gives way to the generic one after it has shown", seen.back);
} finally {
  await w.end();
}
