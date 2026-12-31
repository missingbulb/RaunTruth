// The saga of a study kept in Dropbox, in headless Chromium against the fakes of Google and Dropbox: a tagger signed in with Google
// opens it, connects their Dropbox in its window, opens an image, annotates it from nothing and hands the model in; their connection
// runs out and is given again in a click; they disconnect in the user menu, and the study asks for a connection again.
//   node web-tests/dropbox_study_saga_driver.mjs ANSWERS STUDIES IMAGE [SHOTS]
import fs from "node:fs";
import path from "node:path";
import { testWorld, check, mustHold, idle, until, look, expecting, shot, fromScratch, untilModeled, unfoldTo, pressDrive, unsettled } from "./world.mjs";

const [answers, studies, image, shots] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const ADA = "ada@acme.example", NAME = path.basename(image);

// the study's folder in Dropbox, its images in a data folder of its own, indexed as Study Setup indexes them
const root = w.dropbox.folder("Acme study").public().writableBy(ADA), data = root.folder("Data");
const scan = data.holds({ name: NAME, bytes: fs.readFileSync(image) });
w.dropbox.study("teststudy", root);
// any other study the site lists, in Google Drive
const OTHER = JSON.parse(fs.readFileSync(studies, "utf8")).map((s) => s.id).find((id) => !["teststudy", "viewer"].includes(id));
w.studyFolder(OTHER).public().readableBy(ADA).saysStudy({ stage: "Public" });
root.saysStudy({ stage: "Analyze", folders: [data.id] });
root.indexes([{ id: scan.id, name: NAME, folder: data.id, path: ["Data"], size: scan.bytes.length, sha: null, modified: null }]);

const dialog = (page) => look(page, () => (document.querySelector("#connect-dlg").open ? { title: $("#connect-title").textContent, go: $("#connect-store").textContent.trim(), aside: $("#connect-aside").textContent, failed: $("#connect-failed").hidden ? "" : $("#connect-failed").textContent } : null));
const asksToConnect = (page) => until(page, () => document.querySelector("#connect-dlg").open);

const ada = w.device().signedInAs(ADA).opensTabs();
const page = await ada.opens("teststudy", { until: "none" });
await asksToConnect(page);
const asked = await dialog(page);
check(asked.title === "Dropbox is not connected" && asked.go === "Connect Dropbox" && asked.aside === "Not now", "a study in Dropbox opened with none connected asks to connect it", JSON.stringify(asked));
mustHold(w.dropbox.calls().length === 0, "Dropbox is asked nothing before it is connected", JSON.stringify(w.dropbox.calls().map((c) => c.route)));
await shot(page, shots, "connect");

// the study in, once connected: its stage read from its file in Dropbox
const comesIn = async () => { await until(page, () => !document.querySelector("#connect-dlg").open && document.querySelector("#status")?.textContent.startsWith("Ready")); await idle(page); };
await page.click("#connect-store");
await comesIn();
const inside = await look(page, () => ({ stage: document.documentElement.dataset.stage, button: $("#load-remote").getAttribute("aria-label") }));
check(inside.stage === "Analyze", "once connected, the study comes in as its file in Dropbox says", JSON.stringify(inside));
check(/Dropbox/.test(inside.button) && !/Google/.test(inside.button), "the image button names Dropbox", inside.button);

await pressDrive(page);
await until(page, () => document.querySelector("#remote-dlg").open);
const row = `#remote-list .item[data-id="${scan.id}"]`;
await unfoldTo(page, row);
await shot(page, shots, "images");
await page.dblclick(row);
await page.waitForFunction((n) => st.fileName === n && /^Image loaded/.test($("#status").textContent), NAME);
check(true, "an image of the study opens from Dropbox");

await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
// the model handed in, through the dialog that says where it goes
const handsIn = async () => {
  await page.click("#gt-submit");
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
};
const said = async () => { await page.waitForFunction(() => /Updated|not updated/.test($("#gt-msg").textContent)); return page.textContent("#gt-msg"); };
const uploads = () => w.dropbox.calls().filter((c) => c.route === "files/upload" && c.status === 200 && /_model\.json$/.test(c.arg.path));
// the page over the study and its image, the user menu and the study switcher apart
const wrong = await look(page, () => [...document.querySelectorAll("body *")].filter((e) => e.checkVisibility() && !e.closest("#user-menu, #study-list"))
  .flatMap((e) => [...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent), e.getAttribute("aria-label") ?? "", e.dataset?.help ?? "",
    e.matches('use[href="#remote-logo"]') ? "Google Drive's logo" : ""]).filter((t) => /Google|\bDrive\b/.test(t)));
check(!wrong.length, "nothing on the study's page names Google or shows its logo", wrong);
check(!w.driveCalls().some((c) => c.id === scan.id || c.parent === data.id), "and Google is asked nothing of the image");
await handsIn();
const first = await said();
check(/^Updated/.test(first) && uploads().length === 1 && !/Drive|Google/.test(first), "the model handed in is saved beside its image in Dropbox", first + JSON.stringify(uploads().map((c) => c.arg)));
await page.click("#gt-close");
await idle(page);

// Dropbox's token runs out after about four hours
w.dropbox.tokenRunsOut();
await expecting(/401/, async () => { await pressDrive(page); await asksToConnect(page); });
const expired = await dialog(page);
check(expired.title === "Dropbox connection expired" && expired.go === "Reconnect Dropbox" && expired.aside === "Disconnect Dropbox", "a connection run out is asked for again", JSON.stringify(expired));
await shot(page, shots, "expired");
check(await look(page, () => ["teststudy"].every((id) => document.querySelector(`#study-list a[data-id="${id}"]`))), "with the connection run out, the switcher still lists the study");
// the page counts itself as waiting for the person until its new token is in, which the dialog closing says
await unsettled(page).click("#connect-store");
await until(page, () => !document.querySelector("#connect-dlg").open);
await idle(page);
await page.keyboard.press("Escape");
await until(page, () => !document.querySelector("#remote-dlg").open);

// both systems' studies in the switcher, and Drive's still there where Dropbox answers nothing
const listed = (page) => look(page, () => [...document.querySelectorAll("#study-list a[data-id]")].filter((a) => !a.hidden && !a.closest("[hidden]")).map((a) => a.dataset.id));
const both = await listed(page);
check(both.includes("teststudy") && both.includes(OTHER), "the switcher lists the studies of both systems", both);
w.dropbox.down();
await expecting(/dropbox|not (be )?read|ERR_|Failed/i, async () => {
  const away = await ada.opens(OTHER, { until: "title" });
  await idle(away);
  const left = await listed(away);
  check(left.includes(OTHER) && await look(away, () => !$("#connect-dlg").open && $("#title").textContent !== ""), "with Dropbox down, a study in Drive opens and is listed as before", left);
  await away.close();
}, { maybe: true });
w.dropbox.down(false);

// disconnected in the user menu, the study comes in anew and asks
await page.click("#user-menu summary");
await shot(page, shots, "menu");
check(await look(page, () => $("#store-disconnect").textContent.trim() + "|" + $("#store-disconnect").dataset.help) === `Disconnect Dropbox|Connected as ${ADA}`, "the user menu says whose Dropbox is connected");
await page.click("#store-disconnect");
await asksToConnect(page);
check((await dialog(page)).title === "Dropbox is not connected", "disconnected, the study asks to connect again");
await page.click("#connect-aside");
await until(page, () => !document.querySelector("#connect-dlg").open);
await idle(page);
await shot(page, shots, "aside");
const before = w.dropbox.calls().length;
await pressDrive(page);
await asksToConnect(page);
check(w.dropbox.calls().length === before, "put aside, it is asked again by the click that needs it, Dropbox asked nothing meanwhile");

await w.end();
