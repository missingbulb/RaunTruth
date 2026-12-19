// An unsupported case (req/checks/unsupported, req/shell/image/tips): a tip closed by using the key it teaches is kept
// on the device, and the signed-in user's settings file in Drive never hears of it, so their other devices still show
// it. Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, against a stand-in Google.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/tip_closed_by_use_driver.mjs ANSWERS IMAGE.png STUDIES
import { EARLY } from "./early_messages.mjs";
import { pw, launch, check } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { idle, until } from "./page_until.mjs";

const [answers, , studies] = process.argv.slice(2);
const STAND_IN = `
const A = await (await fetch("answers.json")).json();
postMessage({ type: "ready", info: A.ready.teststudy, heap: 0, files: 0 });`;
const { origin, server } = await serveSite({
  "/web/worker.js": EARLY + STAND_IN,
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});
const browser = await launch(pw), w = world(browser, origin);

// TestStudy with a key of its own and the tip that teaches it
w.studies.edit("teststudy", (m) => ({ ...m,
  actions: [{ id: "acme-key", label: "Acme", keys: ["KeyK"], kind: "press", legend: false }],
  tips: [{ n: 101, title: "Its key", text: "[K] does what the study says.", retires: { keys: ["acme-key"] } }] }));
w.site.withGoogle();
const ada = w.user("ada@acme.example").named("Ada").savedSettings({ "rauntruth-theme": "dark" }).annotates("teststudy");
const CLOSED = "rauntruth-tips-closed";

const page = await w.device().signedInAs(ada).opens("teststudy");
await until(page, () => document.querySelector("#status")?.textContent.startsWith("Ready"));
await page.keyboard.press("KeyK");
await idle(page);
check(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), CLOSED) || "[]").includes("tip-teststudy-101"),
  "the key's tip is closed on this device");
const saved = ada.settingsSaved();
check(!JSON.parse(saved?.[CLOSED] ?? "[]").includes("tip-teststudy-101"),
  "the user's settings file does not hold the tip closed by use, so another device still shows it", saved);

await browser.close(); server.close();
