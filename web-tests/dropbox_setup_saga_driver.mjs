// The saga of a Dropbox study's Study Setup, in headless Chromium against the fakes of Google and Dropbox: the owner opens a folder of
// many photos, a TIFF and an image with a model, and sees Dropbox's small pictures of the photos in view and the next few, more as the
// list scrolls; the images read are known by their SHA-256 in the study index, and stay so for a second device that read none; the people
// the folder is shared with are named; nothing of the study is asked of Google, or said in Google's name; Dropbox throttling
// is said in its own name.
//   node web-tests/dropbox_setup_saga_driver.mjs ANSWERS STUDIES [SHOTS]
import { createHash } from "node:crypto";
import { testWorld, check, idle, until, look, act, expecting, shot, image } from "./world.mjs";

const [answers, studies, shots] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const ADA = "ada@acme.example", BO = "bo@acme.example", PHOTOS = 40;
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");

const root = w.dropbox.folder("Acme study").readableBy(BO).public().writableBy(ADA), data = root.folder("Data");
const photos = Array.from({ length: PHOTOS }, (_, k) => image.png(`p${String(k + 1).padStart(2, "0")}.png`, { width: 40, height: 30, seed: k + 1 }));
const kept = photos.map((p) => data.holds(p));
const cells = image.tiff("cells.tif", { width: 24, value: (_, x, y) => (x * y) % 200 });
const stack = data.holds(cells);
data.holds({ name: "p01_model.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name: "p01.png", sha256: sha(photos[0]) },
  model: { labels: [{ threshold: 100, count: 3 }], marks: [], checked: false, size: [40, 30] }, history: [], snapshots: {} })) });
w.dropbox.study("teststudy", root);
w.github.serves("teststudy", { schema: { title: "Fake model format" } });
w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, accept: ".png,.tif" } }));
root.saysStudy({ stage: "Setup", folders: [data.id] });

const pictured = () => w.dropbox.calls().filter((c) => c.route === "files/get_thumbnail_v2").map((c) => c.arg.resource.path);
// each image's address on the study page, which the study index alone gives: by its SHA-256
const addresses = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll("#images-rows .img-row")].map((r) => [r.querySelector(".label .name").textContent, r.querySelector("a.open-page")?.hash ?? null])));
const names = (address, img) => !!address?.includes(sha(img).slice(0, 7));
const connects = async (page) => {
  await until(page, () => document.querySelector("#connect-dlg").open);
  await page.click("#connect-store");
  await until(page, (n) => document.querySelectorAll("#images-rows .img-row").length === n, PHOTOS + 1);
  await idle(page);
};

const ada = w.device().signedInAs(ADA).opensTabs(), page = await ada.opensSetup("teststudy", { until: "none" });
await connects(page);
const shown = () => look(page, () => document.querySelectorAll("#images-rows .img-row .pic img").length);
const first = pictured();
check(first.length > 10 && first.length < PHOTOS && !first.includes(stack.id), `of ${PHOTOS} photos, those in view and the next 10 are asked a small picture of, the TIFF none`, first.length);
check(await shown() === first.length, "and each card asked for shows it", await shown());
await shot(page, shots, "pictures");
await act(page, () => { const r = document.querySelector("#images-rows"); r.scrollTop = r.scrollHeight; });
await until(page, (id) => !!document.querySelector(`#images-rows .img-row[data-id="${id}"] .pic img`), kept.at(-1).id);
await idle(page);
check(new Set(pictured()).size === pictured().length && pictured().length > first.length, "scrolled down, the rest are asked for, none twice", pictured().length);

let at = await addresses(page);
check(names(at["p01.png"], photos[0]) && at["p02.png"] === null, "an image whose model says its SHA-256 has its address on the study page, one nobody read has none", [at["p01.png"], at["p02.png"]]);
await page.click("#images-rows .folder-head .update-previews");
await until(page, () => /1 preview made/.test(document.querySelector("#images-rows .folder-msg").textContent));
await idle(page);
at = await addresses(page);
check(names(at["cells.tif"], cells), "so has one the page read to make its preview", at["cells.tif"]);

const other = await w.device().signedInAs(ADA).opensTabs().opensSetup("teststudy", { until: "none" });
await connects(other);
at = await addresses(other);
check(names(at["p01.png"], photos[0]) && names(at["cells.tif"], cells), "a second device, which read no image, keeps both", [at["p01.png"], at["cells.tif"]]);
check(await look(other, () => !document.querySelector("#images-rows .update-previews")), "and finds the preview up to date");
await other.close();

// what the page says of the study, and whom it asks
const named = () => look(page, () => [...document.querySelectorAll("body *")].filter((e) => e.checkVisibility() && !e.closest("#user-menu"))
  .flatMap((e) => [...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent), e.getAttribute("aria-label") ?? "", e.dataset?.help ?? "", e.getAttribute("placeholder") ?? "",
    e.matches('use[href="#remote-logo"]') ? "Google Drive's logo" : ""]).filter((t) => /Google|\bDrive\b/.test(t)));
const sections = await look(page, () => [...document.querySelectorAll("#setup-rail a[data-section]:not([hidden])")].map((a) => a.dataset.section));
const wrong = {};
for (const id of sections) {
  await page.click(`#setup-rail a[data-section="${id}"]`);
  await idle(page);
  const said = await named();
  if (said.length) wrong[id] = said;
}
check(sections.length >= 10 && !Object.keys(wrong).length, `none of Study Setup's ${sections.length} sections names Google or shows its logo`, wrong);
await page.click('#setup-rail a[data-section="people"]');
const people = await look(page, () => document.querySelector("#people").innerText);
check(people.includes(ADA) && people.includes(BO), "People & sharing names who the folder is shared with in Dropbox");
const google = w.driveCalls().filter((c) => c.kind !== "settings");
check(!google.some((c) => JSON.stringify(c).includes(root.id) || JSON.stringify(c).includes("dropbox")), "Google is asked nothing of the study", google.map((c) => c.kind + " " + (c.id ?? "")));
// the Fix: the study's one link closed to the people invited, once the owner confirms it, and opened again
const settings = () => w.dropbox.calls().filter((c) => c.route === "sharing/modify_shared_link_settings");
const fixes = () => look(page, () => [...document.querySelectorAll("#people .sharing-fix")].map((b) => b.getAttribute("aria-label")));
const rootSays = () => look(page, () => document.querySelector("#sharing-corrections .sharing-row .sharing-access").textContent);
check((await fixes()).join() === "Fix: Make it shared with named people only", "before Review the one Fix is the root's: what is in it opens by the root's link alone", await fixes());
await page.click("#people .sharing-fix");
await until(page, () => document.querySelector("#sharing-dlg").open);
check(!settings().length, "a Fix pressed changes nothing before it is confirmed");
await shot(page, shots, "fix-confirm");
await page.click("#sharing-dlg-go");
await idle(page);
check(settings().length === 1 && settings()[0].arg.settings.audience[".tag"] === "no_one" && root.record.access === "private" && !(await fixes()).length && (await rootSays()) === "Only people invited",
  "confirmed, the study folder's link is closed to all but the people invited, and nothing is left to fix", { asked: settings().map((c) => c.arg), fixes: await fixes(), says: await rootSays() });
await shot(page, shots, "fixed");
// opened at Dropbox itself meanwhile
root.public();
await page.click("#sharing-recheck");
await idle(page);
check((await fixes()).length === 1, "Check again sees a sharing changed in Dropbox", await fixes());
await shot(page, shots, "people");

// Dropbox throttling
w.dropbox.throttles();
await expecting(/429|throttl/i, async () => {
  await page.click("#sharing-recheck");
  await until(page, () => /Dropbox is asking this site to wait/i.test(document.body.innerText));
  await idle(page);
}, { maybe: true });
check(!(await named()).length, "a throttled check says Dropbox asks the site to wait, and nothing of Google");
w.dropbox.throttles(false);

await w.end();
