// How it works: what this device keeps is set up in the page's own caches and storage as the page writes them, mid-visit,
// and read back from them, as no world intent reaches the Cache Storage entries the service worker stamps; the page's own
// work count is watched (a MutationObserver) the moment the list says it is reading, a thumbnail is saved through the
// shell's test hook to test the cache's cap of 100, and kept sizes are checked with the kept_sizes instrument. One
// device for the four requirements, as each case reads what the one before kept; then another, of a person with several
// roots of one code.
// Drives the page (web/) in headless Chromium, with a worker that never answers and a stand-in Drive API, and
// checks req/shell/storage/manage: the header's avatar opens a menu whose Manage storage dialog lists what this device keeps, a section
// per study of the person's list and per other one it keeps something of, then the shared and the rest, folded at first, each entry with its size, and no setting; deleting an
// entry removes exactly what it lists, and a study's Clear cache purges it but what other studies use; a thumbnail
// saved from now on is listed by its image's name. req/shell/account/settings: Settings lists the settings kept on this device only, to
// clear. req/shell/offline/mark: the study switcher and the Drive dialog mark what is available offline. Then req/shell/drive/kept-images: the Drive
// dialog holds no Show thumbnails, Auto-save images or storage size, Settings holds Auto-save images and Manage storage…; an image
// downloaded while Auto-save is on opens again with no download, one downloaded while it is off is not kept.
// Then req/shell/load/selector: the image selector lists the images opened from Drive, newest first, once each, two of one name told
// apart by their folder; a recent one opens from this device when it is kept there, and is downloaded when not.
// Optional SHOTS: a directory for screenshots.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/storage_driver.mjs [SHOTS]
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { studyManifest, studyDir } from "./repo_file.mjs";
import { until, orMissed, idle } from "./page_until.mjs";
import { pressDrive, pickRecent } from "./drive_open.mjs";
import { pw, launch, expecting, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { folderImages } from "./folder_index.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";
import { cdnFile } from "./fakes/cdn.mjs";
import { keptSizesWrong, readBodies, bodiesRead } from "./instruments/kept_sizes.mjs";
import { STEP } from "./deadlines.mjs";

const [shots] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const OWN_PACKAGE = "acmepkg";
const { origin, server } = await serveSite({
  "/web/worker.js": "",
  "/web/studies.json": () => LISTED,
  "/web/vendor/wheels.json": "[]",
});

// what a browser that has used the page keeps: the shell's keys and the test study's, as their code writes them
const PIC = "data:image/jpeg;base64," + "A".repeat(4000);
const SEED = {
  "rauntruth-theme": "dark",
  "nor-load-source": JSON.stringify("drive"),
  "teststudy-show-v1": JSON.stringify({ nums: false }),
  "teststudy-mask-v1:slide 1.tif": JSON.stringify([[[0, 0], [5, 0], [5, 5]]]),
  "teststudy-mask-v1:other.tif": JSON.stringify([[[1, 1], [6, 1], [6, 6]]]),
  // a draft as the page kept it before the drafts were in IndexedDB
  "gt-draft|teststudy|old draft.tif|ab": JSON.stringify({ log: [], model: {} }),
  "acme-key": "x",
};
// a study the repo carries running Python with numpy among its packages, every one of which the test study names too
const OTHER = fs.readdirSync(path.join(repo, "studies")).sort().map((id) => studyManifest(path.join(repo, "studies", id)))
  .find((m) => m.python?.packages.includes("numpy"));
if (!OTHER) { console.error("no study runs Python with numpy"); process.exit(2); }
// the test study's Python: the other's packages, and two only it names
const VIEW_PACKAGE = "acmeview", TEST_PACKAGES = [...OTHER.python.packages, OWN_PACKAGE, VIEW_PACKAGE];
// Python as the CDN holds it: itself, a lock naming a stand-in file per package, the packages two studies or more
// use and two only the test study does, as it is served here; the build's vendored wheels, none here
const { PYODIDE, CORE } = await import(path.join(repo, "web", "study", "python_files.js"));
const LOCK = { packages: Object.fromEntries(TEST_PACKAGES.map((n) => [n, { file_name: `${n}-1-py3-none-any.whl`, sha256: "" }])) };
// numpy, which the other study uses too; the test study's own two, which no other listed study does
const SHARED = ["numpy"].map((n) => PYODIDE + LOCK.packages[n].file_name), OWN = PYODIDE + LOCK.packages[OWN_PACKAGE].file_name;
const VIEW = PYODIDE + LOCK.packages[VIEW_PACKAGE].file_name;
// the studies the cases below are written for, as the build lists them: one with no Python, one with packages of its own
// and one sharing all of its packages
const CASES = [studyManifest(path.join(repo, "studies", "viewer")), studyManifest(studyDir(repo, "teststudy")), OTHER];
const ORDER = CASES.map((m) => ({ id: m.id, title: m.title })).sort((a, b) => a.title.localeCompare(b.title));
const LISTED = JSON.stringify(ORDER);

const browser = await launch(pw), w = world(browser, origin), drive = w.drive;
// the test study with its packages
w.studies.edit("teststudy", (m) => ({ ...m, python: { ...m.python, packages: TEST_PACKAGES } }));
// the test study's own folder, which its dialog lists: two images, whose bytes need only be a real picture, which the
// worker never reads; and a subfolder, listed after the images, holding an image named as the first one
const folder = w.studyFolder("teststudy"), at = { createdTime: "2026-10-01T10:00:00Z" };
const DRIVE = ["acme one.png", "acme two.png"].map((name) => folder.holds(image.png(name), at));
const sub = folder.folder("sub"), TWIN = sub.holds(image.png("acme one.png"), at);
// its index of them (req/shell/data/index), which Open Image lists
folder.indexes([...folderImages(w.drive.files, folder.id, "TestStudy"), ...folderImages(w.drive.files, sub.id, "sub").map((i) => ({ ...i, tags: ["later-batch"] }))]);

// jsDelivr's Python, its lock naming the stand-in file of each package, each a few bytes
async function servesPython(device) {
  const ctx = await device.context();
  cdnFile(ctx, CORE.at(-1), JSON.stringify(LOCK), "application/json");
  for (const { file_name } of Object.values(LOCK.packages)) cdnFile(ctx, PYODIDE + file_name, Buffer.from("wheel"), "application/zip");
}
// a device of its own with what a browser that has used the page keeps, opened at the test study; seed: more browser keys
// kept before the page opens; kept: whether its browser profile persists, as the service worker and caches need
async function start({ seed = {}, kept }) {
  // the other study opened here before, the Image Viewer never
  const visitor = w.visitorWithLink(folder), device = (kept ? visitor.kept() : visitor).keeps({ ...SEED, ...seed }).listsStudies(OTHER.id);
  await servesPython(device);
  return { device, page: await device.opens("teststudy", { until: "title" }) };
}
// thumbnails a page before 2026-11-17 kept in the settings' storage, which the page drops as it opens
const LEGACY = ["L1", "L2", "L3"];
const legacy = {
  ...Object.fromEntries(LEGACY.map((id) => ["nor-drive-thumb:" + id, JSON.stringify(PIC)])),
  "nor-drive-thumbs-saved": JSON.stringify(LEGACY),
  "nor-drive-thumb-names": JSON.stringify({ L1: "legacy 1.tif" }),
};
const { device, page } = await start({ seed: legacy, kept: true });
// how often each image was downloaded from Drive
const downloads = new Proxy({}, { get: (_, id) => drive.calls.filter((c) => c.kind === "download" && c.id === id).length });
const shot = async (name, sel) => { if (shots) await page.locator(sel).screenshot({ path: path.join(shots, name + ".png") }); };
try {
  // the legacy thumbnails are dropped when the page opens, none moved to the cache
  await orMissed(until(page, async () => !Object.keys(localStorage).some((k) => k.startsWith("nor-drive-thumb") && k !== "rauntruth-drive-thumbs")));
  const cachedLegacy = await page.evaluate(async (ids) => {
    const c = await caches.open("rauntruth-thumbs-v1");
    return (await Promise.all(ids.map((id) => c.match(new URL("drive-thumb/" + id, location.href).href)))).filter(Boolean).length;
  }, LEGACY);
  const legacyLeft = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nor-drive-thumb") && k !== "rauntruth-drive-thumbs"));
  check(!legacyLeft.length && cachedLegacy === 0, `thumbnails kept in the settings' storage are dropped, none moved to the cache: left ${legacyLeft}, cached ${cachedLegacy}`);

  // what the service worker keeps, as it keeps it: the body, stamped with when it was kept: Python itself, a
  // package two studies use and two only the test study does; and two images kept from Drive, one in the test study
  await page.evaluate(async ({ core, shared, own }) => {
    // each kept as the page keeps it, its size recorded, but old.tif, kept before the page recorded sizes
    const sized = (n) => ({ "content-length": String(n) });
    const c = await caches.open("third-party-v1"), at = { "x-rauntruth-cached-at": String(Date.now()) };
    for (const u of [...core, ...shared]) await c.put(u, new Response(new Uint8Array(1024), { headers: { ...at, ...sized(1024) } }));
    await c.put(own, new Response(new Uint8Array(300 * 1024), { headers: { ...at, ...sized(300 * 1024) } }));
    const im = await caches.open("rauntruth-images-v1"), url = (id) => new URL("drive-image/" + id, location.href).href;
    await im.put(url("ID1"), new Response(new Uint8Array(2048), { headers: { "x-rauntruth-name": "slide%201.tif", "x-rauntruth-study": "teststudy", ...sized(2048) } }));
    await im.put(url("ID9"), new Response(new Uint8Array(2048), { headers: { "x-rauntruth-name": "old.tif" } }));
    const th = await caches.open("rauntruth-thumbs-v1");
    for (const [id, name] of [["ID1", "slide%201.tif"], ["ID2", "other.tif"]])
      await th.put(new URL("drive-thumb/" + id, location.href).href, new Response(new Uint8Array(2048), { headers: { "content-type": "image/jpeg", "x-rauntruth-name": name, "x-rauntruth-saved-at": String(Date.now()), ...sized(2048) } }));
  }, { core: CORE, shared: [...SHARED, VIEW], own: OWN });

  // req/shell/offline/mark: a study whose Python is all here is marked in the switcher, green, a state rather than a
  // prompt: a tiny tooltip and no question-mark pointer, what it means in full said to assistive tech
  await page.click("#study-menu summary");
  await orMissed(page.waitForFunction(() => document.querySelector('#study-list a[data-id="viewer"] .offline-mark'), null, { timeout: STEP }));
  const marks = await page.$$eval("#study-list a", (as) => as.map((a) => {
    const m = a.querySelector(".offline-mark"), cs = m && getComputedStyle(m);
    const end = Math.max(...[...a.children].filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect().right));
    return { id: a.dataset.id, mark: m?.getAttribute("aria-label") || "", title: m?.dataset.help || "", cursor: cs?.cursor, colour: cs?.color, room: a.getBoundingClientRect().right - end };
  }));
  const green = await page.evaluate(() => { const s = document.createElement("span"); s.style.color = "var(--yes)"; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; });
  const viewerMark = marks.find((m) => m.id === "viewer") || {};
  // the Image Viewer names no Python: the site's own copy is all it needs, and its mark says so
  check(viewerMark.mark === "Available offline: this study needs nothing beyond the site, which is kept on this device." && !marks.find((m) => m.id === "teststudy")?.mark,
    `the switcher marks the study that needs nothing more here, and only it: ${JSON.stringify(marks)}`);
  check(viewerMark.colour === green && viewerMark.title === "Available for offline" && viewerMark.cursor !== "help",
    `the mark is green, with a tiny tooltip and no question-mark pointer: ${JSON.stringify({ ...viewerMark, green })}`);
  check(marks.every((m) => m.room >= 8 - 0.01), // to within the sub-pixel Firefox lays out in
    `each row keeps 8 px at its right, past its mark and stage: ${JSON.stringify(marks.map((m) => m.room))}`);
  await page.click("#study-menu summary");

  const avatar = await page.$("header #user-menu summary img, header #user-menu summary svg");
  check(!!avatar, "the header shows the user's avatar");
  if (!avatar) throw new Error("no avatar");
  await page.click("#user-menu summary");
  check(await page.isVisible("#manage-storage"), "clicking it shows Manage storage");
  await shot("user_menu", "body");
  // what the page counts as its work the moment the list says it is reading: the listing itself
  await page.evaluate(() => new MutationObserver((_, o) => {
    if (!/Reading/.test($("#storage-list").textContent)) return;
    window.readingWhile = [...shellForTests.work.doing]; o.disconnect();
  }).observe($("#storage-list"), { childList: true, characterData: true, subtree: true }));
  await readBodies(page);
  await page.click("#manage-storage");
  check((await page.evaluate(() => window.readingWhile || []))?.some((w) => /storage/.test(w)), "reading what this device keeps counts as the page's work", await page.evaluate(() => window.readingWhile));
  await page.waitForFunction(() => $("#usage-dlg").open && !/Reading/.test($("#storage-list").textContent));
  check(await page.evaluate(() => !document.querySelector("#storage-list .group[open]")), "every section starts folded");
  await shot("storage_folded", "#usage-dlg");
  for (const s of await page.$$("#storage-list .group > summary")) await s.click();
  await shot("storage_dialog", "#usage-dlg");

  // each section's rows: kind, name, what is kept, size
  const groups = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#storage-list .group")].map((g) => [g.dataset.group,
    [...g.querySelectorAll(".entry")].map((e) => ({ kind: e.dataset.kind, name: e.querySelector(".name").textContent, what: e.querySelector(".what")?.textContent || "", size: e.querySelector(".size").textContent, del: !!e.querySelector(".del") }))])));
  let g = await groups();
  const names = (k, kind) => (g[k] || []).filter((e) => !kind || e.kind === kind).map((e) => e.name);
  const heads = await page.$$eval("#storage-list > *", (es) => es.map((e) => `${e.dataset.group} ${e.querySelector(".title")?.textContent}${e.classList.contains("empty") ? " (empty)" : ""}`));
  check(heads.join("|") === `study:teststudy TestStudy|shared Shared|study:${OTHER.id} ${OTHER.title} (empty)`,
    `one list with no headings: the studies keeping anything, then Shared, then those on the list keeping nothing, dimmed, and none never opened here: ${heads.join("|")}`);
  const lines = await page.$$eval("#storage-list .group > summary", (ss) => ss.map((s) => ({ group: s.parentElement.dataset.group, bar: s.querySelector(".bar")?.dataset.help ?? null,
    fill: s.querySelector(".bar > i")?.style.width ?? null, swatch: !!s.querySelector(".swatch"), words: [...s.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim() })));
  const keptLines = lines.filter((l) => l.group === "study:teststudy" || l.group === "shared");
  check(keptLines.length === 2 && keptLines.every((l) => l.swatch && /\d+ entr.*\d.*B/.test(l.bar ?? "") && /%$/.test(l.fill ?? "")) && keptLines.some((l) => l.fill === "100%") && lines.every((l) => !/\d/.test(l.words)),
    "a section's line draws its size as a bar against the largest, its figures in the bar's hover, and carries no number as text", lines);
  const clears = await page.$$eval("#storage-list .clear", (bs) => bs.map((b) => [b.getAttribute("aria-label"), b.dataset.help, b.textContent.trim()]));
  check(clears.length && clears.every(([a, h, t]) => a === "Clear cache" && h && !t), `each section's Clear cache is an icon button named in its hover: ${JSON.stringify(clears)}`);
  check(names("study:teststudy", "python").join() === `${OWN_PACKAGE},${VIEW_PACKAGE}` && /300 KB/.test(g["study:teststudy"].find((e) => e.kind === "python").size), `a study's own Python packages, by package: ${JSON.stringify(g["study:teststudy"])}`);
  check(names("study:teststudy", "image").sort().join() === "old.tif,slide 1.tif", `the images kept in a study, by name, one kept before studies were told apart with the study on show: ${names("study:teststudy", "image")}`);
  const pics = g["study:teststudy"].filter((e) => e.kind === "thumb");
  check(pics.length === 1 && /2 images/.test(pics[0].what), `the study's thumbnails, one record for all: ${JSON.stringify(pics)}`);
  check(names("study:teststudy", "selections").sort().join() === "other.tif,slide 1.tif", `the study on show's selections, by image: ${names("study:teststudy", "selections")}`);
  const oldDrafts = await page.evaluate(() => Object.keys(localStorage).filter((x) => x.startsWith("gt-draft|")));
  check(!oldDrafts.length, `a draft kept in the settings' storage is deleted as the page opens: ${oldDrafts}`);
  const slide = g["study:teststudy"].find((e) => e.kind === "selections" && e.name === "slide 1.tif");
  check(slide && /mask/i.test(slide.what), `an image's row says what is kept for it: "${slide && slide.what}"`);
  check(names("shared").sort().join() === "Python itself,numpy", `what two studies or more use is shared: ${names("shared")}`);
  const all = Object.values(g).flat();
  check(!all.some((e) => ["Theme", "Last Google Drive link", "Show menu of the image view"].includes(e.name)), "no setting is listed: Settings keeps them");
  check(!all.some((e) => e.name === "acme-key"), "what nobody names is not listed");
  check(all.length === 9 && all.every((e) => /\d/.test(e.size)), `every entry, ${all.length} of 9, shows its size`);
  // req/shell/storage/manage: sized by what each entry records, the body read only of one kept before it recorded its size
  const read = await bodiesRead(page);
  check(read === 1, `listing what is kept reads the body of the one entry that records no size, and no other: ${read} read`);
  const sum = await page.evaluate(() => ({ total: $("#storage-total").textContent, quota: $("#storage-total").dataset.help,
    segs: [...document.querySelectorAll("#storage-bar .seg")].map((x) => x.dataset.help), legend: [...document.querySelectorAll("#storage-legend > *")].map((x) => x.textContent.trim()),
    install: !!$("#offline-install").closest(".storage-sum"), sentences: [...document.querySelectorAll('#usage-dlg [data-tab="storage"] p')].filter((p) => !p.hidden && p.textContent.trim()).map((p) => p.textContent) }));
  check(/^\d.*B$/.test(sum.total) && /allows/.test(sum.quota ?? "") && sum.segs.length === 3 && sum.segs.every((h) => /: \d.*B$/.test(h)) && /^TestStudy/.test(sum.segs[0]) && /^Settings/.test(sum.segs.at(-1))
    && sum.legend.join() === "TestStudy,Shared,Settings" && sum.install && !sum.sentences.length,
    "one bar draws all the site keeps, a segment per study keeping anything, Shared and Settings, each named in its hover and in the legend, the total beside it, and no sentence", sum);

  // deleting one image's selections removes its keys only
  page.once("dialog", (d) => d.accept());
  await page.click('#storage-list .group[data-group="study:teststudy"] .entry[data-kind=selections][data-name="slide 1.tif"] .del');
  await page.waitForFunction(() => !document.querySelector('#storage-list .entry[data-kind=selections][data-name="slide 1.tif"]'));
  const k = await page.evaluate(() => Object.keys(localStorage));
  check(!k.some((x) => x.includes("slide 1.tif|") || x.endsWith(":slide 1.tif")) && k.includes("teststudy-mask-v1:other.tif"), `deleting an image removes its selections only: ${k}`);
  check(await page.isVisible("#storage-reload"), "and offers to reload the page, which still holds them");

  // deleting the thumbnails empties their cache and touches no setting
  await page.click('#storage-list .group[data-group="study:teststudy"] .entry[data-kind=thumb] .del');
  await page.waitForFunction(() => !document.querySelector('#storage-list .entry[data-kind=thumb]'));
  const thumbs = await page.evaluate(async () => (await (await caches.open("rauntruth-thumbs-v1")).keys()).length);
  check(thumbs === 0, `deleting the thumbnails empties their cache: ${thumbs} left`);

  // a study's Clear cache purges it, leaving what other studies use
  page.once("dialog", (d) => d.accept());
  await page.click('#storage-list .group[data-group="study:teststudy"] .clear');
  await page.waitForFunction(() => !document.querySelector('#storage-list .group[data-group="study:teststudy"] .entry'));
  const left = await page.evaluate(async ({ own, shared }) => ({ own: !!(await caches.match(own)), shared: (await Promise.all(shared.map((u) => caches.match(u)))).every(Boolean),
    image: !!(await caches.match(new URL("drive-image/ID1", location.href).href)) || !!(await caches.match(new URL("drive-image/ID9", location.href).href)),
    selections: Object.keys(localStorage).filter((x) => x.startsWith("teststudy-mask-v1:")).length, other: localStorage.getItem("acme-key") }), { own: OWN, shared: SHARED });
  check(!left.own && !left.image && !left.selections && left.shared && left.other === "x", `a study's Clear cache deletes its own packages, images and selections, and keeps the shared and what nobody names: ${JSON.stringify(left)}`);
  g = await groups();
  check(names("shared").length === 2, "and leaves the shared section alone", names("shared"));
  await page.click("#usage-dlg button[value=close]");

  // req/shell/account/settings: the settings kept on this device only are listed in Settings, each to clear
  await page.click("#user-menu summary"); await page.click("#open-settings");
  const local = await page.$$eval('#settings-dlg input[name="device-only"]', (is) => is.map((i) => ({ key: i.value, label: i.closest("label").textContent, on: i.checked })));
  check(local.some((e) => e.key === "teststudy-show-v1" && /Show menu/.test(e.label) && /\d/.test(e.label) && e.on) && !local.some((e) => e.key === "rauntruth-theme"),
    `Settings lists the settings kept on this device only, the study's too, each with its size, and not those that follow the user: ${JSON.stringify(local)}`);
  await page.click('#settings-dlg details[data-id="device"] > summary .name');
  await page.uncheck('#settings-dlg input[name="device-only"][value="teststudy-show-v1"]');
  await page.click("#settings-save");
  check(await page.evaluate(() => localStorage.getItem("teststudy-show-v1") === null && localStorage.getItem("rauntruth-theme") === "dark"), "clearing one there forgets it on Save, and only it");
  // the Storage tab says what it cannot count, and its Settings is the way there; Clear all forgets at once and says so
  await page.click("#user-menu summary"); await page.click("#manage-storage");
  await page.waitForFunction(() => $("#usage-dlg").open && $("#storage-bar .seg"));
  const cache = await page.$eval("#storage-cache", (q) => q.dataset.help);
  check(/50 MB/.test(cache) && /browser/.test(cache) && /cache/.test(cache) && /clear/i.test(cache), "the Storage tab says Python's files sit in the browser's own cache, uncounted, and how that is cleared: " + cache);
  await page.click("#storage-settings");
  check(await page.evaluate(() => $("#settings-dlg").open && !$("#usage-dlg").open), "the legend's Settings opens Settings in the dialog's place");
  const before = await page.$$eval('#settings-dlg input[name="device-only"]', (is) => is.map((i) => i.value));
  const theme = await page.$eval('#settings-dlg select[name="rauntruth-theme"]', (s) => [...s.options].map((o) => o.value).find((v) => v !== s.value));
  await page.selectOption('#settings-dlg select[name="rauntruth-theme"]', theme);
  await page.click('#settings-dlg [data-fold-action="device"]');
  const after = await page.evaluate((keys) => ({ kept: keys.filter((k) => localStorage.getItem(k) !== null), open: $("#settings-dlg").open, status: $("#status").textContent,
    listed: document.querySelectorAll('#settings-dlg input[name="device-only"]').length, theme: document.querySelector('#settings-dlg select[name="rauntruth-theme"]').value,
    says: document.querySelector('#settings-dlg details[data-id="device"] .count').textContent, offers: !!document.querySelector('#settings-dlg [data-fold-action="device"]') }), before);
  check(before.length > 0 && after.open && after.status === "Cleared what this device alone kept." && !after.kept.length && !after.listed && after.says === "None" && !after.offers,
    "Clear all forgets them at once, with no Save, the dialog staying open, and the status line says so; the row then says None and offers nothing", { before, after });
  check(after.theme === theme, "and a choice made in the dialog but not saved yet stays as chosen", { theme, after });
  // and Settings' Manage storage… is the way back
  await page.click('#settings-dlg [data-settings-link="storage"]');
  await page.waitForFunction(() => $("#usage-dlg").open && !$("#settings-dlg").open && !/Reading/.test($("#storage-list").textContent));

  // a thumbnail saved from now on is a JPEG in the cache, keeping its image's name, and no key in the settings' storage
  await page.evaluate(async () => {
    Object.assign(st, { W: 4, H: 4, img: { planes: new Uint8Array(48).fill(100), n: 3 } });
    await shellForTests.saveThumb("ID3", "new slide.tif");
  });
  const kept = await page.evaluate(async () => {
    const r = await (await caches.open("rauntruth-thumbs-v1")).match(new URL("drive-thumb/ID3", location.href).href);
    return r && { name: decodeURIComponent(r.headers.get("x-rauntruth-name")), type: r.headers.get("content-type"), keys: Object.keys(localStorage).filter((k) => k.startsWith("nor-drive-thumb") && k !== "rauntruth-drive-thumbs") };
  });
  check(kept && kept.name === "new slide.tif" && /jpeg/.test(kept.type) && !kept.keys.length, `a thumbnail saved now is a JPEG in the cache with its image's name, and no key: ${JSON.stringify(kept)}`);
  // only the latest 100 are kept: 99 older ones put beside ID3 as the page keeps a thumbnail, then two saved by the page
  const cap = await page.evaluate(async () => {
    const c = await caches.open("rauntruth-thumbs-v1"), url = (id) => new URL("drive-thumb/" + id, location.href).href;
    const newest = Number((await c.match(url("ID3"))).headers.get("x-rauntruth-saved-at"));
    for (let i = 0; i < 99; i++) await c.put(url("CAP" + i), new Response(new Uint8Array(64), { headers: { "content-type": "image/jpeg", "x-rauntruth-name": "cap%20" + i + ".tif", "x-rauntruth-saved-at": String(newest - 99 + i), "content-length": "64" } }));
    const full = (await c.keys()).length;
    for (let i = 99; i < 101; i++) await shellForTests.saveThumb("CAP" + i, "cap " + i + ".tif");
    const ids = (await c.keys()).map((q) => q.url.split("/").pop());
    return { full, n: ids.length, oldest: ids.includes("CAP0") || ids.includes("CAP1"), kept: ids.includes("CAP2") && ids.includes("ID3"), newest: ids.includes("CAP99") && ids.includes("CAP100") };
  });
  check(cap.full === 100 && cap.n === 100 && !cap.oldest && cap.kept && cap.newest, `with 100 kept, saving two more leaves the latest 100: ${JSON.stringify(cap)}`);
  await page.click("#usage-dlg button[value=close]");

  // ---- req/shell/drive/kept-images: the Drive dialog's options, and images kept on this device ----
  const drive = async () => {
    // Drive's button, free while an image waits for Python, which never answers here
    await pressDrive(page);
    await page.waitForFunction((n) => $("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length === n, DRIVE.length + 1);
  };
  const saved = () => page.evaluate(async () => (await (await caches.open("rauntruth-images-v1")).keys()).length);
  const openRow = async (f) => { await page.dblclick(`#remote-list .item[data-id="${f.id}"]`); await page.waitForFunction(() => !$("#remote-dlg").open); };
  await drive();
  const inDialog = await page.evaluate(() => ["#remote-thumbs", "#remote-autosave", "#remote-storage"].filter((q) => $("#remote-dlg").querySelector(q)));
  const row = await page.textContent("#remote-dlg .dlg-row.end");
  check(!inDialog.length && !/thumbnails|auto-save|\d (KB|MB|GB)/i.test(row), `the Drive dialog holds no Show thumbnails, Auto-save images or storage size: ${inDialog} ${row}`);
  // Auto-save images, in Settings, on at first
  const autosave = async (on, p = page) => {
    await p.click("#user-menu summary"); await p.click("#open-settings");
    const box = 'input[name="rauntruth-drive-autosave"]';
    const was = await p.$eval(`#settings-dlg ${box}`, (c) => [c.checked, c.closest("label").textContent]);
    check(!(await p.$('#settings-dlg input[name="device-only"][value="rauntruth-drive-autosave"]')), "Auto-save images is not listed again among the settings kept on this device only");
    if (on !== undefined) await p.setChecked(`#settings-dlg ${box}`, on);
    await p.click("#settings-save");
    return was;
  };
  await page.click("#remote-dlg button[value=close]");
  const first = await autosave();
  check(first[0] && /Auto-save images/.test(first[1]), `Settings holds Auto-save images, on at first: ${first}`);
  await drive();
  await shot("drive_row", "#remote-dlg");
  await openRow(DRIVE[0]);
  await until(page, async () => (await (await caches.open("rauntruth-images-v1")).keys()).length === 1);
  check(downloads[DRIVE[0].id] === 1, "an image opened from Drive is downloaded once");
  await drive();
  await openRow(DRIVE[0]);
  await page.waitForFunction((name) => st.fileName === name, DRIVE[0].name);
  check(downloads[DRIVE[0].id] === 1, "opened again, it comes from this device with no download");

  await page.click("#user-menu summary"); await page.click("#manage-storage");
  await page.waitForFunction(() => $("#usage-dlg").open && !/Reading/.test($("#storage-list").textContent));
  g = await groups();
  check(names("study:teststudy", "image").join() === DRIVE[0].name && /\d/.test(g["study:teststudy"].find((e) => e.kind === "image").size), `Manage storage lists the saved image in its study: ${JSON.stringify(g["study:teststudy"])}`);
  await page.click("#usage-dlg button[value=close]");
  await drive();
  // req/shell/offline/mark: in the Drive dialog, still open beneath, the kept image is marked, the other not
  const rowMarks = await page.evaluate((ids) => ids.map((id) => document.querySelector(`#remote-list .item[data-id="${id}"] .offline-mark`)?.getAttribute("aria-label") || ""), [DRIVE[0].id, DRIVE[1].id]);
  check(/without the internet/.test(rowMarks[0]) && !rowMarks[1], `the Drive dialog marks the image kept on this device, and only it: ${JSON.stringify(rowMarks)}`);

  await page.click("#remote-dlg button[value=close]");
  await autosave(false);
  const autosaved = await page.evaluate(() => localStorage.getItem("rauntruth-drive-autosave"));
  check(autosaved === JSON.stringify("off"), `unticking Auto-save images in Settings keeps it off: ${autosaved}`);
  {
    const seeded = await start({ seed: { "rauntruth-drive-autosave": autosaved }, kept: false });
    check(!(await autosave(undefined, seeded.page))[0], "a page opened with it kept off shows it unticked in Settings");
    await seeded.device.close();
  }
  await drive();
  await openRow(DRIVE[1]);
  // opening: the page decides whether to keep an image before it starts opening it
  await page.waitForFunction((i) => st.source?.id === i, DRIVE[1].id);
  check(downloads[DRIVE[1].id] === 1 && (await saved()) === 1, "with it off, an image is downloaded and not kept");

  // ---- req/shell/load/selector: the recent images in the image selector ----
  const recents = async () => {
    await pickRecent(page, null);
    const r = await page.$$eval("#image-menu .recent", (bs) => bs.map((b) => ({ name: b.querySelector(".name").textContent, tags: b.querySelector(".where")?.textContent ?? null, logo: !!b.querySelector("svg.remote-logo") })));
    await page.click("#image-pick");
    return r;
  };
  let r = await recents();
  check(r.map((e) => e.name).join() === `${DRIVE[1].name},${DRIVE[0].name}`, `the selector lists the images opened, newest first, once each: ${JSON.stringify(r)}`);
  check(r.every((e) => e.logo) && (await page.$("#load-remote svg.remote-logo")), "each recent, and Drive's button, shows Drive's logo");
  await pickRecent(page, null);
  const fit = await page.evaluate(() => { const p = $("#image-menu .pop").getBoundingClientRect(), bar = $("#left"), b = bar.getBoundingClientRect();
    return { pop: [Math.round(p.left), Math.round(p.right)], bar: [Math.round(b.left), Math.round(b.left + bar.clientWidth)], scrolls: bar.scrollWidth > bar.clientWidth }; });
  await shot("load_recents", "#image-menu .pop"); await page.click("#image-pick");
  check(fit.pop[0] >= fit.bar[0] && fit.pop[1] <= fit.bar[1] && !fit.scrolls, `the selector's list stays inside the left bar: ${JSON.stringify(fit)}`);
  await autosave(true);
  await drive();
  await openRow(TWIN);
  await until(page, async () => (await (await caches.open("rauntruth-images-v1")).keys()).length === 2);
  r = await recents();
  check(r.length === 3 && r[0].name === TWIN.name && r[2].name === DRIVE[0].name && r[0].tags === "later-batch" && r[2].tags === null,
    `two images of one name are told apart by the tags the owner gave them, no folder named: ${JSON.stringify(r)}`);
  const pick = async (k, id) => {
    await pickRecent(page, k);
    await page.waitForFunction((i) => st.source && st.source.id === i, id);
  };
  await pick(3, DRIVE[0].id);
  check(downloads[DRIVE[0].id] === 1 && downloads[TWIN.id] === 1, "a recent image kept on this device opens with no download, the one it was chosen as");
  r = await recents();
  check(r.map((e) => e.name).join() === `${DRIVE[0].name},${TWIN.name},${DRIVE[1].name}` && r[1].tags === "later-batch", `opening it moves it to the top: ${JSON.stringify(r)}`);
  await pick(3, DRIVE[1].id);
  check(downloads[DRIVE[1].id] === 2, "a recent image not kept is downloaded again");
  // each study lists only the images opened in it
  const inStudy = async (id) => {
    await device.visits("/web/index.html?study=" + id, { in: page, until: "none" });
    // the steps are made once the study has mounted, as the recents are drawn
    await page.waitForFunction(() => window.shellForTests?.steps.length);
    return page.evaluate(() => document.querySelectorAll("#image-menu .recent").length);
  };
  const other = await inStudy(OTHER.id);
  check(other === 0, `another study lists none of the images opened in this one: ${other}`);
  const back = await inStudy("teststudy");
  check(back === 3, `back in the study, its own are listed again: ${back}`);
  // what the page kept itself, images and thumbnails, records its true size; old.tif, seeded as kept before, does not
  const unsized = (await keptSizesWrong(page)).filter((w) => !w.includes("drive-image/ID9"));
  check(!unsized.length, `every image and thumbnail the page keeps records its size (${unsized.length} do not)`, unsized.slice(0, 5));
  // a root kept something of whose code this device does not know may run TestStudy's: a package is then no study's alone to clear
  const packageAt = async () => {
    await page.click("#user-menu summary"); await page.click("#manage-storage");
    await idle(page);
    const at = await page.$$eval("#storage-list .entry[data-name=acmepkg]", (es) => es.map((e) => [e.closest(".group").dataset.group, e.querySelector(".what").textContent].join(": ")));
    await page.click("#usage-dlg button[value=close]");
    return at.join();
  };
  await page.evaluate(async (own) => (await caches.open("third-party-v1")).put(own, new Response(new Uint8Array(8), { headers: { "content-length": "8" } })), OWN);
  const alone = await packageAt();
  await page.evaluate(async () => (await caches.open("rauntruth-images-v1")).put(new URL("drive-image/D1", location.href).href,
    new Response(new Uint8Array(8), { headers: { "x-rauntruth-name": "boxed.png", "x-rauntruth-study": "drive:acmeUnknownRoot_x1", "content-length": "8" } })));
  const beside = await packageAt();
  check(alone === "study:teststudy: Python package" && beside === "shared: Python package, used by TestStudy", "a package one study uses is its own, and shared while another root's code is not known here", [alone, beside]);

  await severalRoots();
} finally {
  await device.close(); await browser.close(); server.close();
}

// req/shell/storage/manage, req/shell/offline/per-study, req/shell/offline/mark: a device of someone with several roots of TestStudy's code:
// one on show and one opened before, both on the list; one removed from it, named by this device's copy of its settings file; and
// one of Dropbox, removed too, the copy naming it no more
async function severalRoots() {
  const lab = (title) => {
    const root = w.folder(title).public(), data = root.folder("Data");
    root.saysStudy({ title, stage: "Develop", folders: [data.id], code: { builtin: "teststudy" } });
    return { root, data, title, key: `drive:${root.id}` };
  };
  const [second, third, old] = ["Second lab", "Third lab", "Old lab"].map(lab), LINK = "https://www.dropbox.com/scl/fo/acme/b?rlkey=acmekey", unnamed = `dropbox:${LINK}`;
  const slide = third.data.holds(image.png("third.png"));
  const at = (path) => origin + path, bytes = (n) => new Uint8Array(n), sized = (n, headers = {}) => ({ bytes: bytes(n), headers: { ...headers, "content-length": String(n) } });
  const keptImage = (id, name, study) => ({ url: at("/web/drive-image/" + id), ...sized(2048, { "x-rauntruth-name": name, "x-rauntruth-study": study }) });
  const own = w.device().with(shots ? { deviceScaleFactor: 2 } : {}).withStandInWorker().listsStudies(third.root).keeps({
    "rauntruth-study-directory": JSON.stringify(Object.fromEntries([third, old].map((l) => [l.key, { title: l.title, stage: "Develop", code: "teststudy" }]))),
    [`${second.key}-mask-v1:slide.png`]: "[]", [`${third.key}-mask-v1:slide.png`]: "[]",
  }).keepsCached("rauntruth-images-v1", [keptImage("S1", "second.png", second.key), keptImage("O1", "old.png", old.key), keptImage("D1", "boxed.png", unnamed)])
    .keepsCached("third-party-v1", [...CORE, ...TEST_PACKAGES.map((n) => PYODIDE + LOCK.packages[n].file_name)].map((url) => ({ url, ...sized(1024, { "x-rauntruth-cached-at": String(Date.now()) }) })))
    // the site's own copy, a file of the page's and one of each of two studies' code
    .keepsCached("site-test", ["/web/study/shell.js", "/studies/teststudy/study.json", `/studies/${OTHER.id}/study.json`].map((u) => ({ url: at(u), ...sized(1024) })));
  await servesPython(own);
  const page = await own.visits(`/web/?study=${second.key}`, { until: "none" });
  await page.waitForFunction(() => document.querySelector("#title").textContent === "Second lab" && /^Ready|Python/.test(document.querySelector("#status").textContent));
  await page.evaluate(() => window.worldCached);
  await idle(page);
  await page.click("#user-menu summary"); await page.click("#manage-storage");
  await idle(page);
  for (const s of await page.$$("#storage-list .group > summary")) await s.click();
  const tab = () => page.evaluate(() => [...document.querySelectorAll("#storage-list .group")].map((g) => ({ id: g.dataset.group, title: g.querySelector(".title").textContent, mark: !!g.querySelector("summary .offline-mark"),
    makes: !!g.querySelector(".make-offline"), entries: [...g.querySelectorAll(".entry")].map((e) => [e.dataset.kind, e.dataset.name, e.querySelector(".what")?.textContent ?? ""]) })));
  let t = await tab();
  const of = (key) => t.find((g) => g.id === `study:${key}`), shared = () => t.find((g) => g.id === "shared");
  check(t.map((g) => g.title).join() === "Dropbox,Old lab,Second lab,Third lab,Shared", "a section for each root on the list and each other one something is kept of, by its name, none for the study the site ships its code under", t.map((g) => g.title));
  check(of(unnamed)?.entries.length === 1 && !(await page.evaluate(() => document.querySelector("#usage-dlg").textContent + [...document.querySelectorAll("#usage-dlg *")].map((e) => `${e.dataset.help ?? ""}${e.getAttribute("aria-label") ?? ""}`).join())).includes("acmekey"),
    "one whose name is known no more goes by its storage system's, its sharing link shown nowhere", of(unnamed));
  const packages = t.flatMap((g) => g.entries.filter(([kind, name]) => kind === "python" && name !== "Python itself").map(([, name]) => `${g.id} ${name}`));
  check(packages.sort().join() === TEST_PACKAGES.map((n) => `shared ${n.split("-")[0]}`).sort().join(), "the packages of the code the roots share are listed once each, as shared", packages);
  check(/used by .*Second lab.*Third lab/.test(shared().entries.find(([, n]) => n === OWN_PACKAGE)?.[2] ?? ""), "each saying whose it is", shared().entries);
  check(/^3 files/.test(shared().entries.find(([kind]) => kind === "site")?.[2] ?? "") && !t.some((g) => g.entries.some(([kind]) => kind === "code")), "every study's pages and code are counted with the site's own copy, which they are part of", shared().entries);
  const marks = () => [second, third, old].map((l) => of(l.key).mark).join();
  check(marks() === "true,false,true" && !of(unnamed).mark, "a root is available offline by its code's Python and an image of its own", t.map((g) => [g.title, g.mark]));
  check([second, third, old].every((l) => of(l.key).makes) && !of(unnamed).makes, "each whose code is known can be made so", t.map((g) => [g.title, g.makes]));
  // whether a study is available offline reads down one column: the mark where it is, the button that makes it so where it is not
  const column = await page.$$eval("#storage-list .group > summary", (ss) => ss.filter((s) => /^study:drive:/.test(s.parentElement.dataset.group)).map((s) => {
    const m = s.querySelector(".offline-mark"), r = (m ?? s.querySelector(".make-offline")).getBoundingClientRect();
    return { mark: !!m, inTitle: !!s.querySelector(".title .offline-mark"), middle: (r.left + r.right) / 2 };
  }));
  check(column.length === 3 && column.every((c) => !c.inTitle && Math.abs(c.middle - column[0].middle) <= 1), "each study's row has its mark or its button in one column at the right", column);
  if (shots) {
    for (const s of await page.$$("#storage-list .group[open] > summary")) await s.click();
    await page.locator("#usage-dlg").screenshot({ path: path.join(shots, "storage.png") });
  }

  // Clear cache of one root leaves what is kept of the others of its code
  page.once("dialog", (d) => d.accept());
  await page.click(`#storage-list .group[data-group="study:${second.key}"] .clear`);
  await idle(page);
  t = await tab();
  check(!of(second.key).entries.length && of(third.key).entries.map(([kind]) => kind).join() === "selections" && of(old.key).entries.map(([kind]) => kind).join() === "image" && shared().entries.some(([, n]) => n === OWN_PACKAGE),
    "a root's Clear cache deletes its own images and selections, and nothing of another root or of the code they share", t);

  // Make Available Offline of a root the site does not ship: its own folder's images, under its key
  await page.click(`#storage-list .group[data-group="study:${third.key}"] .make-offline`);
  await idle(page);
  const plan = await page.evaluate(() => ({ python: document.querySelector("#offline-python").textContent, images: [...document.querySelectorAll("#offline-files .file-row .name")].map((n) => n.textContent) }));
  check(plan.images.join() === "third.png" && /On this device/.test(plan.python), "Make Available Offline lists its own folder's images, and its code's Python as kept already", plan);
  await page.click("#offline-go");
  await idle(page);
  const said = await page.textContent("#offline-msg"), keptFor = await page.evaluate(async (id) => (await (await caches.open("rauntruth-images-v1")).match(new URL("drive-image/" + id, location.href).href))?.headers.get("x-rauntruth-study"), slide.id);
  check(/^Third lab is available offline/.test(said) && keptFor === third.key, "and keeps them under its key", { said, keptFor });
  await page.click("#offline-close");
  await idle(page);
  t = await tab();
  check(marks() === "false,true,true", "the marks follow: the one cleared has none, the one kept has one", t.map((g) => [g.title, g.mark]));
  await page.click("#usage-dlg button[value=close]");
  await page.click("#study-menu summary");
  await idle(page);
  const rows = await page.$$eval("#study-list a", (as) => as.filter((a) => a.dataset.id === "viewer" || a.dataset.id.includes(":")).map((a) => [a.dataset.id, !!a.querySelector(".offline-mark")]));
  check(JSON.stringify(rows) === JSON.stringify([["viewer", true], [second.key, false], [third.key, true]]), "and so do the switcher's", rows);
  await own.close();
}
