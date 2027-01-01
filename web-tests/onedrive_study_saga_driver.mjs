// The saga of a study kept in OneDrive, in headless Chromium against the fakes of Google and Microsoft: a tagger signed in with Google opens
// it by its link, is told which sign-in it needs, meets an organization that must approve the site first, then signs in with Microsoft in its
// window, opens an image, annotates it from nothing and hands the model in; their token runs out and is had again with no window, until
// a day has passed, when one click asks for it.
//   node web-tests/onedrive_study_saga_driver.mjs ANSWERS STUDIES IMAGE [SHOTS]
import { isDeepStrictEqual as same } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { testWorld, check, mustHold, idle, until, look, expecting, shot, fromScratch, untilModeled, unfoldTo, pressDrive, unsettled } from "./world.mjs";

const [answers, studies, image, shots] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const ADA = "ada@acme.example", NAME = path.basename(image);

// the study's folder in its manager's OneDrive, its images in a data folder of its own, indexed as Study Setup indexes them
const root = w.oneDrive.folder("Acme study", { owner: "manager@acme.example" }).public().writableBy(ADA), data = root.folder("Data");
const scan = data.holds({ name: NAME, bytes: fs.readFileSync(image) });
w.oneDrive.study("teststudy", root);
root.saysStudy({ stage: "Analyze", folders: [data.id] });
root.indexes([{ id: scan.id, name: NAME, folder: data.id, path: ["Data"], size: scan.bytes.length, sha: null, modified: null }]);

const dialog = (page) => look(page, () => ({ title: $("#needs-title").textContent, go: $("#needs-sign-in").textContent.trim(), instead: $("#needs-instead").textContent, failed: $("#needs-failed").hidden ? "" : $("#needs-failed").textContent }));
// the requests of what was done, a batch as one: the settings file's and the sign-in's apart
const requests = () => w.oneDrive.calls().filter((c) => !c.batched && c.kind !== "token" && !/approot/.test(c.route));

const ada = w.device().signedInAs(ADA).opensTabs();
const page = await ada.opens("teststudy", { until: "none" });
await until(page, () => document.querySelector("#needs-dlg").open);
const asked = await dialog(page);
check(asked.title === "This study is in OneDrive" && asked.go === "Switch Account to Microsoft" && asked.instead.includes(ADA), "a study in OneDrive opened signed in with Google asks to switch to Microsoft, in its place", JSON.stringify(asked));
mustHold(w.oneDrive.calls().length === 0, "Microsoft is asked nothing before that", JSON.stringify(w.oneDrive.calls().map((c) => c.route)));
await shot(page, shots, "needs");

w.oneDrive.answers("approval");
await page.click("#needs-sign-in");
await until(page, () => !document.querySelector("#needs-failed").hidden);
const guide = (page, at) => look(page, (at) => { const a = document.querySelector(`${at} a`); return a && { to: new URL(a.href).pathname, tab: a.target }; }, at);
check(/organization/.test((await dialog(page)).failed) && same(await guide(page, "#needs-failed"), { to: "/microsoft-approval", tab: "_blank" }),
  "someone whose organization must approve the site first is told so, with the page to send its administrator", { said: (await dialog(page)).failed, link: await guide(page, "#needs-failed") });
await shot(page, shots, "approval");
w.oneDrive.answers("grant");

// the study in, once signed in: its stage read from its file in OneDrive
// their OneDrive holds no settings yet, which Microsoft says as a refusal
await expecting(/404/, async () => {
  const before = await look(page, () => performance.timeOrigin);
  await page.click("#needs-sign-in");
  await until(page, (before) => performance.timeOrigin !== before && document.querySelector(".tip-bubble[data-tip=signed-in]"), before);
  check(await look(page, () => document.querySelector(".tip-bubble[data-tip=signed-in]").textContent) === `Signed in as ${ADA}`, "the study comes in afresh, and the page says who signed in");
  await shot(page, shots, "signed-in");
  await until(page, () => !document.querySelector("#needs-dlg").open && document.querySelector("#status")?.textContent.startsWith("Ready"));
  await idle(page);
});
const inside = await look(page, () => ({ stage: document.documentElement.dataset.stage, button: $("#load-remote").getAttribute("aria-label"), who: $("#who-where").textContent }));
check(inside.stage === "Analyze" && inside.who === ADA && /OneDrive/.test(inside.button), "signed in, the study comes in as its file in OneDrive says", JSON.stringify(inside));
const opening = requests().length;
check(opening <= 6, `it opens in ${opening} requests`, JSON.stringify(requests().map((c) => c.route)));
check(w.oneDrive.calls().some((c) => /approot:\/rauntruth-settings\.json:\/content$/.test(c.route) && c.status === 201), "their settings go to one file in their own OneDrive");
await page.click("#sb-log");
await page.click('#log-dlg [role=tab][data-tab="timeline"]');
const told = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent).filter((l) => /rauntruth-settings/.test(l)));
check(told.length > 0 && told.every((l) => /OneDrive: /.test(l)), "and the log says so", told);
await page.click("#log-close");

await pressDrive(page);
await until(page, () => document.querySelector("#remote-dlg").open);
const row = `#remote-list .item[data-id="${scan.id}"]`;
await unfoldTo(page, row);
await shot(page, shots, "images");
await page.dblclick(row);
await page.waitForFunction((n) => st.fileName === n && /^Image loaded/.test($("#status").textContent), NAME);
check(true, "an image of the study opens from OneDrive");

await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
const wrong = await look(page, () => [...document.querySelectorAll("body *")].filter((e) => e.checkVisibility() && !e.closest("#user-menu, #study-list"))
  .flatMap((e) => [...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent), e.getAttribute("aria-label") ?? "", e.dataset?.help ?? ""]).filter((t) => /Google|\bDrive\b|Dropbox/.test(t)));
check(!wrong.length, "nothing on the study's page names another storage", wrong);
await page.click("#gt-submit");
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
await page.click("#gt-send");
await page.waitForFunction(() => /Updated|not updated/.test($("#gt-msg").textContent));
const uploads = w.oneDrive.calls().filter((c) => c.method === "PUT" && /_model\.json/.test(c.route));
check(/^Updated/.test(await page.textContent("#gt-msg")) && uploads.length === 1 && uploads[0].status === 201, "the model handed in is saved beside its image in OneDrive", JSON.stringify(uploads));
await page.click("#gt-close");
await idle(page);

// Microsoft's token runs out after about an hour
w.oneDrive.tokenRunsOut();
const windows = w.oneDrive.asked().length, given = () => w.oneDrive.calls().filter((c) => c.kind === "token").length, tokens = given();
await expecting(/401/, async () => { await pressDrive(page); await until(page, () => document.querySelector("#remote-dlg").open); await idle(page); });
check(given() === tokens + 1 && w.oneDrive.asked().length === windows && await look(page, () => !document.querySelector("#sign-in-again-dlg").open), "a click that meets the run-out token has another, with no window and nothing asked", given() - tokens);
await page.keyboard.press("Escape");
await until(page, () => !document.querySelector("#remote-dlg").open);

// opened again once it has run out: another is had with no click, until a day is over
const later = await w.device().signedInWithMicrosoftAs(ADA, { tokenLeft: -1 }).opensTabs().opens("teststudy", { until: "none" });
await until(later, () => document.documentElement.dataset.stage === "Analyze");
await idle(later);
check(await look(later, () => !document.querySelector("#sign-in-again-dlg").open) && w.oneDrive.asked().length === windows && given() === tokens + 2, "opened with it run out, the page has another by itself and asks nobody", given() - tokens);
await later.close();
const next = await w.device().signedInWithMicrosoftAs(ADA, { tokenLeft: -1, dayLeft: -1 }).opensTabs().opens("teststudy", { until: "none" });
await until(next, () => document.querySelector("#sign-in-again-dlg").open);
await shot(next, shots, "expired");
await unsettled(next).click("#sign-in-again");
await until(next, () => !document.querySelector("#sign-in-again-dlg").open && document.documentElement.dataset.stage === "Analyze");
await idle(next);
check(w.oneDrive.asked().length === windows + 1 && w.oneDrive.asked().at(-1).login_hint === ADA, "a day later, one click asks Microsoft's window for the same person");
// Microsoft ends it before the page expected, as when the person changes their password
w.oneDrive.dayRunsOut();
await expecting(/40[01]|renewed no sign-in/, async () => { await pressDrive(next); await until(next, () => document.querySelector("#sign-in-again-dlg").open); });
check(true, "ended early, the page asks for the click");
await unsettled(next).click("#sign-in-again");
await until(next, () => !document.querySelector("#sign-in-again-dlg").open && document.querySelector("#remote-dlg").open);
await idle(next);

// the same refusal, met on switching account from the avatar's menu
w.oneDrive.answers("approval");
await next.keyboard.press("Escape");
await next.click("#user-menu summary");
await next.click("#sign-in");
await next.click("#sign-in-microsoft");
await until(next, () => !document.querySelector("#sign-in-failed").hidden);
check(/organization/.test(await next.textContent("#sign-in-failed")) && (await guide(next, "#sign-in-failed"))?.to === "/microsoft-approval", "switching account says it too, with the same page", await next.textContent("#sign-in-failed"));

// the administrator, back from Microsoft's approval
await w.device().visits("/connected?admin_consent=True&tenant=acme", { in: next, until: "none" });
check(/is approved for your organization/.test(await next.textContent("body")), "an administrator who approved the site is told it is done", await next.textContent("body"));

await w.end();
