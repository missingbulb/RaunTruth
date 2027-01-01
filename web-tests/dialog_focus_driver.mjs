// Drives the page (web/) in headless Chromium, with a worker that never answers, and checks
// req/shell/dialogs/focus-returns: when a dialog or menu closes (Close, Cancel, Esc, a choice) keyboard focus is back
// on the control that opened it, or, where that control went, on the one that leads back to it; and
// req/shell/dialogs/menu-left: a menu the keyboard leaves closes.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/dialog_focus_driver.mjs
// How it works: past a person's clicks and keys, the test changes the page itself where its own changes are the
// subject: it redraws, hides and disables the control with the keyboard on it, standing in for a list drawn again or a
// stage's buttons while it is written, opens each dialog bare with showModal(), fills a list after its dialog opened,
// and notes with a listener of its own which element an Escape clicked.
import { testWorld, mustHold, expecting, frames, look, act, until, orMissed } from "./world.mjs";

const w = await testWorld({ serves: { "/web/version_history.json": "[]" } });
w.site.withGoogle();

const page = await w.device().with({ reducedMotion: "reduce" }).visits("/web/index.html", { until: "none" });
await page.waitForFunction(() => $("#sb-version").textContent);

// what holds the keyboard: the element's id, or its menu's when it is a summary
const focus = () => look(page, () => { const a = document.activeElement; return a === document.body ? "body" : a.id || (a.localName === "summary" ? a.parentElement.id + " summary" : a.localName); });
const settle = () => frames(page);

// ---- a dialog opened from a menu item: its close lands on the menu's summary, which the menu closing hid the item from ----
for (const [item, dlg, close, what] of [
  ["#open-settings", "#settings-dlg", () => page.click("#settings-cancel"), "Settings closed by Cancel"],
  ["#open-settings", "#settings-dlg", () => page.keyboard.press("Escape"), "Settings closed by Esc"],
  ["#manage-storage", "#usage-dlg", () => page.keyboard.press("Escape"), "Manage storage closed by Esc"],
]) {
  await page.click("#user-menu summary");
  await page.click(item);
  await mustHold(await look(page, (d) => document.querySelector(d).open, dlg), `${what}: the item opens its dialog`);
  await close();
  await mustHold(await look(page, (d) => !document.querySelector(d).open, dlg), `${what}: the dialog shuts`);
  await settle();
  const f = await focus();
  await mustHold(f === "user-menu summary", `${what}: the avatar menu's button has the keyboard`, f);
}

// ---- a dialog opened from a button that stays ----
await page.focus("#sb-version");
await page.keyboard.press("Enter");
await mustHold(await look(page, () => $("#history-dlg").open), "Enter on the version opens Version history");
await page.keyboard.press("Escape");
await settle();
{ const f = await focus(); await mustHold(f === "sb-version", "Version history closed by Esc: the button that opened it has the keyboard", f); }

// ---- a menu closed by Esc ----
await page.focus("#user-menu summary");
await page.keyboard.press("Enter");
await mustHold(await look(page, () => $("#user-menu").open), "Enter on the avatar opens its menu");
await page.focus("#open-settings");
await page.keyboard.press("Escape");
await mustHold(await look(page, () => !$("#user-menu").open), "Esc closes the menu");
await settle();
{ const f = await focus(); await mustHold(f === "user-menu summary", "the avatar menu closed by Esc: its button has the keyboard", f); }

// ---- req/shell/dialogs/menu-left: a menu the keyboard leaves closes, and Esc closes one from anywhere ----
const menuOpen = () => look(page, () => $("#user-menu").open);
await page.focus("#user-menu summary");
await page.keyboard.press("Enter");
{ let inside = 0;
  for (let k = 0; k < 20 && await look(page, () => $("#user-menu").contains(document.activeElement)); k++) { inside += await menuOpen() ? 1 : 0; await page.keyboard.press("Tab"); }
  const f = await focus();
  await mustHold(inside > 2, "Tab through the avatar's menu leaves it open while the keyboard is in it", inside);
  await mustHold(!(await menuOpen()), "Tab out of the avatar's menu closes it", f);
  await mustHold(f === "theme", "and the keyboard is on the control after it, not taken back", f); }
// a menu opened with the keyboard elsewhere, as Safari's click on its button, which gives the button no keyboard, leaves it
await act(page, () => { document.activeElement.blur(); $("#user-menu").open = true; });
await page.keyboard.press("Escape");
await mustHold(!(await menuOpen()), "Esc closes an open menu the keyboard is not in");
await settle();
{ const f = await focus(); await mustHold(f === "user-menu summary", "and its button has the keyboard", f); }

// ---- req/shell/dialogs/focus-kept: the control with the keyboard redrawn, hidden or disabled ----
// a redraw stands in as the test's own: the control replaced by a copy of itself, as a list that draws itself again does
const kept = async (want) => !!(await orMissed(until(page, (w) => { const a = document.activeElement; return a !== document.body && (!w || a.id === w); }, want)));
await page.focus("#sb-version");
await expecting(/rebuilt the same/, async () => {
  await page.evaluate(() => { const b = $("#sb-version"); b.replaceWith(b.cloneNode(true)); });
  await settle();
});
await mustHold(await kept("sb-version"), "a control redrawn with the keyboard on it: its redrawn copy has the keyboard", await focus());

await page.focus("#sb-version");
await page.evaluate(() => { $("#sb-version").style.display = "none"; });
await settle();
{ const ok = await kept(), f = await focus(), inBar = await look(page, () => !!document.activeElement.closest("#statusbar"));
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
await mustHold(await look(page, () => $("#settings-dlg").open), "Settings opens");
await page.focus("#settings-cancel");
await page.evaluate(() => { $("#settings-cancel").disabled = true; });
await settle();
{ const ok = await kept(), inside = await look(page, () => $("#settings-dlg").contains(document.activeElement));
  await mustHold(ok && inside, "a control of an open dialog disabled with the keyboard on it: another of the dialog's has it", await focus()); }
await page.evaluate(() => { $("#settings-cancel").disabled = false; });
await page.keyboard.press("Escape");
await mustHold(await look(page, () => !$("#settings-dlg").open), "Esc closes Settings");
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
await act(page, () => document.activeElement.blur());
await settle();
{ const f = await focus(); await mustHold(f === "body", "the keyboard let go by a control still there stays on the page", f); }

// ---- req/shell/dialogs/first-focus: each dialog names where the keyboard starts and what Escape runs ----
// the start the owner chose for each dialog shown with nothing filled in; a list still empty starts on the cancel
const CHOSEN = {
  "/web/index.html": { "settings-dlg": "#settings-save", "history-dlg": "button[value=close]", "flicker-dlg": "button[value=close]",
    "memory-dlg": "button[value=ok]", "report-dlg": "#report-go", "guide-dlg": "#guide-go", "welcome-dlg": "#welcome-google", "sign-in-dlg": "#sign-in-google",
    "sign-in-again-dlg": "#sign-in-again", "gt-dlg": "#gt-send", "log-dlg": "#log-close", "remote-dlg": "button[value=close]",
    "batch-run-dlg": "#batch-run-close", "request-dlg": "#request-name", "usage-dlg": "[role=tab][data-tab=storage]" },
  "/web/setup.html": { "stage-change-dlg": "#stage-change-go", "tag-dlg": "#tag-dlg-text", "guide-dlg": "#guide-go",
    "welcome-dlg": "#welcome-google", "sign-in-dlg": "#sign-in-google" },
};
const shown = (p, id) => look(p, (id) => { const d = document.getElementById(id), a = document.activeElement;
  const s = d.dataset.starts && d.querySelector(d.dataset.starts), c = d.dataset.cancel && d.dataset.cancel !== "none" && d.querySelector(d.dataset.cancel);
  return { starts: d.dataset.starts, cancel: d.dataset.cancel, named: !!s && (d.dataset.cancel === "none" || !!c),
    inStart: !!s && s.contains(a), onCancel: !!c && a === c, at: a === document.body ? "body" : a.id || a.outerHTML.slice(0, 60) }; }, id);
for (const at of Object.keys(CHOSEN)) {
  const p = await w.device().with({ reducedMotion: "reduce" }).visits(at, { until: "none" });
  await p.waitForFunction(() => document.querySelectorAll("dialog").length > 0);
  for (const id of await look(p, () => [...document.querySelectorAll("dialog")].map((d) => d.id))) {
    const named = await shown(p, id);
    await mustHold(named.named, `${at} #${id} names where the keyboard starts and its cancel`, named);
    if (!named.named) continue;
    await act(p, (id) => document.getElementById(id).showModal(), id);
    await frames(p);
    const s = await shown(p, id), chosen = CHOSEN[at][id];
    const right = chosen ? await look(p, ([id, sel]) => document.activeElement === document.getElementById(id).querySelector(sel), [id, chosen]) : s.inStart || s.onCancel;
    await mustHold(right, `${at} #${id} opens with the keyboard on ${chosen || "its start, else its cancel"}`, s);
    await p.evaluate(() => { window.clickedOn = null; document.addEventListener("click", (e) => { window.clickedOn = e.target; }, { capture: true, once: true }); });
    await p.keyboard.press("Escape");
    await frames(p);
    const after = await look(p, (id) => { const d = document.getElementById(id), c = d.dataset.cancel !== "none" && d.querySelector(d.dataset.cancel);
      return { open: d.open, clicked: !!c && !!window.clickedOn && c.contains(window.clickedOn) }; }, id);
    // (what the cancel then does is its dialog's own, wired as it opens the way the page opens it, not shown bare here)
    await mustHold(named.cancel === "none" ? after.open : after.clicked,
      `${at} #${id}: Escape ${named.cancel === "none" ? "leaves it open" : `runs its cancel, ${named.cancel}`}`, after);
    await act(p, (id) => { const d = document.getElementById(id); if (d.open) d.close(); }, id);
  }
  await p.close();
}
// a dialog opened over another starts where its own markup says, with no help box over it
{
  const p = await w.device().with({ reducedMotion: "reduce" }).visits("/web/index.html", { until: "none" });
  await p.waitForFunction(() => document.querySelectorAll("dialog").length > 0);
  await act(p, () => $("#welcome-dlg").showModal());
  await frames(p);
  await act(p, () => { $("#guide-steps").innerHTML = '<li><button type="button" class="help" data-help="A step explained">?</button></li>'; $("#guide-dlg").showModal(); });
  await frames(p);
  const at = await look(p, () => ({ id: document.activeElement.id, tip: !$("#tip").hidden }));
  await mustHold(at.id === "guide-go" && !at.tip, "a dialog opened over another starts on its own primary action, no tip shown", at);
  await p.close();
}
// a dialog closed when the button that opened it has turned itself off: the nearest control to that button has the keyboard
{
  const p = await w.device().with({ reducedMotion: "reduce" }).visits("/web/index.html", { until: "none" });
  await p.waitForFunction(() => $("#sb-version").textContent);
  await p.focus("#sb-version");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => $("#history-dlg").open);
  await act(p, () => { $("#sb-version").disabled = true; });
  await p.focus("#history-dlg button[value=close]");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => !$("#history-dlg").open);
  await frames(p);
  const at = await look(p, () => ({ in: !!document.activeElement.closest("#statusbar"), id: document.activeElement.id }));
  await mustHold(at.in, "a dialog closed with its opener turned off: the keyboard goes to the opener's nearest neighbour", at);
  await p.close();
}
// a list that fills after its dialog opened: the keyboard waits on the cancel, then goes to the list's first item
{
  const p = await w.device().with({ reducedMotion: "reduce" }).visits("/web/index.html", { until: "none" });
  await p.waitForFunction(() => document.querySelectorAll("dialog").length > 0);
  await act(p, () => $("#batch-run-dlg").showModal());
  await frames(p);
  await p.evaluate(() => { const l = document.createElement("label"); l.innerHTML = '<input type="checkbox" id="came-first"> one'; $("#batch-run-list").append(l); });
  const moved = !!(await orMissed(until(p, () => document.activeElement.id === "came-first")));
  await mustHold(moved, "Batch run's list filled after it opened: its first item has the keyboard", await look(p, () => document.activeElement.id));
  await p.close();
}

// every dialog of both pages wears the page's own frame, a hairline and round corners, none the browser's
for (const [at, atLeast] of [["/web/index.html", 11], ["/web/setup.html", 6]]) {
  const p = await w.device().visits(at, { until: "none" });
  await p.waitForFunction(() => document.querySelectorAll("dialog").length > 0 && [...document.querySelectorAll("link[rel=stylesheet]")].every((l) => l.sheet));
  const looks = await look(p, () => [...document.querySelectorAll("dialog")].map((d) => { const c = getComputedStyle(d); return [d.id, c.borderTopWidth, parseFloat(c.borderTopLeftRadius)]; }));
  const odd = looks.filter(([, width, radius]) => width !== "1px" || !(radius > 0));
  await mustHold(looks.length >= atLeast && !odd.length, `the ${looks.length} dialogs of ${at} have the page's frame`, odd);
}
await w.end();
