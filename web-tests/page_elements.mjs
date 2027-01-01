// Each of the shell-states elements ({name, select, control, box}) as the page shows it, and where it is: on, off,
// held, folded or gone, as dev/tools/build/shell_states.py names what an element shows (req/checks/shell-states).
//   const now = await read(page, elements);   {name: {seen, box}}
// One the page does not hold is sought in the study's panels, each in a frame of its own (page_panel.mjs), its box where that
// frame puts it, gone where the frame does not show.
// The elements go in and the answer comes back as JSON text: Playwright's own serialisation of a few hundred objects costs
// several times the reading itself, at every state of every path.
import { panels } from "./page_panel.mjs";
export async function read(page, elements) {
  const now = await readIn(page, elements), away = elements.filter((e) => !now[e.name].there);
  for (const [which, own] of away.length ? await panels(page) : []) {
    const at = await page.evaluate((k) => { const f = document.querySelector(`#${k}-panel iframe`), r = f.getBoundingClientRect(); return f.checkVisibility() && { x: r.x, y: r.y }; }, which);
    for (const [name, r] of Object.entries(await readIn(own, away))) {
      if (r.there) now[name] = at && r.box ? { ...r, box: { ...r.box, x: r.box.x + at.x, y: r.box.y + at.y } } : { seen: "gone", box: null };
    }
  }
  return now;
}
const readIn = async (page, elements) => JSON.parse(await page.evaluate((els) => JSON.stringify(Object.fromEntries(JSON.parse(els).map((e) => {
  const el = document.querySelector(e.select);
  if (!el) return [e.name, { seen: "gone", box: null }];
  const shown = el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true });
  // held: what the page marks as needing the internet while offline (req/shell/offline/default)
  const held = el.getAttribute("aria-disabled") === "true" && el.dataset.onlineTitle !== undefined;
  const off = el.matches(":disabled") || (!held && el.getAttribute("aria-disabled") === "true");
  const seen = !shown ? "gone" : e.box && el.classList.contains("folded") ? "folded" : held ? "held" : e.control && off ? "off" : "on";
  const r = el.getBoundingClientRect();
  return [e.name, { there: true, seen, box: shown ? { x: r.x, y: r.y, w: r.width, h: r.height } : null }];
}))), JSON.stringify(elements)));
