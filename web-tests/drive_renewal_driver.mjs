// Drives the Image Viewer in headless Chromium, signed in, against the fakes of Google's sign-in and of a Drive
// holding one private folder only the user's token reaches. Checks req/shell/drive/renewal: with the token run out, a
// click that reads Drive renews it once, silently, and the read goes on with the new token; a click in the token's
// last ten minutes renews it while the read goes on at once; a click with a fresh token asks nothing; a read with no
// click behind it opens nothing and waits for the user to sign back in (req/shell/account/sign-in-again), as does one
// whose click Google's window answered with no token.
// The control clicked is one the test adds, reading Drive the way any of the page's controls does: the renewal
// belongs to the read, not to a list of controls.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_renewal_driver.mjs
import { pw, launch, expecting, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { ENGINE } from "./engine.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";

const OLD = "old-token", NEW = "renewed-token";
const { origin, server } = await serveSite({ "/web/worker.js": "" });

const browser = await launch(pw), w = world(browser, origin);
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
async function session(left) {
  const device = w.device().signedInAs(tester, { tokenLeft: left < 0 ? OPENED : left, token: OLD }), ctx = await device.context();
  if (left < 0) await ctx.clock.install();
  const calls = drive.calls.length, asks = google.asked.length;
  const listings = () => drive.calls.slice(calls).filter((c) => c.kind === "list" && c.parent === PRIVATE);
  const reads = () => listings().map((c) => c.token);
  const asked = () => google.asked.slice(asks);
  await ctx.addInitScript((folder) => {
    // a control of the test's own that reads Drive in its click, as the page's own Drive controls do
    addEventListener("DOMContentLoaded", () => {
      const b = Object.assign(document.createElement("button"), { id: "test-read", textContent: "read" });
      b.style.cssText = "position:fixed;left:0;bottom:0;z-index:99999";
      b.onclick = () => import(location.origin + "/web/storage/drive.js").then(({ remote }) => remote.list(folder, ".png")).then((l) => (b.dataset.got = l.map((f) => f.name).join()), (e) => (b.dataset.got = "error: " + e.message));
      document.body.append(b);
    });
  }, PRIVATE);
  const page = await device.opens("viewer", { until: "title" });
  if (left < 0) await page.clock.fastForward(OPENED - left);
  page.asked = asked;
  return { ctx, page, reads, listings };
}
// what the test's control read once clicked, and what Google's window was asked meanwhile
async function click(page) {
  await page.evaluate(() => { delete $("#test-read").dataset.got; });
  await page.click("#test-read");
  const got = await page.evaluate(() => $("#test-read").dataset.got);
  return { got, asked: page.asked() };
}

{
  const { ctx, page, reads, listings } = await session(-3600e3);
  const { got, asked } = await click(page);
  check(got === "private.png", "with the token run out, one click on a control that reads Drive reads it", got);
  // req/shell/drive/credentials, of the page's own sign-in
  check(listings().length === 1 && listings()[0].key === null, "as the user alone, never with the site's API key", listings().map((c) => c.key));
  check(asked.length === 1 && asked[0].prompt === "" && asked[0].login_hint === "tester@example.com", "and asks Google once, silently, for the same user", asked);
  check(reads().length === 1 && reads()[0] === NEW, "and the read carries the renewed token", reads());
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
  check(await page.evaluate(() => JSON.parse(localStorage.getItem("nor-google-sign-in")).token === "renewed-token"), "the renewed token kept");
  const again = await click(page);
  check(again.asked.length === 1 && reads().at(-1) === NEW, "and the next click reads with the renewed token, asking nothing more", { again, reads: reads() });
  await ctx.close(); google.answerAfter = () => null;
}
{
  const { ctx, page } = await session(50 * 60e3);
  const { got, asked } = await click(page);
  check(got === "private.png" && asked.length === 0, "with a fresh token, a click reads Drive and asks Google nothing", { got, asked });
  await ctx.close();
}
{
  const { ctx, page, reads } = await session(-3600e3);
  // a read once the user activation a test's evaluate itself carries (5 s) is over: no click behind it
  await page.evaluate((id) => { window.late = new Promise((ok) => setTimeout(ok, 5500)) // waits on purpose (user activation): the browser's 5 s user activation lapses, which no clock moves
    .then(() => import(location.origin + "/web/storage/drive.js")).then(({ remote }) => remote.list(id, ".png")).then((l) => l.map((f) => f.name).join(), (e) => e.message); }, PRIVATE);
  await page.waitForFunction(() => $("#sign-in-again-dlg").open, null, { timeout: 15000 });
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
  const { ctx, page } = await session(-3600e3);
  await ctx.setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  const { got, asked } = await expecting(/Failed to fetch|NetworkError|Load failed|DISCONNECTED|not synced|not read/i, () => click(page), { maybe: true });
  check(asked.length === 0 && /^error: Offline/.test(got), "offline, with the token run out, a click that reads Drive opens no Google window and fails saying the page is offline", { got, asked });
  await ctx.setOffline(false);
  await ctx.close();
}

await browser.close(); server.close();
process.exit(failed ? 1 : 0);
