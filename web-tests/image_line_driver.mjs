// Drives the page (web/) in headless Chromium against a stand-in Drive API and a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py). Checks req/shell/load/from: the Image Viewer opens from this computer and from
// Drive, its recent files from the computer reopened through the browser's reference to them (a stand-in file picker
// handing over a file of the browser's own private storage), and its Drive dialog takes a pasted link; TestStudy and
// every other listed study open from Google Drive alone, with no way to the computer, their dialog
// listing the study's index with no link to paste (req/shell/drive/dialog). Then req/shell/load/selector on the
// teststudy: the Image box's top line, a selector of the images opened lately, newest first, each with how long ago,
// the first selected; Drive's button at the line's right, and Unload between them once an image is open. Then the
// dialog's offline: it lists from the index kept here, greying what cannot open, marks the images kept here online, and
// reads the index again when opened online. Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it
// cannot run.
//   node web-tests/image_line_driver.mjs ANSWERS STUDIES [SHOTS]
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ENGINE, BLOBS_READ_OFFLINE } from "./engine.mjs";
import { until, orMissed, idle } from "./page_until.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { filePicker } from "./fakes/file_picker.mjs";
import { image } from "./images.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, studies, shots] = process.argv.slice(2);
// the studies the build lists other than the Image Viewer, each opening from Google Drive alone
const LISTED = JSON.parse(fs.readFileSync(studies, "utf8")).filter((m) => m.id !== "viewer");
const ELSEWHERE = LISTED.find((m) => m.id !== "teststudy").id;
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const PNG = image.png("picked.png").bytes;

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": STAND_IN,
  "/web/vendor/wheels.json": "[]",
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});

const browser = await launch(pw), w = world(browser, origin);
// TestStudy's Drive root, its index holding kept.png, opened 30 minutes ago and kept on this device; far.png, opened 6 days
// ago and not kept; never.png, never opened; and a subfolder the dialog never lists. Another folder elsewhere, empty;
// calls(): the page's lists and downloads since the test cleared them
const { drive } = w;
const slides = w.folder("Slides").public(), ROOT = slides.id;
w.studies.rootedAt("teststudy", slides);
slides.folder("Sub");
w.folder("Other").public();
const FILES = ["kept.png", "far.png", "never.png"].map((name, k) => slides.holds(image.png(name, { seed: k + 1 }), { createdTime: "2026-10-01T10:00:00Z" }));
const KEPT = `#remote-list .item[data-id="${FILES[0].id}"]`;
const entry = (f) => ({ id: f.id, name: f.name, folder: ROOT, path: ["Slides"], size: f.bytes.length, sha: null, modified: null });
slides.indexes(FILES.map(entry));
const HOUR = 3600000, NOW = Date.now();
const RECENT = [
  { id: FILES[0].id, name: "kept.png", path: [], study: "teststudy", at: NOW - HOUR / 2 },
  { id: "linethree00000000001", name: "three.png", path: ["Old", "slides from the spring imaging round, second microscope, every channel and every z-step kept"], study: "teststudy", at: NOW - 3 * HOUR - 60000 },
  { id: FILES[1].id, name: "far.png", path: [], study: "teststudy", at: NOW - 6 * 24 * HOUR - 60000 },
  { id: "lineundated000000001", name: "undated.png", path: [], study: "teststudy" },
  { id: "lineelsewhere0000001", name: "elsewhere.png", path: [], study: ELSEWHERE, at: NOW },
];
let callsFrom = 0;
// a device of its own remembering the folder's link and the images opened lately
const device = w.visitorWithLink(slides).kept().keeps({ "rauntruth-drive-recent": JSON.stringify(RECENT) }), ctx = await device.context();
const calls = () => drive.calls.slice(callsFrom).filter((c) => !c.batched).map((c) => c.kind).filter((k) => k === "list" || k === "download");
// the browser's own file picker hands over picked.png
filePicker(ctx).picks("picked.png", PNG);
const page = await device.opens();
const shot = async (name, sel) => { if (shots) await page.locator(sel).screenshot({ path: path.join(shots, name + ".png") }); };
const shown = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
const box = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const mounted = (id) => page.waitForFunction((t) => window.$ && $("#title").textContent === t, id);
// the selector's rows: name, where, age, whether greyed, selected and marked kept
const rows = () => page.$$eval("#image-menu .recent", (bs) => bs.map((b) => ({ name: b.querySelector(".name").textContent, where: b.querySelector(".where")?.textContent,
  age: b.querySelector(".age")?.textContent || "", grey: b.disabled, selected: b.getAttribute("aria-selected") === "true", kept: !!b.querySelector(".offline-mark") })));
// the dialog's rows: name, age, whether greyed and marked kept
const listed = () => page.$$eval("#remote-list .item", (bs) => bs.map((b) => ({ name: b.querySelector(".name").textContent, age: b.querySelector(".age")?.textContent || "",
  grey: b.disabled, kept: !!b.querySelector(".offline-mark"), fresh: b.querySelector(".new")?.dataset.help ?? null, meta: b.querySelector(".meta")?.textContent || "" })));

try {
  // ---- req/shell/load/from: the Image Viewer opens from this computer and from Drive ----
  await mounted("Image Viewer");
  check(await shown("#image-menu") && (await shown("#load-main")) && (await shown("#load-remote")) && !(await shown("#load-menu")),
    "the Image Viewer offers the image selector, the computer's button and Drive's button");
  check(await page.$("#load-main svg.computer-logo"), "the computer's button bears a computer");
  const [vPick, vLocal, vDrive] = [await box("#image-menu"), await box("#load-main"), await box("#load-remote")];
  check(vLocal.x > vPick.x + vPick.w - 1 && vDrive.x > vLocal.x + vLocal.w - 1, "the computer's button, then Drive's, at the selector's right", { vPick, vLocal, vDrive });
  if (await page.evaluate(() => typeof window.showOpenFilePicker === "function")) {
    await page.click("#load-main");
    await page.waitForFunction(() => document.querySelector("#status").textContent === "Image loaded.");
    check(await page.evaluate(() => st.fileName === "picked.png") && filePicker(ctx).shown === 1, "the computer's button opens the image the browser's own picker hands over");
    await page.click("#unload");
    check(await page.evaluate(() => !window.st.img), "Unload lets the image go");
    await page.click("#image-pick");
    const v = await rows();
    check(v.length === 1 && v[0].name === "picked.png" && v[0].where === "This computer" && v[0].age === "<1h", "its recent files list the file from this computer, saying so", v);
    check(await page.$("#image-menu .recent svg.computer-logo"), "beside a computer");
    await shot("viewer_line", "#left");
    await page.click("#image-menu .recent");
    await page.waitForFunction(() => document.querySelector("#status").textContent === "Image loaded." && st.fileName === "picked.png");
    check(filePicker(ctx).shown === 1, "chosen there, the file opens again with no picker shown");
    await page.click("#image-pick"); await page.hover("#image-menu .recent"); await page.click("#image-menu .recent .forget");
    const refs = () => page.evaluate(() => new Promise((ok) => { const q = indexedDB.open("rauntruth-file-handles-v1"); q.onsuccess = () => { const g = q.result.transaction("files").objectStore("files").count(); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; }));
    await idle(page);
    check(!(await rows()).length && (await page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-local-recent")).length)) === 0 && (await refs()) === 0,
      "its × takes the file from this computer off the list, the browser's reference to it let go");
    await page.keyboard.press("Escape");
  } else {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#load-main")]);
    await chooser.setFiles({ name: "picked.png", mimeType: "image/png", buffer: PNG });
    await page.waitForFunction(() => document.querySelector("#status").textContent === "Image loaded." && st.fileName === "picked.png");
    check(true, `with no picker that keeps a reference to the file, as in this ${ENGINE}, the computer's button opens the file chooser`);
    check(!(await rows()).some((r) => r.where === "This computer"), "and the file is not among the recent ones, which could not open it again");
  }
  await page.click("#load-remote");
  await page.waitForSelector("#viewer-link");
  check(await page.evaluate(() => $("#remote-dlg").open) && await shown("#viewer-link") && (await shown("#viewer-go")), "the Image Viewer's Drive dialog takes a pasted link");
  await page.click("#remote-dlg button[value=close]");
  await page.click("#user-menu summary"); await page.click("#open-settings");
  check(await page.evaluate(() => $("#settings-dlg").open && !!$("#settings-dlg [name=rauntruth-theme]")) && !(await page.$("#settings-dlg [name=nor-load-source]")), "where Load reads from is no setting");
  await page.keyboard.press("Escape");

  // ---- TestStudy, and the real studies, open from Google Drive alone ----
  if (LISTED.length < 3) throw new Error(`the build lists ${LISTED.length} studies besides the Image Viewer: the walk is not looking at them`);
  for (const { id, title } of LISTED) {
    await device.visits("/web/" + id, { in: page, until: "none" });
    await mounted(title);
    check(!(await shown("#load-main")) && !(await shown("#load-menu")) && (await shown("#image-menu")) && (await shown("#load-remote")),
      `${title} offers the image selector and Drive's button, and no Load from the computer`);
  }
  check(!(await page.$$eval("#image-menu .recent .where", (ws) => ws.some((w) => w.textContent === "This computer"))), "a file from the computer is listed in the Image Viewer alone");

  // ---- req/shell/drive/dialog: a study's dialog lists its index, with no link to paste ----
  await page.click("#load-remote");
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 3);
  check(await page.evaluate(() => $("#remote-dlg").open && !document.querySelector("#remote-list .item.folder")) && !(await page.$("#viewer-link")), "a study's Drive dialog lists its index's three, with no link to paste and no folder");
  await page.click("#remote-dlg button[value=close]");

  // ---- req/shell/load/selector ----
  check(await page.evaluate(() => document.querySelector("#status").textContent.startsWith("Ready")), "the dialog closed, the page is Ready");
  const line = await page.evaluate(() => {
    const box = $("#image-box"), first = [...box.children].find((e) => e.matches(":not(.sec-head)") && e.getClientRects().length);
    return { first: first?.id, beforeDetails: !!(first.compareDocumentPosition($("#file-box")) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  check(line.first === "load" && line.beforeDetails, "the selector's line is the Image box's top line, above the details", line);
  check(/Recently Opened/.test(await page.textContent("#image-pick")), "before an image, the selector is titled Recently Opened");
  check(!(await shown("#unload")), "with no Unload yet");
  check(await page.evaluate(() => $("#image-pick").classList.contains("primary")), "the selector shines until an image is open");
  check(await page.$("#load-remote svg.remote-logo"), "Drive's button bears Drive's logo");
  const [pick, driveButton, lineBefore] = [await box("#image-menu"), await box("#load-remote"), await box("#load")];
  check(driveButton.x > pick.x + pick.w - 1 && Math.abs(driveButton.y + driveButton.h / 2 - (pick.y + pick.h / 2)) < 4, "Drive's button stands at the selector's right, on its line", { pick, driveButton });
  await page.click("#image-pick");
  let r = await rows();
  check(r.map((x) => x.name).join() === "kept.png,three.png,far.png,undated.png", "the selector lists the study's images opened lately, newest first", r);
  check(r.map((x) => x.age).join() === "<1h,3h,6d,", "each says how long since it was opened, none for one opened before that was kept", r.map((x) => x.age));
  check(r[0].selected && r.slice(1).every((x) => !x.selected), "the last opened is selected");
  check(r.every((x) => !x.kept), "listed from another device, an image not kept here carries no offline mark", r);
  check(r[1].where.includes("Old"), "each says where it is in Drive", r[1]);
  check(r[1].where.startsWith("Data / ") && !r[1].where.includes("Google Drive"), "from the Data folder, Drive itself being the row's logo", r[1]);
  // the list may run wider than the selector, for long names, up to a cap; past it a long name is cut short
  const span = await page.evaluate(() => {
    const pop = $("#image-menu > .pop").getBoundingClientRect(), pick = $("#image-pick").getBoundingClientRect(), long = document.querySelectorAll("#recent .where")[1];
    return { pop: pop.width, pick: pick.width, left: pop.left - pick.left, cut: long.scrollWidth > long.clientWidth, inside: pop.right <= document.documentElement.clientWidth };
  });
  check(span.pop > span.pick && span.pop <= 480 && Math.abs(span.left) < 1 && span.cut && span.inside,
    "the list runs wider than the selector, from its left edge, for a long place, up to 480px, past which the place is cut short", span);
  // the row under the mouse is marked whole, apart from the selected one, as Drive's own lists do
  const look = () => page.$$eval("#image-menu .recent", (bs) => bs.map((b) => ({ bg: getComputedStyle(b).backgroundColor, name: getComputedStyle(b.querySelector(".name")).color })));
  const calm = await look();
  await page.hover("#image-menu .recent:nth-child(3)");
  const hovered = await look();
  check(hovered[2].bg !== calm[2].bg && hovered[2].bg !== calm[0].bg && hovered[2].name === calm[2].name,
    "the row under the mouse has its own background, not the selected row's, and its name keeps its colour", { calm, hovered });
  await shot("selector", "#layout");
  // a row's ×, at its right edge, takes it off the list, as a browser's own suggestions do; the list stays open
  await page.hover("#image-menu .recent:nth-child(2)");
  const forget = await page.$eval("#image-menu .recent:nth-child(2)", (b) => {
    const x = b.lastElementChild, r = (e) => e.getBoundingClientRect();
    return { last: x?.classList.contains("forget"), right: x && r(x).right >= r(b.querySelector(".age")).right, tip: x?.dataset.help, shown: x && getComputedStyle(x).visibility };
  });
  check(forget.last && forget.right && forget.tip === "Remove from this list" && forget.shown === "visible", "the row under the mouse shows its ×, at its right edge", forget);
  await page.click("#image-menu .recent:nth-child(2) .forget");
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-drive-recent")).map((x) => x.name).join());
  check((await rows()).map((x) => x.name).join() === "kept.png,far.png,undated.png" && (await page.evaluate(() => $("#image-menu").open && !window.st.img)),
    "its × takes three.png off the list, opening nothing, the list still open", await rows());
  check((await kept()) === "kept.png,far.png,undated.png,elsewhere.png", "and off the recents kept, another study's left as they were", await kept());
  // Delete, as a browser's Shift+Delete, takes the focused row off, the focus moving to the row before when it was the last
  await page.focus("#image-menu .recent:nth-child(3)");
  await page.keyboard.press("Delete");
  check((await rows()).map((x) => x.name).join() === "kept.png,far.png" && (await page.evaluate(() => document.activeElement.querySelector(".name")?.textContent)) === "far.png",
    "Delete takes the focused row off, the focus going to its neighbour", await rows());
  check((await kept()) === "kept.png,far.png,elsewhere.png", "and off the recents kept", await kept());
  await page.keyboard.press("Escape");

  // a first open, from the dialog, downloads and keeps kept.png
  await page.click("#load-remote");
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 3);
  check(await page.evaluate(() => $("#remote-dlg").open), "the Drive dialog lists the index's three");
  let d = await listed();
  check(d.find((x) => x.name === "kept.png").age === "within the hour" && d.find((x) => x.name === "far.png").age === "6 days ago" && !d.find((x) => x.name === "never.png").age,
    "the Drive dialog says how long since each image was opened, nothing for one never opened", d);
  check(d.every((x) => !x.kept), "online, nothing kept yet carries the mark", d);
  // req/shell/drive/dialog: no date added to Drive on a row; a folder listed for the first time marks nothing new
  check(d.every((x) => x.fresh === null && !/2026/.test(x.meta)), "a row shows no date, and marks no image new", d);
  await page.dblclick(KEPT);
  check(await page.evaluate(() => document.querySelector("#status").textContent === "Image loaded."), "the image opens from the dialog");
  await until(page, async () => (await (await caches.open("rauntruth-images-v1")).keys()).length === 1);
  // the box folds once the image is open, a step coming after Load: a click opens it again
  await page.click("#image-box.folded");
  check(await page.evaluate(() => !$("#image-box").classList.contains("folded") && $("#unload").getClientRects().length > 0) && /kept\.png/.test(await page.textContent("#image-pick")), "once open, the selector names the image");
  check(await shown("#unload"), "and Unload shows");
  const [p2, d2, l2] = [await box("#image-menu"), await box("#load-remote"), await box("#load")];
  check(await page.evaluate(() => $("#unload").parentElement.matches("#image-box > .sec-head") && $("#unload").textContent.trim() === "Unload image"), "as a link on the box's header");
  check(p2.w === pick.w && d2.x === driveButton.x && d2.w === driveButton.w && l2.w === lineBefore.w && l2.h === lineBefore.h, "the selector's line keeps its controls where they were before the image", { pick, p2, driveButton, d2 });
  check(await page.evaluate(() => $("#file-name").textContent.trim() === "Image Properties..."), "the details below are titled Image Properties...");
  await shot("loaded", "#image-box");
  await page.click("#unload");
  check(await page.evaluate(() => !window.st.img && /Recently Opened/.test($("#image-pick").textContent)), "Unload clears the image");

  // ---- the dialog offline (req/shell/drive/dialog) ----
  await page.click("#load-remote");
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 3);
  await until(page, (s) => document.querySelector(s), KEPT + " .offline-mark");
  d = await listed();
  check(d.find((x) => x.name === "kept.png").kept && !d.find((x) => x.name === "far.png").kept, "online, the image kept here carries the mark, the others nothing", d);
  const colour = await page.evaluate(() => getComputedStyle(document.querySelector("#remote-list .offline-mark")).color.match(/\d+/g).map(Number));
  check(colour[1] > colour[0] + 40 && colour[1] > colour[2] + 40, "the mark is green", colour);
  // the nor-finder pack's row-indicators-edges, req/shell/drive/dialog: the size, which every image shows, at the row's right
  // edge with the mark beside it; when it was opened on the line below, both right of the name
  const order = await page.$eval(KEPT, (b) => {
    const r = (sel) => b.querySelector(sel).getBoundingClientRect(), row = b.getBoundingClientRect();
    return { edge: row.right - r(".meta").right < 16, beside: r(".offline-mark").right <= r(".meta").left + 1 && r(".offline-mark").bottom > r(".meta").top && r(".offline-mark").top < r(".meta").bottom,
      below: r(".age").top >= r(".meta").bottom - 1, right: [".age", ".offline-mark"].every((sel) => r(sel).left >= r(".name").right - 1),
      tip: b.querySelector(".offline-mark").dataset.help };
  });
  check(order.edge && order.beside && order.below && order.right, "a row's size sits at its edge with the mark beside it, when it was opened on the line below", order);
  check(order.tip === "Available for offline", "the mark carries a tiny tooltip", order);
  check(await page.evaluate((id) => !!JSON.parse(localStorage.getItem("rauntruth-study-index") || "{}")[id], ROOT), "the study's index is kept on this device");
  await page.click("#remote-dlg button[value=close]");
  // req/shell/offline/mark: the selector lists what every device opened, so it marks the image kept on this one
  await page.click("#image-pick");
  await orMissed(until(page, () => document.querySelector("#image-menu .recent .offline-mark"), null, { timeout: STEP }));
  r = await rows();
  check(r.find((x) => x.name === "kept.png").kept && r.filter((x) => x.name !== "kept.png").every((x) => !x.kept), "the selector marks the image kept here, the others nothing", r);
  const sel = await page.$eval('#image-menu .recent[data-id] .offline-mark', (m) => {
    const b = m.closest(".recent"), r = (e) => e.getBoundingClientRect();
    return { tip: m.dataset.help, inward: r(m).right <= r(b.querySelector(".age")).left + 1 && r(m).left >= r(b.querySelector(".what")).right - 1 };
  });
  check(sel.tip === "Available for offline" && sel.inward, "the same mark, between the image's name and its age", sel);
  await shot("selector_kept", "#left");
  await page.keyboard.press("Escape");

  await ctx.setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await page.click("#image-pick");
  await orMissed(until(page, () => document.querySelectorAll("#image-menu .recent:disabled").length > 0, null, { timeout: STEP }));
  r = await rows();
  check(r.find((x) => x.name === "kept.png").grey === false && r.filter((x) => x.name !== "kept.png").every((x) => x.grey), "offline, the selector greys the images not kept here", r);
  await page.keyboard.press("Escape");
  await page.click("#load-remote");
  d = await listed();
  check(await page.evaluate(() => $("#remote-dlg").open) && d.map((x) => x.name).join() === "far.png,kept.png,never.png", "offline, the dialog lists the index as last read", d.map((x) => x.name));
  check(!d.find((x) => x.name === "kept.png").grey && ["far.png", "never.png"].every((n) => d.find((x) => x.name === n).grey),
    "the image kept here opens, the others are greyed", d);
  await shot("offline_dialog", "#remote-dlg");
  callsFrom = drive.calls.length;
  if (BLOBS_READ_OFFLINE) {
    await page.dblclick(KEPT);
    check(await page.evaluate(() => document.querySelector("#status").textContent === "Image loaded.") && calls().length === 0, "and opens from this device", calls());
  } else {
    console.log(`not checked in this ${ENGINE}: the image kept here opening offline, a blob its offline refuses the page`);
    await page.click("#remote-dlg button[value=close]");
  }

  // online again: the index is read again, an image indexed since listed
  await ctx.setOffline(false);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
  const added = slides.holds(image.png("new.png", { seed: 4 }));
  slides.alsoIndexes([entry(added)]);
  callsFrom = drive.calls.length;
  if (BLOBS_READ_OFFLINE) await page.click("#image-box.folded");
  await page.click("#load-remote");
  await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 4, null, { timeout: STEP }));
  check(await page.evaluate(() => document.querySelectorAll("#remote-list .item").length === 4) && calls().includes("download") && !calls().includes("list"), "online, opening the dialog reads the index again, listing no folder", calls());
  check(await page.evaluate((id) => JSON.parse(localStorage.getItem("rauntruth-study-index") || "{}")[id]?.index?.images?.some((f) => f.name === "new.png"), ROOT), "and keeps what it says now in place of the old one");
  await page.click("#remote-dlg button[value=close]");

  // ---- req/shell/load/selector: a row's × once the list was drawn again over its rows ----
  // a device that opened the study's three images lately: one × draws the list again, the next × takes its row off and the
  // focus goes to the row that takes its place
  {
    const again = await w.visitorWithLink(slides).openedLately("teststudy", [FILES[0], NOW - HOUR], [FILES[1], NOW - 2 * HOUR], [FILES[2], NOW - 3 * HOUR]).opens("teststudy");
    await again.waitForFunction(() => window.$ && $("#title").textContent === "TestStudy");
    await again.click("#image-pick");
    for (let k = 0; k < 2; k++) { await again.hover("#image-menu .recent:nth-child(1)"); await again.click("#image-menu .recent:nth-child(1) .forget"); }
    const left = await again.evaluate(() => ({ rows: [...document.querySelectorAll("#image-menu .recent .name")].map((n) => n.textContent).join(),
      focus: document.activeElement.closest(".recent")?.querySelector(".name")?.textContent ?? document.activeElement.id }));
    check(left.rows === "never.png" && left.focus === "never.png", "the list drawn again, a row's × takes it off, the focus going to the row that takes its place", left);
    await again.context().close();
  }
} finally {
  await device.close(); await browser.close(); server.close();
}
