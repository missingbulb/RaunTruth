// How it works: reads every element's computed style inside the page, again under forced :hover, :active and :focus
// over DevTools, as sorted property lines compared with an earlier recording by style_diff.py; recording, not a gate.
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
// forced(page) reads the view again with every element under a forced :hover, :active (with :hover) and :focus (with
// :focus-visible and :focus-within), and with every control disabled but the one holding the focus, keeping of each
// reading only the elements whose looks differ from the view read the same way at rest. It reads only the elements some
// rule naming one of those states can style, which a state changes first; what they pass on to their children follows. Each is read with the page's
// motion off, so what a state changes shows at its end at once and no transition's end reaches the page's own code;
// the states are forced through Chromium's own devtools, so another engine has none to read.
//   await still(page); const { plain, elements } = await styles(page);   elements: { path: { "": [...], "::before": [...] } }
//   const { hover, active, focus, disabled } = await forced(page) ?? {};   each as styles gives it, its elements fewer
import { VOLATILE } from "./page_snapshot.mjs";
import { panels } from "../page_panel.mjs";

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

// the page's elements, and those of the study's panels in their own frames, whose forced states are not read: a frame of
// another process has a DevTools session of its own
export async function styles(page, how = {}) {
  const { plain, elements } = await stylesOf(page, page, how);
  for (const [which, own] of how.states ? [] : await panels(page)) {
    const read = await stylesOf(page, own, how);
    Object.assign(plain, read.plain);
    for (const [at, lines] of Object.entries(read.elements)) elements[`/${which}-panel${at}`] = lines;
  }
  return { plain, elements };
}
async function stylesOf(top, page, { disabled = false, states = false }) {
  const tags = await page.evaluate(() => [...new Set([...document.querySelectorAll("*")].map((e) => e.localName))]);
  await plainOf(top, tags);
  const plain = Object.fromEntries(tags.map((t) => [t, PLAIN[t]]));
  const elements = await page.evaluate(([SKIPPED, plain, disabled, states]) => {
    // disabled and put back within this one task, before the page's own code runs again
    const held = disabled ? [...document.querySelectorAll("button, input, select, textarea, fieldset")].filter((e) => !e.disabled && e !== document.activeElement) : [];
    for (const e of held) e.disabled = true;
    // with states, only the elements a rule naming a state can style: each such rule's subject, matched with its states
    // taken as true (and, under :not(), as false); a nested rule read under its parent's selector
    const STATE = /:(?:hover|active|focus-visible|focus-within|focus|disabled|enabled)(?![\w-])/g;
    const neutral = (sel) => {
      let out = "", nots = [];
      for (let i = 0; i < sel.length; i++) {
        if (sel.startsWith(":not(", i)) { nots.push(0); out += ":not("; i += 4; continue; }
        const m = /^:(?:hover|active|focus-visible|focus-within|focus|disabled|enabled)(?![\w-])/.exec(sel.slice(i));
        if (m) { out += nots.length ? ":not(*)" : ":is(*)"; i += m[0].length - 1; continue; }
        if (nots.length && sel[i] === "(") nots[nots.length - 1]++;
        if (nots.length && sel[i] === ")") { if (nots[nots.length - 1]) nots[nots.length - 1]--; else nots.pop(); }
        out += sel[i];
      }
      return out.replace(/::[\w-]+(\([^)]*\))?/g, "");
    };
    const subjects = new Set();
    const scan = (rules, parent) => {
      for (const r of rules) {
        let sel = r.selectorText;
        if (sel !== undefined && parent) sel = sel.includes("&") ? sel.replaceAll("&", `:is(${parent})`) : `:is(${parent}) ${sel}`;
        if (sel !== undefined && STATE.test(sel)) {
          STATE.lastIndex = 0;
          for (const e of document.querySelectorAll(neutral(sel))) subjects.add(e);
        }
        STATE.lastIndex = 0;
        if (r.cssRules) scan(r.cssRules, sel ?? parent);
      }
    };
    if (states) for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) scan(sheet.cssRules, null);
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
      if (states && !subjects.has(el)) { for (const c of el.children) walk(c, here); return; }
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
    for (const e of held) e.disabled = false;
    return elements;
  }, [SKIPPED, plain, disabled, states]);
  return { plain, elements };
}

const FORCED = { hover: ["hover"], active: ["active", "hover"], focus: ["focus", "focus-visible", "focus-within"] };
// of a reading, the elements whose looks differ from the same view at rest
const props = (lines) => new Map((lines ?? []).map((l) => [l.slice(0, l.indexOf(":")), l]));
// what moved between two readings at rest moved on its own: each state's reading holds rest's value for it
const moved = (rest, again) => Object.fromEntries(Object.entries(rest.elements).map(([path, read]) => [path, Object.fromEntries(Object.entries(read)
  .map(([pseudo, lines]) => { const was = props(lines), now = props(again.elements[path]?.[pseudo]); return [pseudo, [...was.keys()].filter((k) => was.get(k) !== now.get(k))]; })
  .filter(([, keys]) => keys.length))]).filter(([, read]) => Object.keys(read).length));
const settle = (read, rest, moving) => moving ? Object.fromEntries(Object.entries(read).map(([pseudo, lines]) => {
  const was = props(rest?.[pseudo]), keys = new Set(moving[pseudo] ?? []);
  return [pseudo, lines.map((l) => { const k = l.slice(0, l.indexOf(":")); return keys.has(k) && was.has(k) ? was.get(k) : l; })];
})) : read;
const apart = (now, rest, moving) => ({ plain: now.plain, elements: Object.fromEntries(Object.entries(now.elements)
  .map(([path, read]) => [path, settle(read, rest.elements[path], moving[path])])
  .filter(([path, read]) => JSON.stringify(read) !== JSON.stringify(rest.elements[path]))) });

export async function forced(page) {
  if (page.context().browser().browserType().name() !== "chromium") return null;
  const motion = await page.evaluate(() => { const was = document.documentElement.dataset.motion ?? null; document.documentElement.dataset.motion = "off"; return was; });
  const cdp = await page.context().newCDPSession(page);
  try {
    const rest = await styles(page, { states: true }), out = {};
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: -1 }), nodes = [];
    const walk = (n) => { if (n.nodeType === 1) nodes.push(n.nodeId); for (const c of n.children ?? []) walk(c); };
    walk(root);
    // a node the page has dropped since the walk is not there to read
    const force = async (classes) => {
      const gone = (await Promise.all(nodes.map((nodeId) => cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: classes }).then(() => 0, () => 1))))
        .reduce((a, b) => a + b, 0);
      if (gone === nodes.length) throw new Error(`no element took the forced state ${classes}`);
    };
    const reads = {};
    for (const [state, classes] of Object.entries(FORCED)) {
      await force(classes);
      reads[state] = await styles(page, { states: true });
    }
    await force([]);
    const moving = moved(rest, await styles(page, { states: true }));
    reads.disabled = await styles(page, { disabled: true, states: true });
    for (const [state, read] of Object.entries(reads)) out[state] = apart(read, rest, moving);
    return out;
  } finally {
    await cdp.detach();
    // the page's looks brought up to date while its motion is still off, so nothing moves back from a forced state
    await page.evaluate((was) => { void document.body.offsetHeight; if (was === null) delete document.documentElement.dataset.motion; else document.documentElement.dataset.motion = was; }, motion);
  }
}
