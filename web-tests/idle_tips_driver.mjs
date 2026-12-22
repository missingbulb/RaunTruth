// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, and checks the tips of the empty
// viewer (req/shell/image/tips): the card shows one tip, numbered, and pages through those that fit the study and the
// device, the study's own among them, never saying how many; Don't show this again keeps the tip closed, in the user's settings too, Turn tips off leaves the viewer empty,
// each as stored and as a fresh device holding that finds it; Show me rings its control; a control or a key a tip
// teaches, used, closes that tip; and the card is gone once an image is open.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/idle_tips_driver.mjs ANSWERS IMAGE.png STUDIES
import { EARLY } from "./early_messages.mjs";
import { pw, launch, check } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { idle, until } from "./page_until.mjs";
import { CLIPBOARD } from "./engine.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, image, studies] = process.argv.slice(2);

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy, heap: 0, files: 0 });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": EARLY + STAND_IN,
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});
const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

// TestStudy, with a model and annotating and no areas, opening from this computer and Drive, and one tip of its own
w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local", "drive"] },
  actions: [{ id: "acme-key", label: "Acme", keys: ["KeyK"], kind: "press", legend: false }],
  tips: [{ n: 101, title: "Its own", text: "A tip of the study's own, its key [K] drawn as a key." },
    { n: 102, title: "Its key", text: "[K] does what the study says.", retires: { keys: ["acme-key"] } }] }));
// each device someone of its own, so no settings file carried between them stands in for what the device holds
let people = 0;
w.site.withGoogle();
const someone = () => w.user(`tagger${++people}@acme.example`).named("Acme Tagger").savedSettings(null).annotates("teststudy");
const CLOSED = "rauntruth-tips-closed", OFF = "rauntruth-tips-off";

const ready = (page) => until(page, () => document.querySelector("#status")?.textContent.startsWith("Ready"));
// every tip the card pages through, by number, from the one on show
const allTips = async (page) => {
  const seen = [];
  for (let k = 0; k < 60; k++) {
    const n = await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip);
    if (seen.includes(n)) break;
    seen.push(n);
    await page.click("#idle-tip-next");
  }
  return seen.map(Number);
};
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

// the card: one tip, numbered, of the page's and the study's own, only those that fit
const first = someone();
let page = await w.device().signedInAs(first).opens("teststudy");
await ready(page);
const card = await page.evaluate(() => ({ shown: document.querySelector("#idle-tip").checkVisibility(),
  n: document.querySelector("#idle-tip-n").textContent, head: document.querySelector("#idle-tip .tip-head").textContent }));
check(card.shown, "with no image open, the empty viewer shows the tip card", card);
check(/^Tip #\d+$/.test(card.n) && card.head === card.n, "the card says the tip's number, and not how many tips there are", card);
const tips = await allTips(page);
// a wider font, as some machines have, so the foot of a tip with Show me wraps where the others' do not
await page.addStyleTag({ content: "#idle-tip .tip-foot button { letter-spacing: 0.5px; }" });
// a tip's picture: tip 16's address bar, with an arrow to the study and one to the image; every tip naming a picture draws it
const pictures = [];
for (const n of tips) {
  while (await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip) !== String(n)) await page.click("#idle-tip-next");
  pictures.push(await page.evaluate(() => {
    const d = document.querySelector("#idle-tip-demo"), r = d.getBoundingClientRect();
    return { n: document.querySelector("#idle-tip").dataset.tip, named: d.dataset.demo ?? null, shown: d.checkVisibility(), h: r.height,
      next: Math.round(document.querySelector("#idle-tip-next").getBoundingClientRect().top),
      arrows: d.querySelectorAll(".tp-arrow").length, study: d.querySelector(".tp-study")?.textContent ?? null,
      wheel: [...d.querySelectorAll(".tp-wheel-way")].map((w) => w.dataset.way) };
  }));
}
const p16 = pictures.find((p) => p.n === "16");
check(p16?.shown && p16.arrows === 2 && p16.study === "teststudy", "tip 16 shows the address bar, the open study in it, with an arrow to the study and one to the image", p16);
const p34 = pictures.find((p) => p.n === "34");
check(p34?.shown && p34.wheel.join() === "up-down,sideways", "tip 34 shows the mouse wheel scrolled up and down, then sideways, in the 3D view", p34);
const nexts = [...new Set(pictures.map((p) => p.next))];
check(nexts.length === 1, "Next tip stays where it is from tip to tip, whatever each tip holds", pictures.map((p) => [p.n, p.next]));
const undrawn = pictures.filter((p) => p.named && !(p.shown && p.h > 40));
check(!undrawn.length, "every tip naming a picture draws it", undrawn);
check(tips.includes(101), "the study's own tip is among those the card pages through", tips);
check(tips.includes(1) && tips.includes(5) && !tips.includes(4) && !tips.includes(13), "a tip shows where the study has what it needs (a model, annotating), and not where it lacks it (areas)", tips);
check(!tips.includes(24), "a tip for the signed-out is not shown to someone signed in", tips);
check(!tips.includes(14), "the tip on recent images waits for there to be some", tips);
check(tips.includes(30) && tips.includes(31) && !tips.includes(32) && !tips.includes(33), "the words for the project are two tips like any other", tips);
while (await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip) !== "30") await page.click("#idle-tip-next");
check(await page.evaluate(() => document.querySelector("#idle-tip-text a")?.href) === "https://github.com/missingbulb/RaunTruth",
  "the tip about starring RaunTruth links to the project on GitHub");
await page.click("#idle-tip-next");
const after = await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip);
await page.click("#idle-tip-prev");
check(await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip) !== after, "‹ goes back the way Next tip came");
const kbd = await page.evaluate(() => { const t = document.querySelector("#idle-tip"); return [...t.querySelectorAll("#idle-tip-text kbd")].map((k) => k.textContent); });
// the study's tip, reached again, draws [K] as a key
while (await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip) !== "101") await page.click("#idle-tip-next");
check(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#idle-tip-text kbd")].map((k) => k.textContent))) === '["K"]',
  "a tip's [Key] is drawn as a key cap", kbd);

// Don't show this again: the tip on show is stored as closed and leaves the card
await page.click("#idle-tip-close");
check(JSON.parse(await stored(page, CLOSED) || "[]").includes("tip-teststudy-101"), "Don't show this again stores the tip as closed");
check(!(await allTips(page)).includes(101), "the closed tip leaves the card at once");
await idle(page);
check(JSON.parse(first.settingsSaved()?.[CLOSED] ?? "[]").includes("tip-teststudy-101"), "... and saves it to the user's settings file, to follow them",
  first.settingsSaved());
await page.context().close();
page = await w.device().signedInAs(someone()).keeps({ [CLOSED]: JSON.stringify(["tip-teststudy-101", "tip-1"]) }).opens("teststudy");
await ready(page);
const left = await allTips(page);
check(!left.includes(101) && !left.includes(1), "a device holding closed tips never shows them", left);

// Show me: the control the tip points at is rung, the page left as it is
while (!(await page.evaluate(() => !document.querySelector("#idle-tip-show").hidden))) await page.click("#idle-tip-next");
const target = await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip);
await page.click("#idle-tip-show");
check(await page.evaluate(() => !!document.querySelector(".tip-ringed")?.checkVisibility()), "Show me rings the control the tip points at", target);

// tip 31's Copy link: the site's address on the clipboard, the button saying so a moment; no other tip carries it
const copyOn = [];
for (let i = 0; i < tips.length; i++) {
  copyOn.push(...await page.evaluate(() => (document.querySelector("#idle-tip-copy")?.hidden === false ? [document.querySelector("#idle-tip").dataset.tip] : [])));
  await page.click("#idle-tip-next");
}
while (await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip) !== "31") await page.click("#idle-tip-next");
check(copyOn.join() === "31", "Copy link shows on tip 31 alone", copyOn);
await page.context().grantPermissions(CLIPBOARD);
await page.click("#idle-tip-copy");
check(await page.textContent("#idle-tip-copy") === "Copied", "Copy link reads Copied once pressed", await page.textContent("#idle-tip-copy"));
if (CLIPBOARD.includes("clipboard-read")) {
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check(copied === "https://rauntruth.com/", "and the site's address is on the clipboard", copied);
}
await page.waitForFunction(() => document.querySelector("#idle-tip-copy").textContent === "Copy link", null, { timeout: STEP });

// a control a tip teaches, used, closes its tip: the theme switch, tip 21
await page.click("#theme");
check(JSON.parse(await stored(page, CLOSED) || "[]").includes("tip-21"), "using the control a tip teaches closes that tip");

// Turn tips off: stored, and the card gone, nothing in its place
await page.click("#idle-tip-off");
check(await stored(page, OFF) === "true", "Turn tips off stores that tips are off");
check(await page.evaluate(() => !document.querySelector("#idle-tip").checkVisibility() && !document.querySelector("#empty").innerText.trim()),
  "with tips off, the card goes and the empty viewer holds nothing");
await idle(page);
await page.context().close();
page = await w.device().signedInAs(someone()).keeps({ [OFF]: "true" }).opens("teststudy");
await ready(page);
const plain = await page.evaluate(() => ({ card: document.querySelector("#idle-tip").checkVisibility(), middle: document.querySelector("#empty").innerText.trim() }));
check(!plain.card && !plain.middle, "a device holding tips off shows no card and nothing in its place", plain);
await idle(page);
await page.context().close();

// with an image opened here lately, the tip on recent images shows
page = await w.device().signedInAs(someone()).openedLately("teststudy", [{ id: "lately1", name: "lately.png" }, Date.now() - 60000]).opens("teststudy");
await ready(page);
check((await allTips(page)).includes(14), "with an image opened lately, the tip on recent images shows");
await page.context().close();

// a key a tip teaches, used, closes its tip: the study's K, its tip 102; and with an image open the card is gone
page = await w.device().signedInAs(someone()).opens("teststudy");
await ready(page);
await page.keyboard.press("KeyK");
check(JSON.parse(await stored(page, CLOSED) || "[]").includes("tip-teststudy-102"), "using the key a tip teaches closes that tip");
await page.setInputFiles("#file", image);
await until(page, () => document.querySelector("#status").textContent === "Image loaded.");
check(await page.evaluate(() => !document.querySelector("#idle-tip").checkVisibility()), "with an image open, no tip shows");

await done(0);
