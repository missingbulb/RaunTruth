// Drives the page (web/) in headless Chromium, with a worker that never answers, and checks
// req/shell/dialogs/focus-returns: when a dialog or menu closes (Close, Cancel, Esc, a choice) keyboard focus is back
// on the control that opened it, or, where that control went, on the one that leads back to it.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/dialog_focus_driver.mjs
import { pw, launch, mustHold, expecting } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { frames } from "./page_frames.mjs";
import { world } from "./world.mjs";
import { orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";

const { origin, server } = await serveSite({
  "/web/worker.js": "",
  "/web/version_history.json": "[]",
});

const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

const page = await w.device().with({ reducedMotion: "reduce" }).visits("/web/index.html", { until: "none" });
await page.waitForFunction(() => $("#sb-version").textContent);

// what holds the keyboard: the element's id, or its menu's when it is a summary
const focus = () => page.evaluate(() => { const a = document.activeElement; return a === document.body ? "body" : a.id || (a.localName === "summary" ? a.parentElement.id + " summary" : a.localName); });
const settle = () => frames(page);

// ---- a dialog opened from a menu item: its close lands on the menu's summary, which the menu closing hid the item from ----
for (const [item, dlg, close, what] of [
  ["#open-settings", "#settings-dlg", () => page.click("#settings-cancel"), "Settings closed by Cancel"],
  ["#open-settings", "#settings-dlg", () => page.keyboard.press("Escape"), "Settings closed by Esc"],
  ["#manage-storage", "#usage-dlg", () => page.keyboard.press("Escape"), "Manage storage closed by Esc"],
]) {
  await page.click("#user-menu summary");
  await page.click(item);
  await mustHold(await page.evaluate((d) => document.querySelector(d).open, dlg), `${what}: the item opens its dialog`);
  await close();
  await mustHold(await page.evaluate((d) => !document.querySelector(d).open, dlg), `${what}: the dialog shuts`);
  await settle();
  const f = await focus();
  await mustHold(f === "user-menu summary", `${what}: the avatar menu's button has the keyboard`, f);
}

// ---- a dialog opened from a button that stays ----
await page.focus("#sb-version");
await page.keyboard.press("Enter");
await mustHold(await page.evaluate(() => $("#history-dlg").open), "Enter on the version opens Version history");
await page.keyboard.press("Escape");
await settle();
{ const f = await focus(); await mustHold(f === "sb-version", "Version history closed by Esc: the button that opened it has the keyboard", f); }

// ---- a menu closed by Esc ----
await page.focus("#user-menu summary");
await page.keyboard.press("Enter");
await mustHold(await page.evaluate(() => $("#user-menu").open), "Enter on the avatar opens its menu");
await page.focus("#open-settings");
await page.keyboard.press("Escape");
await mustHold(await page.evaluate(() => !$("#user-menu").open), "Esc closes the menu");
await settle();
{ const f = await focus(); await mustHold(f === "user-menu summary", "the avatar menu closed by Esc: its button has the keyboard", f); }

// ---- req/shell/dialogs/focus-kept: the control with the keyboard redrawn, hidden or disabled ----
// a redraw stands in as the test's own: the control replaced by a copy of itself, as a list that draws itself again does
const kept = async (want) => !!(await orMissed(page.waitForFunction((w) => { const a = document.activeElement; return a !== document.body && (!w || a.id === w); }, want, { timeout: STEP })));
await page.focus("#sb-version");
await expecting(/rebuilt the same/, async () => {
  await page.evaluate(() => { const b = $("#sb-version"); b.replaceWith(b.cloneNode(true)); });
  await settle();
});
await mustHold(await kept("sb-version"), "a control redrawn with the keyboard on it: its redrawn copy has the keyboard", await focus());

await page.focus("#sb-version");
await page.evaluate(() => { $("#sb-version").style.display = "none"; });
await settle();
{ const ok = await kept(), f = await focus(), inBar = await page.evaluate(() => !!document.activeElement.closest("#statusbar"));
  await mustHold(ok && inBar, "a control hidden with the keyboard on it: the next control of its bar has the keyboard", f); }
await page.evaluate(() => { $("#sb-version").style.display = ""; });

await page.focus("#sb-version");
await page.evaluate(() => { $("#sb-version").disabled = true; });
await settle();
await mustHold(await kept(), "a control disabled with the keyboard on it: the keyboard stays on the page", await focus());
await page.evaluate(() => { $("#sb-version").disabled = false; });

// disabled only while the page is busy, as a stage's buttons are while it is written: the keyboard waits for it
await page.focus("#sb-version");
await page.evaluate(() => { $("#sb-version").disabled = true; });
await settle();
await page.evaluate(() => { $("#sb-version").disabled = false; });
await settle();
{ const f = await focus(); await mustHold(f === "sb-version", "a control disabled for a moment: the keyboard is back on it once it is enabled again", f); }

// in an open dialog, the control with the keyboard disabled: the next control of the dialog, never one the dialog holds off
await page.click("#user-menu summary");
await page.click("#open-settings");
await mustHold(await page.evaluate(() => $("#settings-dlg").open), "Settings opens");
await page.focus("#settings-cancel");
await page.evaluate(() => { $("#settings-cancel").disabled = true; });
await settle();
{ const ok = await kept(), inside = await page.evaluate(() => $("#settings-dlg").contains(document.activeElement));
  await mustHold(ok && inside, "a control of an open dialog disabled with the keyboard on it: another of the dialog's has it", await focus()); }
await page.evaluate(() => { $("#settings-cancel").disabled = false; });
await page.keyboard.press("Escape");
await mustHold(await page.evaluate(() => !$("#settings-dlg").open), "Esc closes Settings");
await settle();

// the contrast: a click on nothing that takes the keyboard leaves it on the body, and a later redraw does not take it back
await page.focus("#sb-version");
await page.mouse.click(700, 450);
await expecting(/rebuilt the same/, async () => {
  await page.evaluate(() => { const b = $("#sb-version"); b.replaceWith(b.cloneNode(true)); });
  await settle();
});
{ const f = await focus(); await mustHold(f === "body", "a click on nothing, then a redraw: the keyboard stays where the click left it", f); }

// and a control that lets the keyboard go while it is still there and usable leaves it on the page itself
await page.focus("#sb-version");
await page.evaluate(() => document.activeElement.blur());
await settle();
{ const f = await focus(); await mustHold(f === "body", "the keyboard let go by a control still there stays on the page", f); }

// every dialog of both pages wears the page's own frame, a hairline and round corners, none the browser's
for (const [at, atLeast] of [["/web/index.html", 11], ["/web/setup.html", 6]]) {
  const p = await w.device().visits(at, { until: "none" });
  await p.waitForFunction(() => document.querySelectorAll("dialog").length > 0 && [...document.querySelectorAll("link[rel=stylesheet]")].every((l) => l.sheet));
  const looks = await p.evaluate(() => [...document.querySelectorAll("dialog")].map((d) => { const c = getComputedStyle(d); return [d.id, c.borderTopWidth, parseFloat(c.borderTopLeftRadius)]; }));
  const odd = looks.filter(([, width, radius]) => width !== "1px" || !(radius > 0));
  await mustHold(looks.length >= atLeast && !odd.length, `the ${looks.length} dialogs of ${at} have the page's frame`, odd);
}
await done(0);
