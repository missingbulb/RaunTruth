// Drives TestStudy's page, drawn from the shell's watched state (req/shell/study/watched, req/shell/study/drag-preview),
// in headless Chromium: what each action draws, by the watches' own counts; a drag shown as a preview, the Summary and
// the tasks' counts untouched until the drop and the model untouched by an Escape; the page drawn as soon as an action
// returns, with no wait; and a part's shell narrowed: no gt.on, shared frozen, the shell's state read-only, a key
// nobody declared refused, the shell's el, html and timing lent to it, and a template of a panel's cloned by
// shell.template in its frame, the frame gone once the study leaves. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/watched_page_driver.mjs STUDIES
// How it works: what each action draws is read from the shell's own watch statistics (shellForTests.watched.stats),
// reset before the action, each panel's own in its frame, and of the marks and the selected one's ring, which the study's
// logic draws from the sandbox, from the changes a MutationObserver sees of their elements; the study's page module is served
// with a part of its own added, which records what it was handed, and the panels with a line added at the start of their mount() that does.
import fs from "node:fs";
import path from "node:path";
import { launch, pw } from "./harness.mjs";
import { studyDir } from "./repo_file.mjs";
import { idle } from "./page_until.mjs";
import { panel } from "./page_panel.mjs";
import { tap, REST } from "./instruments/page_counts.mjs";
import * as teststudy from "./teststudy_render_cost.mjs";

const [studies] = process.argv.slice(2);
if (!studies) { console.error("usage: node web-tests/watched_page_driver.mjs STUDIES"); process.exit(2); }
let failed = 0;
const check = (ok, what, seen) => { if (ok) console.log(`ok   ${what}`); else { failed++; console.log(`FAIL ${what}: ${JSON.stringify(seen)}`); } };

// what a part on the page is handed, as it mounts: TestStudy has none, so its page module is served with one
const WEB = path.join(studyDir(path.join(import.meta.dirname, ".."), "teststudy"), "web");
const saw = (ctx) => ctx.route("**/teststudy/web/teststudy.js", async (route) => {
  const body = `${fs.readFileSync(path.join(WEB, "teststudy.js"), "utf8")}
export const parts = { "context-menu": { mount() {
    window.partSaw = { on: typeof arguments[0].gt.on, frozen: Object.isFrozen(arguments[1]),
      state: (() => { try { arguments[0].state.W = 1; return "written"; } catch (e) { return e.message; } })(),
      lent: (() => { try { const { el, html, timing } = arguments[0], t = timing("slide"); return { el: el("b", { className: "x", help: "h" }, "t").outerHTML, html: html\`<i title="\${"<'"}">\${"&"}</i>\`.text,
        timing: [t.duration, t.easing.replace(/\\s/g, "")] }; } catch (e) { return e.message; } })() };
    return {};
} } };`;
  await route.fulfill({ contentType: "text/javascript", body });
});
// each panel's shell, kept in its own frame as it mounts, so that its watches are counted and its templates asked for there
const PANELS = { tasks: "ground-truth-tasks", summary: "summary-box" };
const keepsShell = (ctx) => Promise.all(Object.entries(PANELS).map(([role, dir]) => ctx.route(`**/teststudy/web/${dir}/${role}.js`, async (route) => {
  const body = fs.readFileSync(path.join(WEB, dir, `${role}.js`), "utf8").replace(/export function mount\([^)]*\) \{/, (m) => `${m}
    globalThis.panelShell = arguments[0];`);
  await route.fulfill({ contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body });
})));

const browser = await launch(pw);
const { page, close } = await teststudy.open(browser, 1, [studies], { prepare: (ctx) => Promise.all([saw(ctx), keepsShell(ctx)]) });

// the marks' elements added, taken and changed since the last reset, the ids of those changed among them
await page.evaluate(() => {
  const drawnRound = new Set(), rounds = (all) => { for (const m of all) for (const n of m.addedNodes) if (n.dataset?.id) drawnRound.add(n.dataset.id); };
  const ringSeen = new MutationObserver(rounds);
  ringSeen.observe(document.querySelector('[data-kind="edit"]'), { subtree: true, childList: true, attributes: true });
  // the marks the ring was drawn round since the last reset
  window.readRing = () => { rounds(ringSeen.takeRecords()); return [...drawnRound].join(); };
  const none = () => ({ enter: 0, exit: 0, changed: new Set() }), sees = (all) => { for (const m of all) { window.marksDrawn.enter += m.addedNodes.length; window.marksDrawn.exit += m.removedNodes.length; if (m.type === "attributes") window.marksDrawn.changed.add(m.target.dataset.id); } };
  const seen = new MutationObserver(sees);
  window.marksDrawn = none();
  seen.observe(document.querySelector('[data-layer="study:marks"]'), { subtree: true, childList: true, attributes: true });
  window.readMarks = () => { sees(seen.takeRecords()); const { enter, exit, changed } = window.marksDrawn; return { enter, update: changed.size, exit, of: [...changed].join() }; };
  window.resetMarks = () => { ringSeen.takeRecords(); drawnRound.clear(); seen.takeRecords(); window.marksDrawn = none(); };
});
const summary = panel(page, "summary"), tasks = panel(page, "tasks");
const reset = async () => { await page.evaluate(() => { window.resetMarks(); window.shellForTests.watched.stats.reset(); }); for (const p of [tasks, summary]) await p.evaluate(() => window.panelShell.watched.stats.reset()); };
// the page's watches, and each panel's under its part's name
const stats = async () => {
  const all = await page.evaluate(() => ({ ...window.shellForTests.watched.stats.read(), marks: window.readMarks(), ring: window.readRing() }));
  for (const [role, dir] of Object.entries(PANELS)) {
    const own = await panel(page, role).evaluate(() => window.panelShell.watched.stats.read());
    for (const [name, n] of Object.entries(own.draws)) all.draws[`${dir}/${name}`] = n;
    all.loops += own.loops;
  }
  return all;
};
const markAt = (id) => page.evaluate((id) => { const r = document.querySelector(`[data-layer="study:marks"] circle[data-id="${id}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
const marks = (s) => s.marks;
// what the page shows against what the model holds, read at once
const drawnNow = () => page.evaluate(() => ({
  circles: [...document.querySelectorAll('[data-layer="study:marks"] circle')].map((c) => [c.dataset.id, +c.getAttribute("cx"), +c.getAttribute("cy")]).join(";"),
  model: window.teststudy.model().marks.map((k) => [k.id, k.x, k.y]).join(";") }));

const part = await page.evaluate(() => window.partSaw);
check(part?.on === "undefined", "a part's shell.gt has no on", part);
check(part?.frozen === true, "what a part is handed as shared is frozen", part);
check(/read-only/.test(part?.state ?? ""), "a part writing the shell's state is refused", part);
check(JSON.stringify(part?.lent) === JSON.stringify({ el: '<b class="x" data-help="h">t</b>', html: '<i title="&#60;&#39;">&#38;</i>', timing: [220, "cubic-bezier(.2,.7,.3,1)"] }),
  "a part makes an element with the shell's el, writes markup with its html and takes a motion's pace from the tokens with its timing, importing nothing from web/", part?.lent);
// a template of the part's panels file, cloned afresh at each call and never put in the page itself
const cloned = await summary.evaluate(() => { try {
  const t = window.panelShell.template, a = t("fx-probe"), b = t("fx-probe"), html = (f) => [...f.childNodes].map((n) => n.outerHTML ?? n.data).join("");
  return { html: html(a), fresh: a !== b && a.firstChild !== b.firstChild, inPage: !!document.querySelector('[data-template="fx-probe"], .fx-probe') };
} catch (e) { return e.message; } });
check(cloned?.html === '<b class="fx-probe">a</b> <i>b</i>' && cloned.fresh && !cloned.inPage,
  "a part's template is cloned by shell.template, a fresh copy each time, and not put in the page", cloned);
const unknown = await summary.evaluate(() => { try { window.panelShell.template("none-such"); return "cloned"; } catch (e) { return e.message; } });
check(/no template "none-such"/.test(unknown), "and one the panel does not hold is refused by its name", unknown);
const refused = await page.evaluate(() => { try { window.shellForTests.watched.set({ nope: 1 }); return null; } catch (e) { return e.message; } });
check(/"nope" is not declared/.test(refused ?? ""), "a view-state key nobody declared is refused", refused);

// a pick: the ring and the open task, no mark
await tap(page, await markAt("m1"));
await idle(page);
await reset();
await tap(page, await markAt("m2"));
await idle(page);
let s = await stats();
check(s.ring === "m2" && marks(s).enter + marks(s).update + marks(s).exit === 0 && !s.draws["summary-box/counts"],
  "a mark picked draws the ring alone, no mark and no summary", s);

// a verdict, the mark picked deleted: one mark drawn away, the page drawn once the action's work has ended
await reset();
await tasks.click("#fx-del");
const now = await drawnNow();
s = await stats();
check(now.circles === now.model, "the page is drawn as the action ends", now);
check(JSON.stringify(marks(s)) === JSON.stringify({ enter: 0, update: 0, exit: 1, of: "" }) && s.draws["ground-truth-tasks/counts"] === 1 && !s.draws["summary-box/counts"],
  "a mark deleted draws that mark away, the tasks' counts once and no summary", s);
await idle(page);
await reset();
await page.keyboard.press("Control+z");
await idle(page);
s = await stats();
check(JSON.stringify(marks(s)) === JSON.stringify({ enter: 1, update: 0, exit: 0, of: "" }), "its undo draws that mark back alone", s);
check((await drawnNow()).circles === (await drawnNow()).model, "and in its place among the others", await drawnNow());
await idle(page);

// a drag of 20 moves: one mark drawn per move, the summary and the tasks' counts not at all until the drop
const from = await markAt("m3"), before = await page.evaluate(() => window.teststudy.model().marks[2]);
await page.mouse.move(...from);
await page.mouse.down();
await idle(page);
await reset();
for (let k = 1; k <= 20; k++) await page.mouse.move(from[0] + 2 * k, from[1] + k);
s = await stats();
check(marks(s).of === "m3" && marks(s).enter + marks(s).exit === 0, "20 moves draw the dragged mark alone", s);
check(!s.draws["summary-box/counts"] && !s.draws["ground-truth-tasks/counts"], "the summary and the tasks' counts are not drawn while it moves", s);
check(await page.evaluate((b) => window.teststudy.model().marks[2] === window.teststudy.model().marks[2] && window.teststudy.model().marks[2].x === b.x, before),
  "the model is untouched while it moves", before);
await idle(page);
const ringMoved = await page.evaluate(() => { const r = document.querySelector('#overlay [data-layer="marked"] > [data-id="selected"] circle'), c = document.querySelector('[data-layer="study:marks"] circle[data-id="m3"]'); return r && r.getAttribute("cx") === c.getAttribute("cx"); });
check(ringMoved, "the ring follows the dragged mark", ringMoved);
await reset();
await page.mouse.up();
await page.mouse.move(...REST);
s = await stats();
const after = await page.evaluate(() => { const c = document.querySelector('[data-layer="study:marks"] circle[data-id="m3"]'); return { ...window.teststudy.model().marks[2], drawn: [c.getAttribute("cx"), c.getAttribute("cy")].join() }; });
// already drawn where it is dropped, so no mark need change
check(after.x !== before.x && after.drawn === `${after.x},${after.y}` && ["", "m3"].includes(marks(s).of) && marks(s).enter + marks(s).exit === 0, "the drop moves the mark in the model, drawn there, and no other drawn", { s, after });
check(await page.evaluate(() => window.shellForTests.watched.get().ui.preview === null), "and ends the preview");
await idle(page);
await reset();
await page.keyboard.press("Control+z");
await idle(page);
s = await stats();
check(marks(s).update === 1 && (await page.evaluate(() => window.teststudy.model().marks[2].x)) === before.x, "its undo draws the mark back alone", s);
await idle(page);

// Escape mid-drag: the mark back where it was, nothing logged
const at = await markAt("m4"), held = await page.evaluate(() => window.teststudy.model());
await page.mouse.move(...at);
await page.mouse.down();
for (let k = 1; k <= 5; k++) await page.mouse.move(at[0] + 3 * k, at[1]);
await page.keyboard.press("Escape");
await page.mouse.up();
await page.mouse.move(...REST);
const esc = await page.evaluate((m) => ({ preview: window.shellForTests.watched.get().ui.preview, x: window.teststudy.model().marks[3].x, was: m.marks[3].x }), held);
check(esc.preview === null && esc.x === esc.was, "Escape ends the drag with the model as it was", esc);
const drawn = await drawnNow();
check(drawn.circles === drawn.model, "and the mark drawn back where it was", drawn);
check((await stats()).loops === 0, "no watch drew again in its own flush", await stats());

// the study leaving takes its panels with it (req/shell/study/switch-in-place)
await page.click("#study-menu summary");
await page.click('#study-list a[data-id="viewer"]');
await page.waitForFunction(() => document.title === "Image Viewer");
await idle(page);
const left = await page.evaluate(() => document.querySelectorAll("#tasks-panel iframe, #summary-panel iframe").length);
check(left === 0, "the study's panels, and their templates in them, leave with it", left);

await close();
await browser.close();
if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
