// The saga of a study kept in Dropbox, in headless Chromium against the fakes of Google and Dropbox: a tagger signed in with Google
// opens it, is told which sign-in it needs and signs in with Dropbox in its window, opens an image, annotates it from nothing and hands
// the model in; their token runs out and is given again in a click; they sign out, the study asks
// again, and signed in again they find their settings.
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

const dialog = (page) => look(page, () => (document.querySelector("#needs-dlg").open ? { title: $("#needs-title").textContent, go: $("#needs-sign-in").textContent.trim(), aside: $("#needs-aside").textContent, instead: $("#needs-instead").textContent, failed: $("#needs-failed").hidden ? "" : $("#needs-failed").textContent } : null));
const asksForDropbox = (page) => until(page, () => document.querySelector("#needs-dlg").open);

const ada = w.device().signedInAs(ADA).opensTabs();
const page = await ada.opens("teststudy", { until: "none" });
await asksForDropbox(page);
const asked = await dialog(page);
check(asked.title === "This study is in Dropbox" && asked.go === "Switch Account to Dropbox" && asked.aside === "Not now" && asked.instead.includes(ADA), "a study in Dropbox opened signed in with Google asks to switch to Dropbox, in its place", JSON.stringify(asked));
mustHold(w.dropbox.calls().length === 0, "Dropbox is asked nothing before that", JSON.stringify(w.dropbox.calls().map((c) => c.route)));
await shot(page, shots, "needs");

// the study in, once signed in: its stage read from its file in Dropbox
const comesIn = async () => { await until(page, () => !document.querySelector("#needs-dlg").open && document.querySelector("#status")?.textContent.startsWith("Ready")); await idle(page); };
// their Dropbox holds no settings yet, which Dropbox says as a refusal
await expecting(/409/, async () => {
  const before = await look(page, () => performance.timeOrigin);
  await page.click("#needs-sign-in");
  await until(page, (before) => performance.timeOrigin !== before && document.querySelector(".tip-bubble[data-tip=signed-in]"), before);
  check(await look(page, () => document.querySelector(".tip-bubble[data-tip=signed-in]").textContent) === `Signed in as ${ADA}`, "the study comes in afresh, and the page says who signed in");
  await comesIn();
});
const inside = await look(page, () => ({ stage: document.documentElement.dataset.stage, button: $("#load-remote").getAttribute("aria-label") }));
check(inside.stage === "Analyze", "signed in, the study comes in as its file in Dropbox says", JSON.stringify(inside));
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
const windows = w.dropbox.asked().length;
await expecting(/401/, async () => { await pressDrive(page); await until(page, () => document.querySelector("#remote-dlg").open); await idle(page); });
check(w.dropbox.asked().length === windows + 1 && await look(page, () => !document.querySelector("#sign-in-again-dlg").open), "a click that meets the run-out sign-in renews it by itself, Dropbox's window asked once", w.dropbox.asked().length - windows);
check(await look(page, () => ["teststudy"].every((id) => document.querySelector(`#study-list a[data-id="${id}"]`))), "and the switcher still lists the study");
await page.keyboard.press("Escape");
await until(page, () => !document.querySelector("#remote-dlg").open);

// the switcher lists the sign-in's own storage, and a Drive study opens by its address as for anyone, Dropbox answering or not
const listed = (page) => look(page, () => [...document.querySelectorAll("#study-list a[data-id]")].filter((a) => !a.hidden && !a.closest("[hidden]")).map((a) => a.dataset.id));
const mine = await listed(page);
check(mine.includes("teststudy") && !mine.includes(OTHER), "signed in with Dropbox, the switcher lists Dropbox's studies", mine);
w.dropbox.down();
await expecting(/dropbox|not (be )?read|ERR_|Failed/i, async () => {
  const away = await ada.opens(OTHER, { until: "title" });
  await idle(away);
  check(await look(away, () => !$("#needs-dlg").open && $("#title").textContent !== ""), "with Dropbox down, a public study in Drive opens");
  await away.close();
}, { maybe: true });
w.dropbox.down(false);

// opened again once it has run out, with no click behind it, the page asks for one
const back = await w.device().signedInWithDropboxAs(ADA, { tokenLeft: -1 }).opensTabs().opens("teststudy", { until: "none" });
await until(back, () => document.querySelector("#sign-in-again-dlg").open);
check(await look(back, () => !!document.querySelector('#sign-in-again-dlg .provider-logo path[fill="#0061ff"]')), "the overlay shows Dropbox's logo");
await shot(back, shots, "expired");
// the page counts itself as waiting for the person until its new token is in, which the dialog closing says
await unsettled(back).click("#sign-in-again");
await until(back, () => !document.querySelector("#sign-in-again-dlg").open && document.documentElement.dataset.stage === "Analyze");
await idle(back);
await back.close();

// signed out, the study comes in anew and asks
await page.click("#theme");
await idle(page);
const theme = () => look(page, () => document.documentElement.dataset.theme), chosen = await theme();
await page.click("#user-menu summary");
await shot(page, shots, "menu");
check(await look(page, () => $("#who-where").textContent) === ADA && (await page.textContent("#sign-in")).includes("Switch Account"), "the user menu says who is signed in, and offers to switch");
await page.click("#sign-out");
await asksForDropbox(page);
const out = await dialog(page);
check(out.title === "This study is in Dropbox" && out.go === "Sign in with Dropbox" && !out.instead, "signed out, the study asks again, in place of nobody", JSON.stringify(out));
await page.click("#needs-aside");
await until(page, () => !document.querySelector("#needs-dlg").open);
await idle(page);
await shot(page, shots, "aside");
const before = w.dropbox.calls().length;
await pressDrive(page);
await asksForDropbox(page);
check(w.dropbox.calls().length === before, "put aside, it is asked again by the click that needs it, Dropbox asked nothing meanwhile");

// signing in opens the study afresh, before their settings are read again
await page.click("#needs-sign-in");
await until(page, () => !document.querySelector("#needs-dlg").open && document.documentElement.dataset.stage === "Analyze");
await idle(page);
check(chosen === "dark" && await theme() === chosen, "signed in again, their settings are as they left them", await theme());
check(await look(page, () => document.activeElement?.matches("#user-menu > summary")), "and the keyboard is on their own menu, not lost with the page read afresh", await look(page, () => document.activeElement?.outerHTML.slice(0, 80)));

await w.end();
