// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS
// (tests/test_study_runs.py), and checks what the shell does at a point of the image for every study: the right-click
// menu of the study's items there, opened at the pointer with its first item focused, closed by an item, Escape, a
// press off it and the user's wheel, and left open by a move of the view of the page's own, an item that does not apply
// there greyed saying why and a note a plain line (req/shell/image/menu); and a box
// framed, the zoom changed only when more than half again too far in or out, at most 800%, the box's middle moved at once to
// the view's middle (req/shell/image/frame). Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_point_driver.mjs ANSWERS IMAGE.png STUDIES
import { EARLY } from "./early_messages.mjs";

import { pw, launch, check, expecting } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, image, studies] = process.argv.slice(2);

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy, heap: 0, files: 0 });
onmessage = async ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": EARLY + STAND_IN,
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});

const browser = await launch(pw), w = world(browser, origin);
w.studies.fromThisComputer("teststudy");
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

// a small window, so TestStudy's small image overflows the view once zoomed in
const page = await w.device().with({ viewport: { width: 900, height: 640 } }).opens("teststudy");
await page.setInputFiles("#file", image);
check(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));

// the view at rest: its scroll and zoom unmoved for five frames running
const rest = () => page.waitForFunction(() => {
  const sc = $("#scroller"), at = [sc.scrollLeft, sc.scrollTop, st.zoom].join();
  window.still = window.lastAt === at ? (window.still || 0) + 1 : 0; window.lastAt = at;
  return window.still >= 5;
}, null, { polling: "raf" });
const view = () => page.evaluate(() => { const sc = $("#scroller"); return { zoom: st.zoom, x: sc.scrollLeft, y: sc.scrollTop }; });
const menu = () => page.evaluate(() => {
  const m = document.querySelector("#point-menu"), r = m?.getBoundingClientRect();
  return m && { shown: !m.hidden && m.checkVisibility(), role: m.getAttribute("role"), items: [...m.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent),
    focused: document.activeElement?.closest?.("#point-menu") === m, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
});
// the screen point of an image point
const screen = (x, y) => page.evaluate(([x, y]) => { const b = $("#base").getBoundingClientRect(); return [b.left + x * st.zoom, b.top + y * st.zoom]; }, [x, y]);
const noted = () => page.textContent("#status");

// ---------- the menu ----------
await page.evaluate(() => { shellForTests.viewer.setZoom(4); $("#scroller").scrollTo({ left: 0, top: 0, behavior: "instant" }); });
await rest();
let [sx, sy] = await screen(20, 15);
await page.mouse.click(sx, sy, { button: "right" });
let m = await menu();
check(m?.shown && m.role === "menu" && m.items.join() === "Note this point,Forget this point", "a right click on the image opens the shell's menu of the study's items there", m);
check(m?.focused && Math.abs(m.left - sx) <= 2 && Math.abs(m.top - sy) <= 2, "at the pointer, its first item focused", [m, sx, sy]);
// an item that does not apply there is greyed, saying why as its help, and a note is a line of its own, never an item
const rows = await page.evaluate(() => [...document.querySelector("#point-menu").children].map((c) => ({ tag: c.tagName, role: c.getAttribute("role"), text: c.textContent, off: !!c.disabled, why: c.dataset.help ?? null })));
check(rows.length === 3 && !rows[0].off && rows[1].off && rows[1].why === "Nothing is noted here yet" && rows[2].tag !== "BUTTON" && !rows[2].role && rows[2].text === "20, 15",
  "a greyed item says why as its help, and a note is a plain line", rows);
await page.click('#point-menu [role="menuitem"]:disabled', { force: true });
check((await menu()).shown && !/Noted|Forgot/.test(await noted()), "a greyed item does nothing, the menu left open", await noted());
await page.keyboard.press("Escape");
check(!(await menu()).shown, "Escape closes it");

await page.mouse.click(sx, sy, { button: "right" });
await page.mouse.click(5, 5);
check(!(await menu()).shown && !/Noted/.test(await noted()), "a press off it closes it, and nothing is done");

await page.mouse.click(sx, sy, { button: "right" });
await page.mouse.wheel(0, 40);
await orMissed(page.waitForFunction(() => document.querySelector("#point-menu").hidden, null, { timeout: STEP }));
check(!(await menu()).shown, "the user's wheel over the image closes it");
await rest();

// near the window's corner it opens wholly inside the window
await page.evaluate(() => { shellForTests.viewer.setZoom(16); $("#scroller").scrollTo({ left: 0, top: 0, behavior: "instant" }); });
await rest();
const corner = await page.evaluate(() => { const sc = $("#scroller"), v = sc.getBoundingClientRect(); return [v.left + sc.clientWidth - 20, v.top + sc.clientHeight - 20]; });
await page.mouse.click(...corner, { button: "right" });
m = await menu();
check(m?.shown && m.right <= 900 - 8 && m.bottom <= 640 - 8 && (m.left < corner[0] || m.top < corner[1]), "near the window's corner it opens inside the window, 8 px from its edges", [m, corner]);
await page.keyboard.press("Escape");

// the page's own move of the view, just made when the right click lands, leaves the menu open, and its item acts on the point clicked
await page.evaluate(() => $("#scroller").scrollTo({ left: 0, top: 0, behavior: "instant" }));
await rest();
[sx, sy] = await screen(20, 15);
await page.evaluate(() => shellForTests.viewer.focus(st.W, st.H));
await page.waitForFunction(() => $("#scroller").scrollTop > 0, null, { polling: "raf" });
await page.evaluate(() => addEventListener("contextmenu", (e) => { const [x, y] = shellForTests.viewer.toImage(e); window.clicked = `${Math.round(x)}, ${Math.round(y)}`; }, { capture: true, once: true }));
await page.mouse.click(sx, sy, { button: "right" });
const at = await page.evaluate(() => window.clicked);
await rest();
check((await menu()).shown, "a right click as the page moves the view keeps its menu open once the view rests");
await page.click('#point-menu [role="menuitem"]');
check(!(await menu()).shown, "choosing an item closes the menu");
check((await noted()) === "Noted " + at, `the item acts on the image point clicked (${at})`, await noted());

// a point the study offers nothing at opens no menu
await page.evaluate(() => { shellForTests.viewer.setZoom(1); });
await rest();
const off = await page.evaluate(() => { const b = $("#base").getBoundingClientRect(), v = $("#scroller").getBoundingClientRect(); return [Math.min(b.right + 20, v.right - 5), Math.min(b.bottom + 20, v.bottom - 5), b.right < v.right - 25]; });
if (check(off[2], "the whole image fits the view at 100%, with room beside it", off)) {
  await page.mouse.click(off[0], off[1], { button: "right" });
  check(!(await menu()).shown, "off the image, where the study offers nothing, no menu opens");
  await page.mouse.click(5, 5);
}

// ---------- framing ----------
const frame = (box, fill) => page.evaluate(([box, fill]) => shellForTests.viewer.frame(box, fill), [box, fill]);
// the zoom at which the box fills that much of the view, at most 800%
const fitOf = (box, fill) => page.evaluate(([[x0, y0, x1, y1], fill]) => { const sc = $("#scroller"); return Math.min(8, fill * Math.min(sc.clientWidth / (x1 - x0), sc.clientHeight / (y1 - y0))); }, [box, fill]);
const small = [10, 10, 20, 20];
await page.evaluate(() => shellForTests.viewer.setZoom(1));
await rest();
await frame(small, 0.6); await rest();
let v = await view();
check(v.zoom === 8, "a small box far too small in the view is zoomed in to, at most 800%", v);
const middle = await page.evaluate(([x, y]) => { const sc = $("#scroller"), b = $("#base").getBoundingClientRect(), r = sc.getBoundingClientRect();
  return { dx: b.left + x * st.zoom - (r.left + sc.clientWidth / 2), dy: b.top + y * st.zoom - (r.top + sc.clientHeight / 2), maxX: sc.scrollWidth - sc.clientWidth, maxY: sc.scrollHeight - sc.clientHeight, x: sc.scrollLeft, y: sc.scrollTop }; }, [15, 15]);
check((Math.abs(middle.dx) <= 1.5 || middle.x === 0 || middle.x >= middle.maxX - 1) && (Math.abs(middle.dy) <= 1.5 || middle.y === 0 || middle.y >= middle.maxY - 1),
  "and its middle moved to the view's middle, as near as the image's edges let it", middle);

// the view moves at once, never animated: read in the same task as the call, the view is already where it rests
await page.evaluate(() => shellForTests.viewer.setZoom(8));
await rest();
await page.evaluate(() => $("#scroller").scrollTo({ left: 0, top: 0, behavior: "instant" }));
const jumps = await page.evaluate(() => {
  const sc = $("#scroller"), at = () => [sc.scrollLeft, sc.scrollTop];
  shellForTests.viewer.focus(st.W, st.H); const focused = at();
  shellForTests.viewer.frame([10, 10, 20, 20], 0.6); const framed = at();
  return { focused, framed };
});
await rest();
check(jumps.focused[0] > 0 && jumps.focused[1] > 0 && JSON.stringify(jumps.framed) === JSON.stringify([(await view()).x, (await view()).y]),
  "focusing and framing move the view at once, with no glide", jumps);

const whole = [0, 0, 80, 60], fit = await fitOf(whole, 0.6);
for (const [z, moves, what] of [
  [fit * 1.5, false, "exactly half again too far in, the zoom is left as it is"],
  [fit / 1.5, false, "exactly half again too far out, the zoom is left as it is"],
  [fit * 1.2, false, "a zoom inside the band is left as it is"],
  [fit * 1.6, true, "more than half again too far in, it zooms out to the fill"],
  [fit / 1.6, true, "more than half again too far out, it zooms in to the fill"],
]) {
  await page.evaluate((z) => shellForTests.viewer.setZoom(z), z);
  await rest();
  const was = (await view()).zoom;
  await frame(whole, 0.6); await rest();
  v = await view();
  check(moves ? Math.abs(v.zoom - fit) < 1e-9 : v.zoom === was, what, { fit, was, now: v.zoom });
}

// ---------- the menu is the study's context-menu part's (req/shell/study/parts) ----------
// the same study naming no context-menu part offers no menu at a point its part offers one
w.studies.withoutPart("teststudy", "context-menu");
const bare = await w.device().with({ viewport: { width: 900, height: 640 } }).opens("teststudy");
await bare.setInputFiles("#file", image);
check(await bare.textContent("#status") === "Image loaded.", "the image opens in the study with no menu part", await bare.textContent("#status"));
const [bx, by] = await bare.evaluate(() => { const b = $("#base").getBoundingClientRect(); return [b.left + 20 * st.zoom, b.top + 15 * st.zoom]; });
await bare.mouse.click(bx, by, { button: "right" });
check(await bare.evaluate(() => { const m = document.querySelector("#point-menu"); return !m || m.hidden; }),
  "a study naming no context-menu part offers no menu, whatever its page module returns");

// ---------- a study whose page module declares no view state is refused, as a part with no slot is (req/shell/study/watched) ----------
w.studies.withoutViewState("teststudy");
const stateless = await expecting(/declares no viewState/, async () => {
  const p = await w.device().with({ viewport: { width: 900, height: 640 } }).opens("teststudy");
  await p.setInputFiles("#file", image);
  return p;
});
check(await stateless.textContent("#status") === "Image loaded.", "the image opens in a study refused for declaring no view state", await stateless.textContent("#status"));
check(await stateless.evaluate(() => !window.teststudy && !document.querySelector("[data-study-panel]")), "its page module and parts are not mounted");
await done(0);
