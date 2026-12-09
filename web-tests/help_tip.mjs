import { orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
// What a [data-help] element's help shows while the pointer is over it (or, with focus: true, while it has the
// keyboard's focus): {text, side, inside, seen}, side "above", "below" or "right" by where the help's box is drawn against the
// element, inside whether that box lies 8 px inside the window, seen whether a modal dialog the page has open leaves it in
// sight (a modal dialog is drawn above all but what is within it); null text and side when no help shows. The help is
// the shell's tip box (#tip), placed as every popup is (req/shell/popups/placement).
export async function helpTip(page, selector, { focus = false } = {}) {
  // the keyboard's focus as a user tabbing to it gives it: on the element, Tab away and Shift+Tab back to it, since an
  // engine may count a script's focus, or a lone Shift, as no keyboard's
  if (focus) { await page.focus(selector); await page.keyboard.press("Tab"); await page.keyboard.press("Shift+Tab"); } else await page.hover(selector);
  await orMissed(page.waitForFunction(() => document.querySelector("#tip").checkVisibility(), null, { timeout: STEP }));
  return page.evaluate((s) => {
    const e = document.querySelector(s), t = document.querySelector("#tip"), shown = t.checkVisibility() && t.textContent === e.dataset.help;
    if (!shown) return { text: null, side: null, inside: null, seen: null };
    const r = e.getBoundingClientRect(), b = t.getBoundingClientRect();
    const side = b.bottom <= r.top + 0.5 ? "above" : b.top >= r.bottom - 0.5 ? "below" : b.left >= r.right - 0.5 ? "right" : "elsewhere";
    const inside = b.left >= 7.5 && b.top >= 7.5 && b.right <= innerWidth - 7.5 && b.bottom <= innerHeight - 7.5;
    const modal = document.querySelector("dialog:modal");
    return { text: t.textContent, side, inside, seen: !modal || modal.contains(t) };
  }, selector);
}

// whether any help shows now
export const anyHelp = (page) => page.evaluate(() => { const t = document.querySelector("#tip"); return t.checkVisibility() && [...document.querySelectorAll("[data-help]")].some((e) => e.dataset.help === t.textContent); });
