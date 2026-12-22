// req/shell/dialogs/close-as-opened, where the engine cannot move a height to a part's own (auto): the stylesheet
// fades a fold in, and this draws its height out and in, with the stylesheet's own height transition, so that wherever
// that transition is off (animations off, reduced motion, a box folding) the height changes at once here too; and it
// keeps a part being hidden displayed, fading, as it goes, which no stylesheet can where the engine transitions no
// display (Firefox).
const FOLDS = "[data-fold], #gt-tasks .task-body";
// what the stylesheet opens and closes by a clip, which it moves itself while the part is displayed: kept so as it goes
const CLIPPED = "#edit-history";

export function foldMotion() {
  if (CSS.supports("interpolate-size", "allow-keywords")) return;
  // the height each fold was last laid out at: once its hidden is set the stylesheet has already put it at 0
  const last = new WeakMap(), shown = new WeakMap(), runs = new WeakMap(), held = new WeakSet();
  const sizes = new ResizeObserver((seen) => {
    for (const s of seen) {
      if (runs.has(s.target)) continue;
      const style = getComputedStyle(s.target);
      last.set(s.target, style.height);
      if (style.display !== "none") shown.set(s.target, style.display);
    }
  });
  /** @param {Node} root */
  const watch = (root) => {
    if (/** @type {Element} */ (root).matches?.(`${FOLDS}, ${CLIPPED}`)) sizes.observe(/** @type {Element} */ (root));
    for (const f of /** @type {ParentNode} */ (root).querySelectorAll?.(`${FOLDS}, ${CLIPPED}`) || []) sizes.observe(f);
  };
  watch(document);

  /** @param {HTMLElement} f */
  function hold(f) {
    f.style.setProperty("--fold-display", shown.get(f) || "block");
    f.dataset.foldGoing = "";
    held.add(f);
  }

  /** @type {WeakMap<HTMLElement, object>} */
  const clips = new WeakMap();
  /** @param {HTMLElement} f */
  function clip(f) {
    const mine = {};
    clips.set(f, mine);
    if (!f.hidden) { if (held.delete(f)) release(f); return; }
    hold(f);
    Promise.allSettled(f.getAnimations().map((a) => a.finished)).then(() => { if (clips.get(f) === mine && held.delete(f)) release(f); });
  }

  /** @param {HTMLElement} f */
  function fold(f) {
    const run = runs.get(f), from = run ? getComputedStyle(f).height : last.get(f) ?? "0px";
    const fade = run ? getComputedStyle(f).opacity : "1";
    run?.cancel();
    if (held.delete(f)) release(f);
    const style = getComputedStyle(f), to = style.height, timing = heightTiming(style);
    if (!timing || from === to || !from.endsWith("px") || !to.endsWith("px")) return;
    const going = f.hidden;
    if (going) hold(f);
    const a = f.animate(going ? { height: [from, to], opacity: [fade, "0"] } : { height: [from, to] }, timing);
    runs.set(f, a);
    const over = () => {
      if (runs.get(f) !== a) return;
      runs.delete(f);
      if (held.delete(f)) release(f);
      last.set(f, getComputedStyle(f).height);
    };
    a.onfinish = a.oncancel = over;
  }

  new MutationObserver((changes) => {
    const moved = new Set();
    for (const c of changes) {
      if (c.type === "childList") { for (const n of c.addedNodes) watch(n); continue; }
      const t = /** @type {HTMLElement} */ (c.target);
      if (c.attributeName === "hidden" && t.matches("[data-fold]")) moved.add(t);
      else if (c.attributeName === "hidden" && t.matches(CLIPPED)) clip(t);
      else if (c.attributeName === "class" && t.matches("#gt-tasks li") && t.classList.contains("now") !== /(^|\s)now(\s|$)/.test(c.oldValue || "")) {
        const body = t.querySelector(":scope > .task-body");
        if (body) moved.add(body);
      }
    }
    for (const f of moved) fold(f);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class"], attributeOldValue: true });
}

/** @param {HTMLElement} f */
function release(f) {
  delete f.dataset.foldGoing;
  f.style.removeProperty("--fold-display");
}

// the duration, delay and easing of the height transition a computed style asks for, or null for none
/**
 * @param {CSSStyleDeclaration} style
 * @returns {{duration: number, delay: number, easing: string} | null}
 */
function heightTiming(style) {
  const list = /** @param {string} v */ (v) => v.split(/,(?![^(]*\))/).map((x) => x.trim());
  const props = list(style.transitionProperty), i = props.findIndex((p) => p === "height" || p === "all");
  if (i < 0) return null;
  const at = /** @param {string} v */ (v) => { const l = list(v); return l[i % l.length]; };
  const ms = /** @param {string} v */ (v) => parseFloat(v) * (v.endsWith("ms") ? 1 : 1000);
  const duration = ms(at(style.transitionDuration));
  return duration > 0 ? { duration, delay: ms(at(style.transitionDelay)), easing: at(style.transitionTimingFunction) } : null;
}
