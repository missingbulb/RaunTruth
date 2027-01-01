// The Image Viewer opening images of Dropbox and OneDrive beside Google Drive's (req/shell/dropbox, req/shell/onedrive, req/shell/load/from), in
// headless Chromium against their fakes: its drop-down names each place; Dropbox chosen asks to connect it, once; a folder's link pasted lists it and its image
// opens, then says where it is kept; a Drive link pasted in the same box opens Drive's; the images opened lately each carry their own
// store's logo and open again from it; and OneDrive's do the same once signed in with Microsoft in Dropbox's place.
// How it works: besides a person's acts, the folder's shared link is asked of the Dropbox fake itself, which alone makes one.
//   node studies/viewer/web-tests/stores_link_driver.mjs [SHOTS]
import { testWorld, check, expecting, idle, until, look, shot, unfoldTo, image } from "../../../web-tests/world.mjs";
import { dropboxIn } from "../../../web-tests/fakes/dropbox.mjs";
import { worldOf } from "../../../web-tests/harness.mjs";

const [shots] = process.argv.slice(2);
const w = await testWorld({ serves: { "/web/worker.js": "" } });
w.site.withGoogle();
const ADA = "ada@acme.example";
const boxed = w.dropbox.folder("Scans").public(), there = boxed.holds(image.png("boxed.png"));
const driven = w.folder("Drive scans").public(); driven.holds(image.png("driven.png"));
const shared = w.oneDrive.folder("Shared scans").public(); shared.holds(image.png("shared.png"));
const BOX = dropboxIn(worldOf(w.browser)).linkOf(boxed.record), DRIVE = `https://drive.google.com/drive/folders/${driven.id}`;

const page = await w.device().signedInAs(ADA).opensTabs().opens(undefined, { until: "title" });
const ways = () => look(page, () => [...document.querySelectorAll("#load-ways button")].map((b) => b.textContent.trim() + (b.disabled ? " (off)" : "")));
const from = async (kind) => { await page.click("#load-more"); await page.click(`#load-ways [data-from="${kind}"]`); };
const pastes = async (link) => { await page.fill("#viewer-link", link); await page.click("#viewer-go"); };
const opensRow = async (name) => {
  const row = `#remote-list .item:has(.name:text-is("${name}"))`;
  await page.waitForSelector(row); await page.dblclick(row);
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests.page.get("image"), name);
  await idle(page);
};
const recents = () => look(page, () => [...document.querySelectorAll("#recent .recent")].map((b) => `${b.textContent.match(/\w+\.png/)?.[0]} ${b.querySelector("use")?.getAttribute("href")}`));
const button = () => look(page, () => `${$("#load-remote").getAttribute("aria-label")} ${$("#load-remote use").getAttribute("href")}`);

await page.click("#load-more");
check(JSON.stringify(await ways()) === '["Google Drive","Dropbox","OneDrive","This computer"]', "the drop-down lists each storage system and this computer", await ways());
await shot(page, shots, "ways");
await page.click("#load-more");
check(await button() === "Open from Google Drive #remote-logo", "Google Drive leads", await button());

await from("dropbox");
await until(page, () => document.querySelector("#needs-dlg").open);
check(w.dropbox.calls().length === 0 && !(await look(page, () => $("#remote-dlg").open)), "Dropbox chosen asks to sign in with it first");
const title = () => page.textContent("#needs-title");
check(await title() === "Open from Dropbox", "with nothing picked yet, it says what was pressed", await title());
// their Dropbox holds no settings yet, which Dropbox says as a refusal
await expecting(/409/, async () => {
  await page.click("#needs-sign-in");
  await until(page, () => document.querySelector("#remote-dlg").open);
  await idle(page);
});
check(/dropbox/i.test(await look(page, () => $("#viewer-link").getAttribute("aria-label"))), "then the link box asks for a Dropbox link");
await pastes(BOX);
check(await button() === "Open from Dropbox #dropbox-logo", "and signed in with Dropbox, Dropbox leads", await button());
await until(page, () => !!document.querySelector("#remote-list .item"));
const pictured = () => w.dropbox.calls().filter((c) => c.route === "files/get_thumbnail_v2").length;
await until(page, () => !!document.querySelector("#remote-list .item .pic img"));
check(pictured() === 1, "each photo of the folder shows Dropbox's small picture of it", pictured());
await shot(page, shots, "list");
await opensRow("boxed.png");
check(true, "an image of a Dropbox folder opens by the folder's link");

await from("drive");
await until(page, () => document.querySelector("#remote-dlg").open);
check(await look(page, () => $("#viewer-link").value) === "", "Google Drive chosen after it does not offer the Dropbox link");
await pastes(DRIVE);
await opensRow("driven.png");

await page.click("#image-pick");
const lately = await recents();
check(JSON.stringify(lately) === '["driven.png #remote-logo","boxed.png #dropbox-logo"]', "each image opened lately carries its own store's logo", lately);
const drawn = await look(page, () => [...document.querySelectorAll("#recent .recent svg:has(use[href$=-logo])")].map((e) => Math.round(e.getBoundingClientRect().width)));
check(drawn.length === 2 && Math.abs(drawn[0] - drawn[1]) <= 2, "both logos drawn at one size", drawn);
await shot(page, shots, "recents");
const asked = w.driveCalls().length;
await page.click('#recent .recent:has-text("boxed.png")');
await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests.page.get("image"), "boxed.png");
await idle(page);
check(w.driveCalls().slice(asked).every((c) => c.id !== there.id), "opened again from its own store, Google asked nothing of it");

// what this device keeps of each, and what a report of a problem says is open
await page.click("#user-menu > summary");
await page.click("#manage-storage");
await until(page, () => /boxed\.png/.test(document.querySelector("#storage-list").textContent));
const kept = await look(page, () => $("#storage-list").textContent.replace(/\s+/g, " "));
check(/boxed\.png ?Image from Dropbox/.test(kept) && /driven\.png ?Image from Google Drive/.test(kept), "Manage storage says which store each kept image is from", kept);
await page.keyboard.press("Escape");

// OneDrive's, by the sign-in that takes Dropbox's place
await from("onedrive");
await until(page, () => document.querySelector("#needs-dlg").open);
await expecting(/404/, async () => {
  await page.click("#needs-sign-in");
  await until(page, () => document.querySelector("#remote-dlg").open);
  await idle(page);
}, { maybe: true });
// what Dropbox's account changed here may be theirs too
await until(page, () => document.querySelector("#whose-dlg").open);
await shot(page, shots, "whose");
await page.click("#whose-go");
await idle(page);
await pastes(w.oneDrive.linkOf(shared));
await until(page, () => !!document.querySelector("#remote-list .item .pic img"));
await shot(page, shots, "onedrive");
await opensRow("shared.png");
await page.click("#image-pick");
check((await recents())[0] === "shared.png #onedrive-logo", "an image of a OneDrive folder opens by the folder's link, and is OneDrive's among those opened lately", await recents());

// signed in with Microsoft, a link of Dropbox's asks for its sign-in by what it leads to
await page.keyboard.press("Escape");
await from("drive");
await until(page, () => document.querySelector("#remote-dlg").open);
for (const [what, link] of [["folder", BOX], ["image", dropboxIn(worldOf(w.browser)).linkOf(there)]]) {
  await pastes(link);
  await until(page, () => document.querySelector("#needs-dlg").open);
  check(await title() === `This ${what} is in Dropbox`, `a link of Dropbox's to the ${what} asks as one`, await title());
  await shot(page, shots, `needs-${what}`);
  await page.click("#needs-aside");
  await until(page, () => !document.querySelector("#needs-dlg").open);
}

await w.end();
