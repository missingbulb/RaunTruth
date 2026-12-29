// An unsupported case (req/checks/unsupported, req/shell/image/tips): a tip closed by using the key it teaches is kept
// on the device and waits for the user's next save of their settings, so until then their other devices still show it. Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, against a stand-in Google.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/tip_closed_by_use_driver.mjs ANSWERS IMAGE.png STUDIES
import { testWorld, check, idle, until, look } from "./world.mjs";

const [answers, , studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });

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
check(JSON.parse(await look(page, (k) => localStorage.getItem(k), CLOSED) || "[]").includes("tip-teststudy-101"),
  "the key's tip is closed on this device");
const saved = ada.settingsSaved();
check(!JSON.parse(saved?.[CLOSED] ?? "[]").includes("tip-teststudy-101"),
  "the user's settings file does not hold the tip closed by use, so another device still shows it", saved);

await w.end();
