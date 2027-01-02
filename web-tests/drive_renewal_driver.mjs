// Drives the Image Viewer in headless Chromium, signed in, against the fakes of Google's sign-in and of a Drive
// holding one private folder only the user's token reaches. Checks req/shell/drive/renewal: with the token run out, a
// click that reads Drive renews it once, silently, and the read goes on with the new token, as do two reads of one
// click; a click in the token's last ten minutes renews it while the read goes on at once; a click with a fresh token asks nothing; a read with no
// click behind it opens nothing and waits for the user to sign back in (req/shell/account/sign-in-again), as does one
// whose click Google's window answered with no token, Google's window opening where Google's script places it
// (Chromium alone reports where a page asked a window to open). And req/shell/account/flicker: after a renewal, "Why
// the flicker?" slides open in the status bar
// and shut three seconds later, opens its dialog when clicked, and stops coming back once its box is ticked.
// The control clicked is one the test adds, reading Drive the way any of the page's controls does: the renewal
// belongs to the read, not to a list of controls.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_renewal_driver.mjs
// How it works: the read is made by a control the test adds to each page before its scripts run, which calls the
// page's own Drive module in its click, so the renewal is tested of a read and not of one control; a read with no click
// behind it is started in the page and waits out the browser's 5 s user activation. Google's sign-in fake is set by
// hand to answer with a renewed token, only after a read, or by closing; its requests and Drive's are read raw; the
// page's clock is installed and run on to the token's end; and Chromium's DevTools say where Google's window opens.
import { testWorld, expecting, check, image, ran, played, until, orMissed } from "./world.mjs";
import { ENGINE } from "./engine.mjs";
import { LOAD } from "./deadlines.mjs";

const OLD = "old-token", NEW = "renewed-token";
const w = await testWorld();
w.site.withGoogle();
let failed = false;

// the sign-in fake's window answers with the renewed token; the Drive fake holds the private folder, which only the
// user's token reads
const { drive, google } = w;
const tester = w.user("tester@example.com").named("Tester");
const own = w.folder("Private folder").sharedWithUserAlone(), PRIVATE = own.id;
own.holds(image.bytes("private.png", 10));
google.nextToken = NEW;
// Google's window answering only once the page's read of Drive has come back, for a renewal while the read goes on
const answerAfterRead = () => {
  const back = drive.next((c) => c.kind === "list" && c.parent === PRIVATE);
  google.answerAfter = () => back;
};

// a signed-in page whose token lasts `left` ms more (negative: ran out that long ago, while the page was open, the page's
// clock moved on past it: a page opened with it run out asks at once, req/shell/account/sign-in-again); reads(): the
// bearer of each read of the private folder; asked(): what Google's window was asked since it opened
const OPENED = 50 * 60e3;
async function session(left, { clock = left < 0 } = {}) {
  const device = w.device().signedInAs(tester, { tokenLeft: left < 0 ? OPENED : left, token: OLD }).recordsMotions(), ctx = await device.context();
  if (clock) await ctx.clock.install();
  const calls = drive.calls.length, asks = google.asked.length;
  const listings = () => drive.calls.slice(calls).filter((c) => c.kind === "list" && c.parent === PRIVATE);
  const reads = () => listings().map((c) => c.token);
  const asked = () => google.asked.slice(asks);
  await ctx.addInitScript((folder) => {
    // a control of the test's own that reads Drive in its click, as the page's own Drive controls do
    addEventListener("DOMContentLoaded", () => {
      const b = Object.assign(document.createElement("button"), { id: "test-read", textContent: "read" });
      b.style.cssText = "position:fixed;left:0;bottom:0;z-index:99999";
      // the module in before any click: the page does not count its loading as work, so a click would end with nothing read
      const drive = import(location.origin + "/web/storage/systems/drive.js");
      drive.then(() => { b.dataset.ready = ""; });
      // data-reads: how many reads the click makes at once, each of its own ending
      b.onclick = () => drive.then(({ drive: remote }) => Promise.all([".png", ".tif"].slice(0, Number(b.dataset.reads || 1)).map((end) => remote.list(folder, end).orThrow())))
        .then((ls) => (b.dataset.got = ls.flat().map((f) => f.name).join()), (e) => (b.dataset.got = "error: " + e.message));
      document.body.append(b);
    });
  }, PRIVATE);
  const page = await device.opens("viewer", { until: "title" });
  await page.waitForSelector("#test-read[data-ready]");
  if (left < 0) await page.clock.fastForward(OPENED - left);
  page.asked = asked;
  return { device, ctx, page, reads, listings };
}
// the windows the page asks the browser to open from now on, as Chromium reports them ({windowName, windowFeatures}),
// or null in another engine, which does not
async function windows(page) {
  if (ENGINE !== "chromium") return null;
  const cdp = await page.context().newCDPSession(page), seen = [];
  await cdp.send("Page.enable");
  cdp.on("Page.windowOpen", (e) => seen.push(e));
  return seen;
}
// a window's place and size, as asked, and the screen the page is on
const placed = (win) => Object.fromEntries(win.windowFeatures.map((f) => f.split("=")).filter(([, v]) => v !== undefined).map(([k, v]) => [k, Number(v)]));
const onScreen = (page) => page.evaluate(() => ({ width: screen.width, height: screen.height }));
const flickerOpen = (page) => page.evaluate(() => $("#why-flicker").classList.contains("open") && !$("#why-flicker").inert && !$("#why-flicker").hidden);

// what the test's control read once clicked, and what Google's window was asked meanwhile
async function click(page) {
  await page.evaluate(() => { delete $("#test-read").dataset.got; });
  await page.click("#test-read");
  const got = await page.evaluate(() => $("#test-read").dataset.got);
  return { got, asked: page.asked() };
}

{
  const { ctx, page, reads, listings } = await session(-3600e3);
  const opens = await windows(page), slid = await played(page);
  const { got, asked } = await click(page);
  check(got === "private.png", "with the token run out, one click on a control that reads Drive reads it", got);
  // req/shell/drive/credentials, of the page's own sign-in
  check(listings().length === 1 && listings()[0].key === null, "as the user alone, never with the site's API key", listings().map((c) => c.key));
  check(asked.length === 1 && asked[0].prompt === "" && asked[0].login_hint === "tester@example.com", "and asks Google once, silently, for the same user", asked);
  check(reads().length === 1 && reads()[0] === NEW, "and the read carries the renewed token", reads());
  if (opens) {
    const at = placed(opens[0] || { windowFeatures: [] }), s = await onScreen(page);
    check(opens.length === 1 && /^g_auth_token_window/.test(opens[0].windowName) && at.left === s.width / 2 - at.width / 2 && at.top === s.height / 2 - at.height / 2,
      "Google's window renewing the sign-in opens where Google's script places it, centred", { opens, s });
  }
  check(await flickerOpen(page), "after Google's window renewed the sign-in, \"Why the flicker?\" is open in the status bar");
  check(!(await ran(page, slid, [{ name: "max-width" }])).missing, "having slid open");
  check(await page.evaluate(() => { const b = $("#why-flicker"); return b.previousElementSibling.id === "sb-report" && b.nextElementSibling.id === "sb-version"; }),
    "between the report icon and the version");
  await page.clock.runFor(3100);
  check(!(await flickerOpen(page)), "and shut three seconds later");
  // counted from the click, the slide open among them: a slow machine takes the three seconds to get here, and it is sliding shut already
  check(!!(await orMissed(page.waitForFunction((n) => window.cssMotions.slice(n).filter((m) => m.name === "max-width" && m.ended).length > 1, slid))), "sliding shut");
  check(await page.evaluate(() => $("#why-flicker").hidden), "and hidden once it has");
  await ctx.close();
}
{
  // two reads in one click: the second meets the run-out token while Google's window is being opened for the first, as
  // Firefox lets what waits go on within window.open
  const { ctx, page, reads } = await session(-3600e3);
  await page.evaluate(() => { $("#test-read").dataset.reads = "2"; });
  const { got, asked } = await click(page);
  check(got === "private.png" && asked.length === 1, "with the token run out, one click that reads Drive twice at once asks Google once", { got, asked });
  check(reads().length === 2 && reads().every((t) => t === NEW), "and both reads carry the renewed token", reads());
  await ctx.close();
}
{
  // animations off, a setting that follows the user: nothing slides, and the button still shuts and hides
  tester.savedSettings({ "rauntruth-motion": "false" });
  const { ctx, page } = await session(-3600e3);
  await click(page);
  check(await page.evaluate(() => document.documentElement.dataset.motion === "off") && await flickerOpen(page), "with animations off, \"Why the flicker?\" opens after a renewal");
  await page.clock.runFor(3100);
  check(await page.evaluate(() => !$("#why-flicker").classList.contains("open") && $("#why-flicker").hidden), "and shuts and hides three seconds later, with nothing sliding");
  await ctx.close(); tester.savedSettings(null);
}
{
  // its dialog, and its box
  const { ctx, page } = await session(-3600e3);
  await click(page);
  await page.click("#why-flicker");
  check(await page.evaluate(() => $("#flicker-dlg").open) && !(await flickerOpen(page)), "clicking \"Why the flicker?\" opens its dialog and shuts the button");
  await page.check("#flicker-off");
  await page.click("#flicker-dlg button[value=close]");
  check(await page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-tips-closed") || "[]").includes("renewal-flicker")),
    "closing it with \"Don't show this again\" ticked keeps that among the tips the user closed");
  await page.clock.fastForward(3600e3);
  const { asked } = await click(page);
  check(asked.length === 2 && !(await flickerOpen(page)), "and the next renewal, Google's window asked again, offers it no more", asked.length);
  await ctx.close();
}
{
  // held from before the page opens: a test's own evaluate lends the page the user activation a click would, so a
  // read of the page's opening may start the renewal before the click does
  answerAfterRead();
  const { ctx, page, reads } = await session(5 * 60e3);
  const { got, asked } = await click(page);
  check(got === "private.png" && reads()[0] === OLD, "in the token's last ten minutes, a click reads Drive at once with the token it still has", { got, reads: reads() });
  check(asked.length === 1, "and renews the token early", asked);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-google-sign-in")).token === "renewed-token"), "the renewed token kept");
  const again = await click(page);
  check(again.asked.length === 1 && reads().at(-1) === NEW, "and the next click reads with the renewed token, asking nothing more", { again, reads: reads() });
  await ctx.close(); google.answerAfter = () => null;
}
{
  const { ctx, page } = await session(50 * 60e3);
  const { got, asked } = await click(page);
  check(got === "private.png" && asked.length === 0, "with a fresh token, a click reads Drive and asks Google nothing", { got, asked });
  check(!(await flickerOpen(page)), "and offers no \"Why the flicker?\"");
  await ctx.close();
}
{
  const { ctx, page, reads } = await session(-3600e3);
  // a read once the user activation a test's evaluate itself carries (5 s) is over: no click behind it
  await page.evaluate((id) => { window.late = new Promise((ok) => setTimeout(ok, 5500)) // waits on purpose (user activation): the browser's 5 s user activation lapses, which no clock moves
    .then(() => import(location.origin + "/web/storage/systems/drive.js")).then(({ drive: remote }) => remote.list(id, ".png").orThrow()).then((l) => l.map((f) => f.name).join(), (e) => e.message); }, PRIVATE);
  await page.waitForFunction(() => $("#sign-in-again-dlg").open, null, { timeout: LOAD });
  const asked = page.asked().length;
  check(asked === 0 && reads().length === 0, "a read with no click behind it opens nothing and waits for the user to sign back in, the page asking", { asked, reads: reads() });
  google.answer = "closed";
  await expecting(/sign-in window/, async () => { await page.click("#sign-in-again"); await page.waitForFunction(() => !$("#sign-in-again-failed").hidden); });
  google.answer = "grant";
  check(page.asked().length === 1 && reads().length === 0 && await page.evaluate(() => $("#sign-in-again-dlg").open), "a click Google's window answers with no token leaves the read waiting", { asked: page.asked(), reads: reads() });
  await page.click("#sign-in-again");
  const got = await page.evaluate(() => window.late);
  check(got === "private.png" && reads().at(-1) === NEW, "and the next one signs back in, the read going on with the renewed token", { got, reads: reads() });
  await ctx.close();
}

{
  // offline, Google's window could show only the browser's offline page: a click that would renew asks Google nothing
  // (offline before the token runs out: a test's own evaluate lends the page the user activation a click would, so a read of
  // the page's own might renew the token before the network goes)
  const { device, ctx, page } = await session(OPENED, { clock: true });
  // the page's ready-time work ended first: the network cut under it would fail its reads at no moment the test chose.
  // The disk bar's count, read from the studies' files, is work the page does not count, so its drawing is waited for
  await until(page, () => !!document.querySelector("#sb-disk .v")?.textContent);
  await device.goesOffline(page);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  const { got, asked } = await expecting(/Failed to fetch|NetworkError|Load failed|DISCONNECTED|not synced|not read/i, async () => {
    await page.clock.fastForward(OPENED + 3600e3);
    return click(page);
  }, { maybe: true });
  check(asked.length === 0 && /^error: Offline/.test(got), "offline, with the token run out, a click that reads Drive opens no Google window and fails saying the page is offline", { got, asked });
  await device.backOnline(page);
  await ctx.close();
}

await w.end();
process.exit(failed ? 1 : 0);
