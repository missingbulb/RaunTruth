// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, and checks the tips of the empty
// viewer (req/shell/image/tips): the card shows one tip, numbered, and pages through those that fit the study and the
// device, the study's own among them, never saying how many; Don't show tips on startup is kept, the card staying until
// Esc puts it away, and a fresh device holding that shows none; Show me rings its control; a control or a key a tip
// teaches, used, closes that tip; and the card is gone once an image is open.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/idle_tips_driver.mjs ANSWERS IMAGE.png STUDIES
import { testWorld, check, idle, until, orMissed, look, copied } from "./world.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, image, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });

// TestStudy, with a model and annotating and no areas, opening from this computer and Drive, and one tip of its own
w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local", "store"] },
  actions: [{ id: "acme-key", label: "Acme", keys: ["KeyK"], kind: "press", legend: false }],
  tips: [{ n: 101, for: "taggers", title: "Its own", text: "A tip of the study's own, its key [K] drawn as a key." },
    { n: 102, for: "taggers", title: "Its key", text: "[K] does what the study says.", retires: { keys: ["acme-key"] } }] }));
// each device someone of its own, so no settings file carried between them stands in for what the device holds
let people = 0;
w.site.withGoogle();
const someone = () => w.user(`tagger${++people}@acme.example`).named("Acme Tagger").annotates("teststudy");
const CLOSED = "rauntruth-tips-closed", OFF = "rauntruth-tips-off";

const ready = (page) => until(page, () => document.querySelector("#status")?.textContent.startsWith("Ready"));
// every tip the card pages through, by number, from the one on show
const allTips = async (page) => {
  const seen = [];
  for (let k = 0; k < 60; k++) {
    const n = await look(page, () => document.querySelector("#idle-tip").dataset.tip);
    if (seen.includes(n)) break;
    seen.push(n);
    await page.click("#idle-tip-next");
  }
  return seen.map(Number);
};
const stored = (page, key) => look(page, (k) => localStorage.getItem(k), key);

// the card: one tip, numbered, of the page's and the study's own, only those that fit
const first = someone();
// a wider font, as some machines have, so the foot of a tip with Show me wraps where the others' do not
let device = w.device().signedInAs(first).withWiderFont(), page = await device.opens("teststudy");
await ready(page);
const card = await look(page, () => ({ shown: document.querySelector("#idle-tip").checkVisibility(),
  n: document.querySelector("#idle-tip-n").textContent, title: document.querySelector("#idle-tip-title").textContent, role: document.querySelector("#idle-tip-for").textContent,
  head: document.querySelector("#idle-tip .tip-head").textContent }));
check(card.shown, "with no image open, the empty viewer shows the tip card", card);
check(/^Tip #\d+$/.test(card.n) && card.head === `${card.role}${card.title}‹${card.n}›`, "the card's one top row says the role the tip is for, its title and its number, ‹ and › on its two sides, and not how many tips there are", card);
const tips = await allTips(page);
// a tip's picture: tip 16's address bar, with an arrow to the study and one to the image; every tip naming a picture draws it
const pictures = [];
for (const n of tips) {
  while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== String(n)) await page.click("#idle-tip-next");
  pictures.push(await look(page, () => {
    const d = document.querySelector("#idle-tip-demo"), r = d.getBoundingClientRect();
    const c = document.querySelector("#idle-tip").getBoundingClientRect(), v = document.querySelector("#scroller").getBoundingClientRect();
    return { n: document.querySelector("#idle-tip").dataset.tip, role: ((e) => (e.checkVisibility() ? e.textContent : null))(document.querySelector("#idle-tip-for")), named: d.dataset.demo ?? null, shown: d.checkVisibility(), h: r.height,
      off: [c.left + c.right - v.left - v.right, c.top + c.bottom - v.top - v.bottom].map((x) => Math.round(x / 2)),
      next: ["#idle-tip-prev", "#idle-tip-next"].map((s) => document.querySelector(s).getBoundingClientRect()).map((b) => [Math.round(b.left), Math.round(b.top)]).join(),
      plays: d.getAnimations({ subtree: true }).length > 0,
      arrows: d.querySelectorAll(".tp-arrow").length, study: d.querySelector(".tp-study")?.textContent ?? null,
      wheel: [...d.querySelectorAll(".tp-wheel-way")].map((w) => w.dataset.way) };
  }));
}
const roles = Object.fromEntries(pictures.map((p) => [p.n, p.role]));
check(roles[12] === "Taggers" && roles[101] === "Taggers" && roles[28] === "Owners" && roles[1] === null && roles[21] === null,
  "a tip for taggers or for owners says so, the study's own too, and one for everyone says nothing", roles);
const p16 = pictures.find((p) => p.n === "16");
check(p16?.shown && p16.arrows === 2 && p16.study === "teststudy", "tip 16 shows the address bar, the open study in it, with an arrow to the study and one to the image", p16);
const p34 = pictures.find((p) => p.n === "34");
check(p34?.shown && p34.wheel.join() === "up-down,sideways", "tip 34 shows the mouse wheel scrolled up and down, then sideways, in the 3D view", p34);
const nexts = [...new Set(pictures.map((p) => p.next))];
check(nexts.length === 1, "‹ and › stay where they are from tip to tip, whatever each tip holds", pictures.map((p) => [p.n, p.next]));
// a pixel each way is the browser's rounding
const astray = pictures.filter((p) => p.off.some((x) => Math.abs(x) > 1));
check(!astray.length, "every tip's card stands in the viewer's middle, across and down", astray.map((p) => [p.n, ...p.off]));
// a tip teaching an act plays it; tip 16 only names the address's parts, tip 37 the places a study is kept, and tip 31 has nothing to show
const still = pictures.filter((p) => Number(p.n) < 101 && !p.plays).map((p) => p.n).sort();
check(still.join() === "16,31,37", "every tip of the page that teaches an act plays it", still);
const undrawn = pictures.filter((p) => p.named && !(p.shown && p.h > 40));
check(!undrawn.length, "every tip naming a picture draws it", undrawn);
check(tips.includes(101), "the study's own tip is among those the card pages through", tips);
check(tips.includes(1) && tips.includes(5) && !tips.includes(4) && !tips.includes(13), "a tip shows where the study has what it needs (a model, annotating), and not where it lacks it (areas)", tips);
check(!tips.includes(24), "a tip for the signed-out is not shown to someone signed in", tips);
check(!tips.includes(14), "the tip on recent images waits for there to be some", tips);
check(tips.includes(30) && tips.includes(31) && !tips.includes(32) && !tips.includes(33), "the words for the project are two tips like any other", tips);
while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== "30") await page.click("#idle-tip-next");
check(await look(page, () => document.querySelector("#idle-tip-text a")?.href) === "https://github.com/missingbulb/RaunTruth",
  "the tip about starring RaunTruth links to the project on GitHub");
// the tip on where a study is kept asks for what is missing by email, each of its links its own (req/shell/support-requests)
while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== "37") await page.click("#idle-tip-next");
const asks = await look(page, () => [...document.querySelectorAll("#idle-tip-text a")].map((a) => [a.textContent, a.protocol, /Box/.test(a.href)]));
check(JSON.stringify(asks) === '[["ask for it now","mailto:",true],["talk to us","mailto:",false]]', "the tip on where a study is kept links an email asking for Box, and one to talk to us", asks);
while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== "30") await page.click("#idle-tip-next");
await page.click("#idle-tip-next");
const after = await look(page, () => document.querySelector("#idle-tip").dataset.tip);
await page.click("#idle-tip-prev");
check(await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== after, "‹ goes back the way › came");
const kbd = await look(page, () => { const t = document.querySelector("#idle-tip"); return [...t.querySelectorAll("#idle-tip-text kbd")].map((k) => k.textContent); });
// the study's tip, reached again, draws [K] as a key
while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== "101") await page.click("#idle-tip-next");
check(JSON.stringify(await look(page, () => [...document.querySelectorAll("#idle-tip-text kbd")].map((k) => k.textContent))) === '["K"]',
  "a tip's [Key] is drawn as a key cap", kbd);

// Don't show tips on startup: a box at the card's bottom left, kept for the user, the card staying as it is
const cardShown = () => look(page, () => document.querySelector("#idle-tip").checkVisibility());
const box = await look(page, () => { const b = document.querySelector("#idle-tip-off"), f = document.querySelector("#idle-tip .tip-foot");
  return { type: b.type, checked: b.checked, says: b.closest("label")?.textContent.trim(), left: Math.round(b.closest("label")?.getBoundingClientRect().left - f.getBoundingClientRect().left) }; });
check(box.type === "checkbox" && !box.checked && box.says === "Don't show tips on startup" && box.left === 0, "the card's foot starts with the box Don't show tips on startup, clear", box);
await page.click("#idle-tip-off");
check(await stored(page, OFF) === "true" && await cardShown(), "ticking it is kept, and the card stays");
await idle(page);
check(first.settingsSaved()?.[OFF] === "true", "... and is saved to the user's settings file, to follow them", first.settingsSaved());
await page.click("#idle-tip-off");
check(await stored(page, OFF) === "false" && await cardShown(), "cleared, tips show on startup again");

// Esc puts the card away for this visit, once nothing over the page is there for it to close
await page.click("#user-menu > summary");
await page.keyboard.press("Escape");
check(await cardShown() && !(await look(page, () => document.querySelector("#user-menu").open)), "Esc in an open menu closes the menu alone");
await page.keyboard.press("Escape");
check(!(await cardShown()) && await stored(page, OFF) === "false", "Esc puts the card away, tips still on for the next visit");
await idle(page);
await device.close();
device = w.device().signedInAs(someone()).keeps({ [CLOSED]: JSON.stringify(["tip-teststudy-101", "tip-1"]) }).allowsClipboard();
page = await device.opens("teststudy");
await ready(page);
const left = await allTips(page);
check(!left.includes(101) && !left.includes(1), "a device holding closed tips never shows them", left);

// Show me: the control the tip points at is rung, the page left as it is
while (!(await look(page, () => !document.querySelector("#idle-tip-show").hidden))) await page.click("#idle-tip-next");
const target = await look(page, () => document.querySelector("#idle-tip").dataset.tip);
await page.click("#idle-tip-show");
check(await look(page, () => !!document.querySelector(".tip-ringed")?.checkVisibility()), "Show me rings the control the tip points at", target);

// tip 31's Copy link: the site's address on the clipboard, the button saying so a moment; no other tip carries it
const copyOn = [];
for (let i = 0; i < tips.length; i++) {
  copyOn.push(...await look(page, () => (document.querySelector("#idle-tip-copy")?.hidden === false ? [document.querySelector("#idle-tip").dataset.tip] : [])));
  await page.click("#idle-tip-next");
}
while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== "31") await page.click("#idle-tip-next");
check(copyOn.join() === "31", "Copy link shows on tip 31 alone", copyOn);
await page.click("#idle-tip-copy");
check(await page.textContent("#idle-tip-copy") === "Copied", "Copy link reads Copied once pressed", await page.textContent("#idle-tip-copy"));
const link = (await copied(page)).at(-1);
check(link === "https://rauntruth.com/", "and the site's address is on the clipboard", link);
await page.waitForFunction(() => document.querySelector("#idle-tip-copy").textContent === "Copy link", null, { timeout: STEP });

// a control a tip teaches, used, closes its tip: the theme switch, tip 21
const drawn = () => look(page, () => {
  const css = (s, part) => getComputedStyle(document.querySelector(s), part), t = css("#idle-tip"), bulb = css("#idle-tip", "::before");
  return { shadow: t.boxShadow, tint: t.backgroundColor, panel: css("#image-box").backgroundColor, bulb: bulb.content !== "none" && bulb.backgroundImage };
});
const looks = [await drawn()];
await page.click("#theme");
looks.push(await drawn());
check(looks[0].panel !== looks[1].panel && looks.every((l) => l.shadow !== "none" && l.tint !== l.panel && /url/.test(l.bulb)),
  "in either theme the card floats on a shadow, tinted unlike the page's panels, a light bulb on its top edge", looks);
check(JSON.parse(await stored(page, CLOSED) || "[]").includes("tip-21"), "using the control a tip teaches closes that tip");

await idle(page);
await device.close();
device = w.device().signedInAs(someone()).keeps({ [OFF]: "true" });
page = await device.opens("teststudy");
await ready(page);
const plain = await look(page, () => ({ card: document.querySelector("#idle-tip").checkVisibility(), middle: document.querySelector("#empty").innerText.trim() }));
check(!plain.card && !plain.middle, "a device holding tips off shows no card and nothing in its place", plain);
await idle(page);
await device.close();

// someone whose system asks for reduced motion, the page's own Animations left on: every tip stands still, as with them off,
// and the system's setting changed while the page is open holds at once, each way
device = w.device().with({ reducedMotion: "reduce" }).signedInAs(someone());
page = await device.opens("teststudy");
await ready(page);
const playing = () => look(page, () => document.querySelector("#idle-tip").getAnimations({ subtree: true }).length);
const moving = [];
for (const n of tips) {
  while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== String(n)) await page.click("#idle-tip-next");
  if (await playing()) moving.push(n);
}
check(!moving.length, "with reduced motion asked of the system, every tip stands still", moving);
while (await look(page, () => document.querySelector("#idle-tip").dataset.tip) !== "34") await page.click("#idle-tip-next");
// the browser tells the page of the change as it draws its next frame
const plays = (on) => orMissed(until(page, (on) => document.querySelector("#idle-tip").getAnimations({ subtree: true }).length > 0 === on, on));
await page.emulateMedia({ reducedMotion: "no-preference" });
check(await plays(true), "the system's setting let go with the page open, the tip on show plays");
await page.emulateMedia({ reducedMotion: "reduce" });
check(await plays(false), "asked for again, it stands still");
await device.close();

// with an image opened here lately, the tip on recent images shows
device = w.device().signedInAs(someone()).openedLately("teststudy", [{ id: "lately1", name: "lately.png" }, new Date().getTime() - 60000]);
page = await device.opens("teststudy");
await ready(page);
check((await allTips(page)).includes(14), "with an image opened lately, the tip on recent images shows");
await device.close();

// a key a tip teaches, used, closes its tip: the study's K, its tip 102; and with an image open the card is gone
device = w.device().signedInAs(someone());
page = await device.opens("teststudy");
await ready(page);
await page.keyboard.press("KeyK");
check(JSON.parse(await stored(page, CLOSED) || "[]").includes("tip-teststudy-102"), "using the key a tip teaches closes that tip");
await page.setInputFiles("#file", image);
await until(page, () => document.querySelector("#status").textContent === "Image loaded.");
check(await look(page, () => !document.querySelector("#idle-tip").checkVisibility()), "with an image open, no tip shows");
await device.close();

// the first tip a person ever sees is for everyone, wherever the chance falls: with one such tip left it is that one, where a
// later visit opens on one for a role
const LEFT = "16"; // one that needs nothing of the study or the device
const everyones = Object.keys(roles).filter((n) => roles[n] === null && n !== LEFT).map((n) => `tip-${n}`);
const firstTip = async (kept) => {
  device = w.device().signedInAs(someone()).keeps({ [CLOSED]: JSON.stringify(everyones), ...kept });
  page = await device.opens("teststudy");
  await ready(page);
  const tip = await look(page, () => ({ n: document.querySelector("#idle-tip").dataset.tip, role: document.querySelector("#idle-tip-for").checkVisibility() }));
  await idle(page);
  await device.close();
  return tip;
};
const [newcomer, returning] = [await firstTip({}), await firstTip({ "rauntruth-seen-version": '"0.1.1"' })];
check(newcomer.n === LEFT && !newcomer.role, "a first visit opens on a tip with no role mark", newcomer);
check(returning.role, "a later visit may open on any tip, one for a role too", returning);

await w.end();
