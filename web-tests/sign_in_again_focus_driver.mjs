// Drives the study's page (web/) in headless Chromium against the fakes of Google's sign-in and Drive, and checks
// req/shell/dialogs/focus-kept for the overlay of req/shell/account/sign-in-again: a page opened with the sign-in run out
// shows the overlay, its button's click renews the sign-in and closes it, and the keyboard lands on a control of the
// page, not its body; its Log Out, pressed with the keyboard on a device where no popup meets the page it reloads, leaves
// the keyboard on the avatar menu's button.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/sign_in_again_focus_driver.mjs
import { testWorld, check, orMissed, idle, look, until } from "./world.mjs";

const w = await testWorld();
w.site.withGoogle();
const ada = w.user("ada@acme.example").named("Ada Lovelace");

try {
  const page = await w.device().keepsStudyDirectory().signedInAs(ada, { tokenLeft: -60e3 }).opens("teststudy", { until: "title" });
  await page.waitForSelector("#sign-in-again-dlg[open]");
  await page.click("#sign-in-again");
  await page.waitForFunction(() => !$("#sign-in-again-dlg").open);
  await idle(page);
  const focus = () => look(page, () => { const f = document.activeElement; return !f || f === document.body ? "body" : f.closest("dialog") ? "in " + f.closest("dialog").id : f.id || f.localName; });
  const landed = await orMissed(page.waitForFunction(() => { const f = document.activeElement; return f && f !== document.body && !f.closest("dialog"); }));
  check(landed, "the overlay closed by its button's click leaves the keyboard on a control of the page, not its body", await focus());

  // Log Out reloads the page, which the welcome meets with no popup where going on anonymously was remembered
  const left = await w.device().welcomed("anonymous").keepsStudyDirectory().signedInAs(ada, { tokenLeft: -60e3 }).opens("teststudy", { until: "title" });
  await left.waitForSelector("#sign-in-again-dlg[open]");
  await idle(left);
  const began = await look(left, () => performance.timeOrigin);
  await left.focus("#sign-in-again-out");
  await left.keyboard.press("Enter");
  await until(left, (began) => performance.timeOrigin !== began && window.shellForTests && $("#status").textContent.startsWith("Ready"), began);
  await idle(left);
  const after = await look(left, () => ({ dialogs: [...document.querySelectorAll("dialog[open]")].map((d) => d.id), out: $("#sign-out").hidden,
    onAvatar: document.activeElement === $("#user-menu > summary"), at: document.activeElement.id || document.activeElement.localName, tip: !$("#tip").hidden }));
  check(after.out && !after.dialogs.length && after.onAvatar && !after.tip, "Log Out pressed on the overlay leaves the keyboard on the avatar menu's button, no help box over it", after);
} finally {
  await w.end();
}
