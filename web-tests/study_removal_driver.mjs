// A study taken off the person's list in the switcher (req/shell/study/own-list), in headless Chromium against the fakes of Google
// and Drive: the × of its row asks first and opens nothing, a refusal changes nothing, and the study removed leaves the list here, in
// the account's settings file and on a device that still listed it; one on show stays on show, without its row, until opened again.
// How it works: a mark left on each row before the removal tells the rows left as they were from rows drawn anew.
//   node web-tests/study_removal_driver.mjs [SHOTS]
import { testWorld, check, mustHold, idle, unsettled, look, until, keptOn, seemsOnline, act, shot } from "./world.mjs";

const [shots] = process.argv.slice(2);
const w = await testWorld();
w.site.withGoogle();
const ada = w.user("ada@acme.example").named("Ada");
const [OTHER, THIRD] = w.studiesOnDrive().filter((id) => id !== "teststudy"), LISTED = "rauntruth-studies";
for (const id of ["teststudy", OTHER, THIRD]) w.studyFolder(id).readableBy(ada);
w.studies.listed("teststudy", { title: "TestStudy", stage: "Develop", root: `https://drive.google.com/drive/folders/${w.studyFolder("teststudy").id}`, icon: "web/icon.svg" });

const rows = (page) => look(page, () => [...document.querySelectorAll("#study-list a")].map((a) => a.dataset.id).sort());
const has = (list, ...ids) => JSON.stringify(list) === JSON.stringify([...ids].sort());
const x = (id) => `#study-list div:has(> a[data-id="${id}"]) > button`;
const asks = (page) => look(page, () => { const d = document.querySelector("#unlist-dlg"); return d?.open ? d.innerText.replace(/\s+/g, " ").trim() : null; });
const entry = async (page, id) => JSON.parse((await keptOn(page)).local[LISTED] ?? "{}")[id];
const saved = (id) => JSON.parse(ada.settingsSaved()?.[LISTED] ?? "{}")[id];
const focused = (page) => look(page, () => document.activeElement.matches("#study-list button") && document.activeElement.parentElement.querySelector("a").dataset.id);

// ---------- asked first, then gone, here and in the account's file ----------
const listing = (...studies) => w.device().signedInAs(ada).listsStudies(...studies);
// a second device of theirs, its list from before the removal
const second = listing("teststudy", OTHER, THIRD);
{
  const page = await listing("teststudy", OTHER, THIRD).opens("teststudy");
  await page.click("#study-menu > summary");
  const each = await look(page, () => Object.fromEntries([...document.querySelectorAll("#study-list a")].map((a) => { const b = a.parentElement.querySelector("button"); return [a.dataset.id, b && [b.dataset.help, b.ariaLabel]]; })));
  check(Object.entries(each).every(([id, b]) => (id === "viewer" ? b === null : b[0] === "Remove from my list" && b[1] === b[0])) && Object.keys(each).length === 4,
    "every study's row has its ×, the Image Viewer's none", each);
  await page.hover(x(OTHER));
  await until(page, () => !document.querySelector("#tip").hidden);
  await shot(page, shots, "removal_hovered", "#study-menu .pop");

  const name = await page.textContent(`#study-list a[data-id="${OTHER}"] .name`), before = ada.settingsSaved();
  await page.click(x(OTHER));
  check(await asks(page) === `Remove ${name} from your list? Nothing in its folder changes, and opening its address puts it back. Remove Cancel`, "its × asks first, naming it", await asks(page));
  await page.keyboard.press("Escape");
  await idle(page);
  check(await asks(page) === null && has(await rows(page), "teststudy", OTHER, THIRD, "viewer") && !(await entry(page, OTHER)).gone && JSON.stringify(ada.settingsSaved()) === JSON.stringify(before), "Escape changes nothing");
  check(await focused(page) === OTHER && await look(page, () => document.querySelector("#study-menu").open), "and leaves the keyboard on the ×, the list open", await focused(page));
  await page.click(x(OTHER));
  await page.click("#unlist-dlg-cancel");
  await idle(page);
  check(has(await rows(page), "teststudy", OTHER, THIRD, "viewer") && await look(page, () => document.querySelector("#study-menu").open), "nor does Cancel", await rows(page));

  await act(page, () => { for (const a of document.querySelectorAll("#study-list a")) a.sameRow = true; });
  await page.focus(x(OTHER));
  await page.keyboard.press("Enter");
  await until(page, () => document.querySelector("#unlist-dlg").open);
  await page.keyboard.press("Enter");
  await idle(page);
  check(has(await rows(page), "teststudy", THIRD, "viewer") && await look(page, () => [...document.querySelectorAll("#study-list a")].every((a) => a.sameRow)), "Remove, by the keys alone, takes its row away, the others left as they are", await rows(page));
  check(page.url().endsWith("/teststudy") && await look(page, () => document.querySelector("#study-menu").open), "the study on show and the list stay", page.url());
  check(["teststudy", THIRD].includes(await focused(page)), "and the keyboard is on another row's ×", await focused(page));
  mustHold((await entry(page, OTHER))?.gone && saved(OTHER)?.gone, "the removal is kept here and saved to the account", [await entry(page, OTHER), saved(OTHER)]);
  await shot(page, shots, "removal_after", "#study-menu .pop");
}
// ---------- another device of theirs, which still listed it ----------
{
  const page = await second.opens();
  check(has(await rows(page), "teststudy", THIRD, "viewer"), "a second device that still listed the study lists it no more", await rows(page));
  check((await entry(page, OTHER))?.gone && saved(OTHER)?.gone, "nor does it put it back in the account", [await entry(page, OTHER), saved(OTHER)]);
}
// ---------- the study on show ----------
{
  const device = listing("teststudy", THIRD), page = await device.opens("teststudy");
  await page.click("#study-menu > summary");
  await page.click(x("teststudy"));
  await page.click("#unlist-dlg-go");
  await idle(page);
  check(has(await rows(page), THIRD, "viewer") && page.url().endsWith("/teststudy") && await page.textContent("#title") === "TestStudy", "the study on show, removed, leaves the list and stays on show", [await rows(page), page.url()]);
  // another device opened one meanwhile, which the next sync brings
  ada.listsStudies(OTHER);
  await seemsOnline(page, false);
  await seemsOnline(page, true);
  await until(page, (id) => !!document.querySelector(`#study-list a[data-id="${id}"]`), OTHER);
  await idle(page);
  check(has(await rows(page), OTHER, THIRD, "viewer") && (await entry(page, "teststudy")).gone, "a sync of the list does not put it back", await rows(page));
  const again = await device.opens("teststudy");
  check((await rows(again)).includes("teststudy") && !saved("teststudy").gone, "opening its address again does, in the account too", await rows(again));
}
// ---------- signed out, by touch; then signed in with the study still on show ----------
{
  w.studyFolder("teststudy").public();
  const page = await w.device().with({ hasTouch: true }).listsStudies("teststudy").opens("teststudy"), writes = w.driveWrites().length;
  await page.tap("#study-menu > summary");
  await page.tap(x("teststudy"));
  check(!!(await asks(page)), "a tap on the × asks too");
  await page.tap("#unlist-dlg-go");
  await idle(page);
  check(has(await rows(page), "viewer") && (await entry(page, "teststudy")).gone && w.driveWrites().length === writes, "signed out, the removal is this computer's alone", await rows(page));
  const cy = w.user("cy@acme.example").named("Cy").listsStudies(THIRD);
  w.studyFolder(THIRD).readableBy(cy);
  await page.tap("#user-menu > summary");
  await page.tap("#sign-in");
  await page.tap("#sign-in-google");
  await unsettled(page).tap("#guide-go");
  // none of this computer's settings is theirs
  await until(page, () => document.querySelector("#whose-dlg").open);
  await page.tap("#whose-go");
  await until(page, (id) => !!document.querySelector(`#study-list a[data-id="${id}"]`), THIRD);
  await idle(page);
  check(!(await rows(page)).includes("teststudy") && !(LISTED in cy.settingsSaved() && "teststudy" in JSON.parse(cy.settingsSaved()[LISTED])) && page.url().endsWith("/teststudy"), "and signing in with it still on show adds it to no list", await rows(page));
}
// ---------- a study whose name was never read, its key a sharing link that opens it ----------
{
  const root = w.dropbox.folder("Box lab").public();
  root.saysStudy({ title: "Box lab", stage: "Develop", code: { builtin: "teststudy" } });
  const page = await w.device().listsStudies(root).opens();
  await page.click("#study-menu > summary");
  const named = await look(page, () => [...document.querySelectorAll("#study-list a")].filter((a) => a.dataset.id !== "viewer").map((a) => a.querySelector(".name").textContent));
  check(JSON.stringify(named) === '["Dropbox"]', "a study of no name known goes by its storage system's, never its key", named);
  await page.click("#study-list button");
  const said = await asks(page);
  check(said?.startsWith("Remove Dropbox from your list?"), "in the question too", said);
}
// ---------- Study Setup's switcher ----------
{
  const page = await listing("teststudy", THIRD).opensSetup("teststudy");
  await page.click("#study-menu > summary");
  await page.click(x(THIRD));
  await page.click("#unlist-dlg-go");
  await idle(page);
  check(!(await rows(page)).includes(THIRD) && saved(THIRD)?.gone, "Study Setup's switcher removes one the same way", [await rows(page), saved(THIRD)]);
}
await w.end();
