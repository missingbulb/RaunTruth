// A page whose click is answered by two workers, one sooner than the other, each answer written to the page: with the
// frames held (instruments/held_frames.mjs) the two are laid out in one frame, however long the later takes, and a
// layout the page forces between them, or a write left to the next frame, is counted on top.
//   node web-tests/held_frames_driver.mjs
// How it works: the page is set as content of its own, its workers made from text; the counts are Chromium's own, read
// over DevTools (instruments/page_counts.mjs).
import { launch, pw, check } from "./harness.mjs";
import { HELD_FRAMES, holdFrames, settled } from "./instruments/held_frames.mjs";
import { cdpOf, metrics } from "./instruments/page_counts.mjs";

const PAGE = `<!doctype html><button id="go">go</button><div id="a">.</div><div id="b">.</div><script>
  const answers = (ms) => new Worker(URL.createObjectURL(new Blob(["onmessage = () => { const end = performance.now() + " + ms + "; while (performance.now() < end); postMessage(0); }"])));
  const a = document.querySelector("#a"), b = document.querySelector("#b"), soon = answers(1), late = answers(300);
  let also = "";
  soon.onmessage = () => { a.textContent += "a"; if (also === "forced") a.offsetWidth; };
  late.onmessage = () => { b.textContent += "b"; if (also === "next frame") b.animate({ opacity: [1, 0.5] }, 100).finished.then(() => { b.textContent += "b"; }); };
  document.querySelector("#go").onclick = () => { soon.postMessage(0); late.postMessage(0); };
</script>`;

const browser = await launch(pw, { args: HELD_FRAMES });
try {
  holdFrames(browser);
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const cdp = await cdpOf(page);
  const layouts = async (also) => {
    await page.evaluate((v) => { also = v; }, also);
    await settled(page);
    const before = (await metrics(cdp, { collected: false })).layouts;
    await page.click("#go");
    await page.waitForFunction((v) => { const b = document.querySelector("#b").textContent; return b.length > 1 && (v !== "next frame" || b.endsWith("bb")); }, also);
    await settled(page);
    const n = (await metrics(cdp, { collected: false })).layouts - before;
    await page.evaluate(() => { for (const e of document.querySelectorAll("div")) e.textContent = "."; });
    await settled(page);
    return n;
  };
  const plain = [await layouts(""), await layouts(""), await layouts("")];
  check(plain.every((n) => n === 1), "two answers, one late, are laid out once, in every play", plain);
  const forced = await layouts("forced");
  check(forced === 2, "a layout the page forces between them is counted", forced);
  const redrawn = await layouts("next frame");
  check(redrawn === 2, "a write left to a later frame is counted", redrawn);
} finally {
  await browser.close();
}
