// Drives shell/popups/placement in headless Chromium: on every study's page and Study Setup's, in a small window, every
// popup the page holds is one the shell places (it carries the side it opened on), and each opens inside the window
// with what opened it at each corner: an anchored one with its anchor pinned there, one opened where the user points
// with the point there. Exits 1 on a failed check.
//   node web-tests/popups_driver.mjs
import { pw, launch, check, mustHold } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { idle } from "./page_until.mjs";

const VIEW = { width: 640, height: 400 }, MARGIN = 8;
// what a page holds that pops up over it
const POPUP = '[popover], .pop, [role="menu"], [role="dialog"]:not(dialog), #tip, .tip-bubble, #whats-new, .bs-text-edit';
// each popup anchored to a control, by that control's box, which the sweep pins at each corner
const ANCHORED = {
  "#study-menu > .pop": "#study-menu",
  "#user-menu > .pop": "#user-menu",
  "#image-menu > .pop": "#image-menu",
  "#analysis-dl-menu": "#analysis-dl",
  "#show-pop": "#show",
  "#model-pop": "#model",
  "#minimap-pop": "#minimap-btn",
  "#whats-new": "#sb-version",
  ".tip-bubble": "#user-menu",
  "#card-menu > .pop": "#card-menu",
  "#task-opts": "#task-menu",
};
// each popup placed where the user points, or at what they hover at that moment: the sweep points at each corner
const AT_POINT = ["#point-menu", "#ctx", "#tip", "#stage-pop", ".v3-palettes"];
// every popup the pages hold, the sweep's whole count
const EVERY = Object.keys(ANCHORED).length + AT_POINT.length;

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
w.site.withGoogle();

// each popup of the page now, by the sweep's name for it, and whether the shell places it
const inventory = (page) => page.evaluate(([sel, names]) => [...document.querySelectorAll(sel)].map((e) => ({
  name: names.find((n) => e.matches(n)) ?? (e.id ? "#" + e.id : e.className), placed: e.hasAttribute("data-side") })), [POPUP, [...Object.keys(ANCHORED), ...AT_POINT]]);

// the popup named opened with its anchor (or the point) at corner [right, bottom], as a user's opening opens it; its
// box and the window's, or why it could not be opened
async function openAt(page, name, corner) {
  return page.evaluate(async ([name, anchor, [right, bottom], VIEW]) => {
    const pop = document.querySelector(name), wait = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    if (!pop) return { missing: true };
    // what opened it shown, as the state that offers it would show it
    const shown = [];
    for (let e = anchor ? document.querySelector(anchor) : pop; e && e !== document.body; e = e.parentElement) if (e.hidden) { e.hidden = false; shown.push(e); }
    for (let e = pop; e && e !== document.body; e = e.parentElement) if (e.hidden && !e.matches("details:not([open]) *")) { e.hidden = false; shown.push(e); }
    if (!pop.innerText.trim()) pop.append(Object.assign(document.createElement("div"), { className: "sweep-filler", textContent: "An item of the popup\nAnother item\nA third" }));
    let pin = null;
    if (anchor) {
      pin = document.querySelector(anchor);
      for (const [k, v] of Object.entries({ position: "fixed", [right ? "right" : "left"]: "2px", [bottom ? "bottom" : "top"]: "2px", [right ? "left" : "right"]: "auto", [bottom ? "top" : "bottom"]: "auto", "z-index": "50" })) pin.style.setProperty(k, v, "important");
    }
    const details = pop.closest("details");
    if (details) details.open = true; else if (pop.popover) pop.showPopover(); else pop.hidden = false;
    if (!anchor) (await import("/web/placement.js")).popup(pop).at({ x: right ? VIEW.width - 2 : 2, y: bottom ? VIEW.height - 2 : 2 });
    await wait();
    const r = pop.getBoundingClientRect(), seen = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, visible: pop.checkVisibility(), side: pop.dataset.side,
      vw: document.documentElement.clientWidth, vh: document.documentElement.clientHeight };
    if (details) details.open = false; else if (pop.popover) pop.hidePopover(); else pop.hidden = true;
    pop.querySelector(".sweep-filler")?.remove();
    if (pin) for (const k of ["position", "left", "right", "top", "bottom", "z-index"]) pin.style.removeProperty(k);
    for (const e of shown) e.hidden = true;
    return seen;
  }, [name, ANCHORED[name] ?? null, corner, VIEW]);
}

const covered = new Set();
async function sweep(page, where) {
  await idle(page);
  const found = await inventory(page);
  check(found.every((p) => p.placed), `${where}: every popup the page holds is placed by the shell`, found.filter((p) => !p.placed));
  check(found.every((p) => p.name in ANCHORED || AT_POINT.includes(p.name)), `${where}: and each is one the sweep knows`, found.map((p) => p.name));
  for (const name of new Set(found.map((p) => p.name))) {
    for (const corner of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const r = await openAt(page, name, corner);
      const inside = r.visible && r.left >= MARGIN - 0.5 && r.top >= MARGIN - 0.5 && r.right <= r.vw - MARGIN + 0.5 && r.bottom <= r.vh - MARGIN + 0.5;
      check(inside, `${where}: ${name}, opened from the ${corner[1] ? "bottom" : "top"} ${corner[0] ? "right" : "left"}, lies inside the window`, r);
    }
    covered.add(name);
  }
}

for (const study of ["fixture", "nor", "vascular", "shelves", "viewer"]) {
  // a visitor who chose to go on anonymously, whom the avatar's tip waits for
  const device = w.device().welcomed("anonymous").with({ viewport: VIEW });
  const page = await device.opens(study, { until: "title" });
  await page.waitForFunction(() => document.querySelector("#study-list a"));
  if (study !== "fixture") await page.waitForFunction(() => document.querySelector("[data-study-panel]"));
  await sweep(page, study);
  await device.close();
}
{
  const device = w.device().welcomed("anonymous").with({ viewport: VIEW });
  const page = await device.opensSetup("fixture", { until: "title" });
  await page.waitForFunction(() => document.querySelector("#study-list a"));
  await sweep(page, "Study Setup");
  await device.close();
}
mustHold(covered.size === EVERY, `the sweep opened every popup the pages hold, ${EVERY} of them`, [...covered]);
await browser.close();
server.close();
