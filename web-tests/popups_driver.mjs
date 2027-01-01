// Drives shell/popups/placement in headless Chromium: on every study's page and Study Setup's, in a small window, every
// popup the page holds is one the shell places (it carries the side it opened on), and each opens inside the window
// with what opened it at each corner: an anchored one with its anchor pinned there, one opened where the user points
// with the point there. Each popup is opened on the first page that shows it: the shell places it the same on every page.
// Exits 1 on a failed check.
// How it works: a sweep, not a person's path: it lists every study from the repo's tree, and on each page forces every
// popup open in the page, unhiding what holds it, opening its dialog, pinning its anchor to each corner of a small window
// by style (or placing it at a point through the shell's own placement), reads its box against the window's, and undoes
// all of it before the next; one page load per study and one for Study Setup.
//   node web-tests/popups_driver.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testWorld, check, mustHold, idle, frames, look, until, expecting } from "./world.mjs";
import { studyDirs } from "./repo_file.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VIEW = { width: 640, height: 400 }, MARGIN = 8;
// what a page holds that pops up over it
const POPUP = '[popover], .pop, [role="menu"], [role="dialog"]:not(dialog), #tip, .tip-bubble, #whats-new, .bs-text-edit';
// each popup anchored to a control, by that control's box, which the sweep pins at each corner
const ANCHORED = {
  ".tip-bubble": "#user-menu",
  "#study-menu > .pop": "#study-menu",
  "#user-menu > .pop": "#user-menu",
  "#image-menu > .pop": "#image-menu",
  "#load-ways": "#load-from",
  "#analysis-dl-menu": "#analysis-dl",
  "#annotate-load-menu > .pop": "#annotate-load-menu",
  "#algorithm-pop": "#algorithm-help",
  "#model-pop": "#model",
  "#whats-new": "#sb-version",
  "#stage-menu > .pop": "#stage-menu",
};
// each popup placed where the user points, or at what they hover at that moment: the sweep points at each corner
const AT_POINT = ["#point-menu", "#tip", "#stage-pop", ".v3-palettes"];
// every study's page, and the popups a study's own parts hold, anchored as above, with the panel the page shows once its
// part is up (its web-tests/popups.json)
const STUDIES = studyDirs(REPO).map((s) => s.id);
const PANEL = {};
for (const { id, dir } of studyDirs(REPO)) {
  const own = path.join(dir, "web-tests", "popups.json");
  if (!fs.existsSync(own)) continue;
  const { panel, anchored } = JSON.parse(fs.readFileSync(own, "utf8"));
  PANEL[id] = panel;
  Object.assign(ANCHORED, anchored);
}
const NAMES = [...Object.keys(ANCHORED), ...AT_POINT];
// the shell's own popups, the least the sweep counts
const EVERY = 15;

const w = await testWorld();
w.site.withGoogle();

// each popup of the page now, by the sweep's name for it, and whether the shell places it
const inventory = (page) => look(page, ([sel, names]) => [...document.querySelectorAll(sel)].map((e) => ({
  name: names.find((n) => e.matches(n)) ?? (e.id ? "#" + e.id : e.className), placed: e.hasAttribute("data-side") })), [POPUP, NAMES]);

// the popup named opened with its anchor (or the point) at corner [right, bottom], in the state of the page that offers
// it (its box unfolded, what holds it shown, its dialog open), as a user's opening opens it: its box and the window's,
// or that this page never shows it
async function openAt(page, name, corner) {
  const there = await page.evaluate(async ([name, anchor, [right, bottom], VIEW]) => {
    const pop = document.querySelector(name);
    if (!pop) return false;
    const undo = [];
    for (const from of [anchor && document.querySelector(anchor), pop].filter(Boolean)) {
      for (let e = from; e && e !== document.body; e = e.parentElement) {
        if (e.hidden && !(e !== pop && e.matches("details:not([open]) *"))) { e.hidden = false; undo.push(() => { e.hidden = true; }); }
        if (e.classList.contains("folded")) { e.classList.remove("folded"); undo.push(() => e.classList.add("folded")); }
        if (e.matches("dialog:not([open])")) { e.showModal(); undo.push(() => e.close()); }
      }
    }
    if (!pop.innerText.trim()) {
      const filler = Object.assign(document.createElement("div"), { textContent: "An item of the popup\nAnother item\nA third" });
      pop.append(filler); undo.push(() => filler.remove());
    }
    if (anchor) {
      const pin = document.querySelector(anchor), at = { position: "fixed", [right ? "right" : "left"]: "2px", [bottom ? "bottom" : "top"]: "2px", [right ? "left" : "right"]: "auto", [bottom ? "top" : "bottom"]: "auto", "z-index": "50" };
      for (const [k, v] of Object.entries(at)) pin.style.setProperty(k, v, "important");
      undo.push(() => { for (const k of Object.keys(at)) pin.style.removeProperty(k); });
    }
    const details = pop.closest("details");
    if (details) details.open = true; else if (pop.popover) pop.showPopover(); else pop.hidden = false;
    undo.push(() => { if (details) details.open = false; else if (pop.popover) pop.hidePopover(); else pop.hidden = true; });
    if (!anchor) (await import("/web/base/placement.js")).popup(pop).at({ x: right ? VIEW.width - 2 : 2, y: bottom ? VIEW.height - 2 : 2 });
    window.sweepUndo = undo.reverse();
    return true;
  }, [name, ANCHORED[name] ?? null, corner, VIEW]);
  if (!there) return { missing: true };
  await frames(page);
  const seen = await page.evaluate((name) => {
    const pop = document.querySelector(name), r = pop.getBoundingClientRect();
    const seen = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, side: pop.dataset.side,
      shown: pop.checkVisibility({ visibilityProperty: true }), vw: document.documentElement.clientWidth, vh: document.documentElement.clientHeight };
    for (const u of window.sweepUndo) u();
    return seen;
  }, name);
  await frames(page);
  return seen;
}

// a visitor who chose to go on anonymously, with animations off: a dialog that holds a
// popup open at its own size, not growing to it
const visitor = () => w.device().welcomed("anonymous").keeps({ "rauntruth-motion": "false" }).with({ viewport: VIEW });
// the study's own popups, in panels the page mounts once the study is read
const covered = new Set();
async function sweep(page, where) {
  await idle(page);
  const found = await inventory(page);
  check(found.length && found.every((p) => p.placed), `${where}: every popup the page holds is placed by the shell`, found.filter((p) => !p.placed));
  check(found.every((p) => NAMES.includes(p.name)), `${where}: and each is one the sweep knows`, found.map((p) => p.name));
  for (const name of NAMES.filter((n) => !covered.has(n) && found.some((p) => p.name === n))) {
    for (const corner of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const r = await openAt(page, name, corner);
      if (r.shown === false) break; // a popup in a part this page never shows: Study Setup's left bar
      // one over what opened it keeps the margin only as far as what opened it does: here at the window's very edge
      const m = (r.side === "over" ? 0 : MARGIN) - 0.5;
      const inside = r.left >= m && r.top >= m && r.right <= r.vw - m && r.bottom <= r.vh - m;
      check(inside, `${where}: ${name}, opened from the ${corner[1] ? "bottom" : "top"} ${corner[0] ? "right" : "left"}, lies inside the window`, r);
      covered.add(name);
    }
  }
}

for (const study of STUDIES) {
  const device = visitor();
  const page = await device.opens(study, { until: "title" });
  await page.waitForFunction(() => document.querySelector("#study-list a"));
  if (PANEL[study]) await page.waitForFunction((s) => document.querySelector(s), PANEL[study]);
  await sweep(page, study);
  await device.close();
}
{
  const device = visitor();
  const page = await device.opensSetup("teststudy", { until: "title" });
  // a visitor manages no study, so Setup's list holds none: its popup is swept once the page has drawn it
  await idle(page);
  await sweep(page, "Study Setup");
  await device.close();
}
{
  // who has just signed in, said under the avatar for as long as the question of whose settings to use lies over it
  const device = w.device().signedInAs(w.user("bo@acme.example")).keeps({ "rauntruth-motion": "false", "rauntruth-theme": "dark" }).opensTabs().with({ viewport: VIEW });
  const page = await device.opens(undefined, { until: "title" });
  await idle(page);
  await page.click("#user-menu > summary");
  await page.click("#sign-in");
  await expecting(/409/, async () => { await page.click("#sign-in-dropbox"); await until(page, () => document.querySelector("#whose-dlg").open); });
  await sweep(page, "signed in");
  await device.close();
}
mustHold(covered.size === NAMES.length && NAMES.length >= EVERY, `the sweep opened every popup of the ${NAMES.length} the pages hold`, [...covered]);
await w.end();
