// How a page looks, read so two readings can be compared exactly: for every element, the computed style of the element
// and of its ::before and ::after where they draw something, each as its sorted "property:value" lines. Custom properties
// are left out: Chromium lists them in no stable order, and what they say shows in the properties that use them. What
// VOLATILE of page_snapshot.mjs leaves out is left out here too, with the empty view's plug, whose size is chosen afresh.
// An element carrying offscreen, the browser's reading of what is scrolled out of view (a class VOLATILE leaves out),
// leaves out the pause that class sets on its animations.
// A value equal to what the same tag computes in a page with no stylesheet is left out of its element's lines and
// kept once in `plain`, so a reading of a whole page stays small; a value that moves from or to it still shows.
// Read once still(page) holds: a motion under way reads differently each time. A motion that never ends, a pulse or a
// spinner, is taken back to the start of its run as it is read, where every reading meets it.
//   await still(page); const { plain, elements } = await styles(page);   elements: { path: { "": [...], "::before": [...] } }
import { VOLATILE } from "./page_snapshot.mjs";

export const SKIPPED = [...VOLATILE.subtrees, "#empty"];

// nothing running that ends, over three frames in a row: an animation held at its end, or paused out of view, is still
export const still = (page) => page.waitForFunction(() => {
  const moving = document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity);
  window.stillFrames = moving ? 0 : (window.stillFrames || 0) + 1;
  if (window.stillFrames < 3) return false;
  window.stillFrames = 0;
  return true;
}, null, { polling: "raf" });
// the browser's own look of each tag, read once a run in a page of its own holding no stylesheet
const PLAIN = {};
async function plainOf(page, tags) {
  const missing = tags.filter((t) => !PLAIN[t]);
  if (!missing.length) return;
  const blank = await page.context().browser().newPage();
  try {
    Object.assign(PLAIN, await blank.evaluate((tags) => Object.fromEntries(tags.map((tag) => {
      const e = document.body.appendChild(document.createElement(tag)), cs = getComputedStyle(e), out = [];
      for (let i = 0; i < cs.length; i++) if (!cs[i].startsWith("--")) out.push(`${cs[i]}:${cs.getPropertyValue(cs[i])}`);
      e.remove();
      return [tag, out.sort()];
    })), missing));
  } finally { await blank.close(); }
}

export async function styles(page) {
  const tags = await page.evaluate(() => [...new Set([...document.querySelectorAll("*")].map((e) => e.localName))]);
  await plainOf(page, tags);
  const plain = Object.fromEntries(tags.map((t) => [t, PLAIN[t]]));
  const elements = await page.evaluate(([SKIPPED, plain]) => {
    for (const a of document.getAnimations()) if (a.playState === "running" && a.effect?.getComputedTiming().endTime === Infinity) a.currentTime = 0;
    const lines = (cs) => {
      const out = [];
      for (let i = 0; i < cs.length; i++) { const p = cs[i]; if (!p.startsWith("--")) out.push(`${p}:${cs.getPropertyValue(p)}`); }
      return out.sort();
    };
    const elements = {}, own = Object.fromEntries(Object.entries(plain).map(([t, l]) => [t, new Set(l)]));
    const name = (el) => {
      const i = el.parentElement ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName).indexOf(el) : 0;
      return el.tagName.toLowerCase() + (el.id ? "#" + el.id : `[${i}]`);
    };
    const walk = (el, at) => {
      if (["HEAD", "SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"].includes(el.tagName) || SKIPPED.some((s) => el.matches(s))) return;
      const here = at + "/" + name(el), mine = own[el.localName] ?? new Set(), read = {};
      const kept = el.classList.contains("offscreen") ? (l) => !mine.has(l) && !l.startsWith("animation-play-state:") : (l) => !mine.has(l);
      read[""] = lines(getComputedStyle(el)).filter(kept);
      for (const pseudo of ["::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (cs.content !== "none" && cs.content !== "normal") read[pseudo] = lines(cs).filter(kept);
      }
      elements[here] = read;
      for (const c of el.children) walk(c, here);
    };
    walk(document.documentElement, "");
    return elements;
  }, [SKIPPED, plain]);
  return { plain, elements };
}
