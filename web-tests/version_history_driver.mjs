// Drives the page (web/) in headless Chromium, with a worker that never answers, and checks req/shell/version-history's version
// history: the version box carries no tooltip and opens the Version history popup; after an update that the
// history names, a bubble points at the box and says what version the user saw last, until they open the
// history or close the bubble; a first visit, or an update the history does not name, shows no bubble; a
// history that cannot be read says so. Optional SHOTS: a directory for screenshots.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/version_history_driver.mjs [SHOTS]
// How it works: the page's reads of its own files (version_history.json) are watched by instruments/page_reads.mjs, which wraps
// fetch before the page's scripts run, so a check can follow a read the page shows nothing of until its handlers ran.
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { watchReads, readsDone } from "./instruments/page_reads.mjs";
import { pw, launch, expecting, mustHold } from "./harness.mjs";
import { world, unsettled } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { frames } from "./page_frames.mjs";
import { held } from "./held.mjs";

const [shots] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(repo, "package.json"))).version;
const [major, day, build] = VERSION.split(".");
// the page's own version, one before it with no visible change, one before that, and the first
const HISTORY = [
  { version: VERSION, changes: ["Clicking the version shows this history.", { text: "A sideways scroll rolls the 3D view.", tips: [34] },
    { text: "A change a tip no longer on the page taught.", tips: [999] }] },
  { version: `${major}.${day}.${build - 2}`, changes: ["The status bar shows the memory in use.", "Slow buttons show a spinner."] },
  { version: "0.10928.2", changes: ["A help note for every setting."] },
];
let history = JSON.stringify(HISTORY);
// set: the history's next answer waits for the test to release it, so the history arrives after the popup opens
let gate = null;

const { origin, server } = await serveSite({
  "/web/python_worker.js": "",
  "/web/version_history.json": async () => { const g = gate; gate = null; if (g) await g.hold(); return history; },
});

const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };
const shot = async (page, name, sel) => { if (shots) await (sel ? page.locator(sel) : page).screenshot({ path: path.join(shots, name + ".png") }); };

// a page whose browser last saw `seen` (null: never visited)
async function open(seen, theme = "dark", keeps = {}) {
  const device = w.device().keeps({ "rauntruth-theme": theme, ...(seen ? { "rauntruth-seen-version": JSON.stringify(seen) } : {}), ...keeps });
  await watchReads(await device.context(), ["version_history.json"]);
  const page = await device.opens(undefined, { until: "none" });
  await historyRead(page);
  return { ctx: await device.context(), page };
}
// the page loaded, and done with the version history: it reads the history, when it does, as it shows its version
const historyRead = async (page) => {
  await page.waitForFunction(() => $("#sb-version").textContent);
  await readsDone(page);
};
const bubble = (page) => page.evaluate(() => !$("#whats-new").hidden && $("#whats-new-open").textContent);
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-seen-version")));
// the releases listed: [version, marked new]
const tags = (page) => page.evaluate(() => [...document.querySelectorAll("#history-list section")].map((s) => [s.querySelector("h3").firstChild.textContent, !!s.querySelector(".tag")]));

// ---- a first visit: no bubble; the version box opens the full history ----
{
  const { ctx, page } = await open(null);
  await mustHold(!(await bubble(page)), "a first visit shows no bubble");
  await mustHold(await stored(page) === VERSION, "and remembers the version seen");
  const box = await page.evaluate(() => ({ text: $("#sb-version").textContent, title: $("#sb-version").getAttribute("data-help") }));
  await mustHold(box.text === "v" + VERSION && !box.title, `the version box shows "${box.text}" with no tooltip`);
  const slow = gate = held();
  await unsettled(page).click("#sb-version");
  await slow.asked;
  await mustHold(await page.evaluate(() => $("#history-dlg").open && $("#history-title").textContent === "Version history"), "clicking it opens Version history");
  slow.release();
  await readsDone(page);
  const t = await tags(page);
  await mustHold(t.length === 3 && t[0][0] === "v" + VERSION && t.every(([, tag]) => !tag), `every release is listed, newest first, none marked new: ${JSON.stringify(t)}`);
  await shot(page, "history_popup");
  await shot(page, "history_popup_box", "#history-dlg");
  // a change a tip teaches ends with a link to the tip, which opens its card over the history, paged through every tip
  const links = await page.evaluate(() => [...document.querySelectorAll("#history-list li")].map((li) => [...li.querySelectorAll("button")].map((b) => b.textContent)));
  await mustHold(JSON.stringify(links) === JSON.stringify([[], ["Tip #34"], [], [], [], []]),
    "a change a tip teaches ends with a link reading Tip #34; one whose tip the page has not, and the others, with none", links);
  const card = () => page.evaluate(() => ({ open: $("#tip-dlg").open, n: $("#tip-dlg-n").textContent, title: $("#tip-dlg-title").textContent,
    demo: $("#tip-dlg-demo").hidden ? null : $("#tip-dlg-demo").dataset.demo, drawn: $("#tip-dlg-demo").getBoundingClientRect().height, under: $("#history-dlg").open }));
  await page.click("#history-list button:text('Tip #34')");
  let c = await card();
  await mustHold(c.open && c.n === "Tip #34" && c.title === "Scrolling in 3D" && c.demo === "scroll3d" && c.drawn > 40 && c.under,
    "it opens the tip's card over the history: its number, title and picture", c);
  await shot(page, "history_tip", "#tip-dlg");
  await page.click("#tip-dlg-next");
  c = await card();
  await mustHold(c.open && c.n !== "Tip #34" && /^Tip #\d+$/.test(c.n), "Next tip shows another tip of the page", c);
  await page.click("#tip-dlg-prev");
  await mustHold((await card()).n === "Tip #34", "and Previous tip the one before");
  await mustHold(await page.evaluate(() => document.querySelector("#tip-dlg .tip-head").innerText.replace(/\s/g, "").endsWith("‹Tip#34›")), "‹ and › stand on the two sides of its number");
  await page.keyboard.press("Escape");
  c = await card();
  await mustHold(!c.open && c.under, "Esc closes the tip, the history still open", c);
  await page.click("#history-list button:text('Tip #34')");
  await page.click("#tip-dlg-close");
  c = await card();
  await mustHold(!c.open && c.under, "Close closes the tip, the history still open", c);
  await page.click("#history-dlg button[value=close]");
  await mustHold(!(await page.evaluate(() => $("#history-dlg").open)), "Close closes it");
  await ctx.close();
}

// ---- an update the history names: the bubble, closed with its x ----
{
  const seen = "0.10928.2";
  const { ctx, page } = await open(seen);
  const text = await bubble(page);
  await mustHold(text === `Click here to see what was updated since v${seen}.`, `after an update the bubble says: "${text}"`);
  const pos = await page.evaluate(() => { const b = $("#whats-new").getBoundingClientRect(), v = $("#sb-version").getBoundingClientRect(); return { above: b.bottom <= v.top, over: b.left < v.right && b.right > v.left }; });
  await mustHold(pos.above && pos.over, "it sits above the version box");
  // its arrow points into the version box, and both follow the box when the window is resized
  const aim = () => page.evaluate(() => {
    const s = document.createElement("style"); s.textContent = "#whats-new::after { pointer-events: auto !important; }"; document.head.append(s);
    const b = $("#whats-new").getBoundingClientRect(), v = $("#sb-version").getBoundingClientRect(), x = (v.left + v.right) / 2;
    const arrow = $("#whats-new").contains(document.elementFromPoint(x, b.bottom + 3));
    s.remove();
    return { arrow, above: b.bottom <= v.top, over: b.left < v.right && b.right > v.left, inside: b.left >= 0 && b.right <= innerWidth };
  });
  const at = await aim();
  await mustHold(at.arrow, "its arrow points at the middle of the version box", at);
  // placed again as the window resizes, by the next frame
  await page.setViewportSize({ width: 900, height: 700 });
  await frames(page);
  const after = await aim();
  await mustHold(after.arrow && after.above && after.over && after.inside, "and both follow the box when the window is resized", after);
  await page.setViewportSize({ width: 1400, height: 900 });
  await shot(page, "bubble_corner", "body");
  if (shots) await page.screenshot({ path: path.join(shots, "bubble_zoom.png"), clip: { x: 1400 - 420, y: 900 - 160, width: 420, height: 160 } });
  await mustHold(await stored(page) === seen, "until it is closed, the version seen stays the old one");
  await page.click("#whats-new-x");
  await mustHold(!(await bubble(page)) && await stored(page) === VERSION, "the x closes it and remembers this version");
  await ctx.close();
}
{
  const { ctx, page } = await open(VERSION);
  await mustHold(!(await bubble(page)), "so a page that remembers this version shows no bubble");
  await ctx.close();
}

// ---- the bubble opens the history, marking what is new since the version seen ----
{
  const seen = "0.10928.2";
  const { ctx, page } = await open(seen, "light");
  await page.click("#whats-new-open");
  const t = await tags(page);
  await mustHold(await page.evaluate(() => $("#history-dlg").open) && t.map(([, tag]) => tag).join() === "true,true,false", `clicking it opens the history with the newer releases marked: ${JSON.stringify(t)}`);
  const since = await page.textContent("#history-list .since");
  await mustHold(since.includes("v" + seen), `and names the version seen: "${since}"`);
  await mustHold(!(await bubble(page)) && await stored(page) === VERSION, "the bubble is gone and this version remembered");
  await shot(page, "history_new_light", "#history-dlg");
  await ctx.close();
}

// ---- the history's "Don't show the popup after updates" turns the bubble off ----
const bubbleOff = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-update-bubble-off")));
const offBox = (page) => page.evaluate(() => $("#history-bubble-off").checked);
{
  const { ctx, page } = await open(VERSION);
  await page.click("#sb-version");
  await mustHold(await page.evaluate(() => $("#history-never").textContent.trim()) === "Don't show the popup after updates" && !(await offBox(page)),
    "the history offers \"Don't show the popup after updates\", unticked");
  await page.click("#history-bubble-off");
  await mustHold(await bubbleOff(page) === true, "ticking it remembers that");
  await shot(page, "history_bubble_off", "#history-dlg");
  await page.click("#history-bubble-off");
  await mustHold(await bubbleOff(page) === false, "and unticking it, that too");
  await ctx.close();
}
{
  const { ctx, page } = await open("0.10928.2", "dark", { "rauntruth-update-bubble-off": "true" });
  await mustHold(!(await bubble(page)) && await stored(page) === VERSION, "with it ticked, an update shows no bubble, and the version is remembered");
  await page.click("#sb-version");
  await mustHold(await offBox(page), "and the history shows it ticked");
  await ctx.close();
}

// ---- an update the history does not name: no bubble ----
{
  const seen = `${major}.${day}.${build - 2}`;
  history = JSON.stringify(HISTORY.slice(1));
  const { ctx, page } = await open(seen);
  await mustHold(!(await bubble(page)) && await stored(page) === VERSION, "an update with nothing in the history shows no bubble");
  await ctx.close();
}

// ---- a history that cannot be read ----
{
  history = null;
  // the site answers the history's file not found, as the browser says
  await expecting(/status of 404/, async () => {
    const { ctx, page } = await open("0.10928.2");
    await mustHold(!(await bubble(page)) && await stored(page) === "0.10928.2", "no history: no bubble, and the version seen is kept for next time");
    const slow = gate = held();
    await unsettled(page).click("#sb-version");
    await slow.asked;
    slow.release();
    await readsDone(page);
    const msg = await page.evaluate(() => /could not be loaded/.test($("#history-list").textContent));
    await mustHold(msg, "the popup says the history could not be loaded");
    await ctx.close();
  });
}
await done(0);
