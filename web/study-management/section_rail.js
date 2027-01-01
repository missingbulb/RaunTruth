// Study Setup's rail (req/setup/aspects, req/setup/settings-page): Images & Models at its top, then the settings page's groups and their
// sections, drawn from the page's own sections. Choosing an entry shows its view and, for a section, scrolls it to the page's top, moves
// the keyboard to its heading and puts its address in the address bar; as the page scrolls, the rail marks the section the reader is in.
"use strict";
import { el } from "../base/dom.js";

// the share of the page's height down from its top that a section's top has passed when the reader is in it
const READING_LINE = 0.3;

/**
 * The views beside the rail: the image browser, or the settings page
 * @typedef {"images" | "page"} SetupView
 */

// rail: the rail's element; scroller: the settings page, which scrolls; still(): whether the page's motion is off; onView(view): show
// that view, the other hidden; onSection(id): a section asked for, by the rail or an address; onSeen(): the page has come to rest where
// the reader put it, not passing on its way to a section chosen; onLeft(): the reader has left the section they were in for another, by
// the rail
/**
 * @param {{ rail: HTMLElement, scroller: HTMLElement, still: () => boolean, onView: (view: SetupView) => void, onSection?: (id: string) => void, onSeen?: () => void,
 *   onLeft?: () => void }} deps
 */
export function sectionRail({ rail, scroller, still, onView, onSection, onSeen, onLeft }) {
  const cards = /** @type {HTMLElement[]} */ ([...scroller.querySelectorAll(".set-card[id]")]);
  const ids = new Set(cards.map((c) => c.id));
  // the settings page's entries drawn once the page is first shown, not while it waits hidden for a study
  let /** @type {HTMLAnchorElement[]} */ entries = [];
  const build = () => {
    if (entries.length || !cards.length) return;
    rail.append(...[...scroller.querySelectorAll(".set-group")].map((group) => {
      const g = el("div", { className: "rail-group" }, el("span", { className: "rail-stage", textContent: group.querySelector(".set-group-name")?.textContent ?? "" }),
        ...[...group.querySelectorAll(".set-card[id]")].map((c) => {
          const a = el("a", { href: `#${c.id}`, textContent: c.querySelector("h3")?.textContent ?? c.id });
          a.dataset.section = c.id;
          return a;
        }));
      g.dataset.stage = /** @type {HTMLElement} */ (group).dataset.stage ?? "";
      return g;
    }));
    entries = /** @type {HTMLAnchorElement[]} */ ([...rail.querySelectorAll("a[data-section]")]);
    shownAsCards();
  };
  // a section the study has nothing for is hidden, and its entry with it
  const shown = () => cards.filter((c) => !c.hidden);
  const shownAsCards = () => {
    for (const a of entries) { const off = !!cards.find((c) => c.id === a.dataset.section)?.hidden; if (a.hidden !== off) a.hidden = off; }
  };
  new MutationObserver(shownAsCards).observe(scroller, { subtree: true, attributeFilter: ["hidden"] });

  // the section the rail marks; the one chosen, until the page has brought it to its top; whether the mark stays on the one chosen until
  // the reader scrolls, and where the page came to rest with it
  let /** @type {string} */ current = "images", /** @type {string | null} */ held = null, pinned = false, framed = false, rest = 0;
  /** @param {string} id */
  function mark(id) {
    build();
    current = id;
    for (const a of entries) { if (a.dataset.section === id) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); }
    // the marked entry kept in the rail's sight, the rail alone scrolled
    const a = entries.find((e) => e.dataset.section === id);
    if (!a || rail.scrollHeight <= rail.clientHeight) return;
    const r = a.getBoundingClientRect(), box = rail.getBoundingClientRect();
    if (r.bottom > box.bottom) rail.scrollTop += r.bottom - box.bottom;
    else if (r.top < box.top) rail.scrollTop -= box.top - r.top;
  }
  const atEnd = () => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
  // the last section whose top has passed the reading line; the last of all once the page is at its end, the first while it is at its top
  function reading() {
    const on = shown();
    if (atEnd()) return on[on.length - 1]?.id ?? null;
    if (scroller.scrollTop <= 1) return on[0]?.id ?? null;
    const line = scroller.getBoundingClientRect().top + scroller.clientHeight * READING_LINE;
    let at = on[0]?.id ?? null;
    for (const c of on) if (c.getBoundingClientRect().top <= line) at = c.id;
    return at;
  }
  function spy() {
    framed = false;
    if (scroller.hidden) return;
    const at = reading();
    if (!at) return;
    // a section chosen holds the mark until the page has brought it to its top, or rests at its end short of it; a section above, the
    // page still on its way up from the end
    if (held) {
      const top = (scroller.querySelector(`#${CSS.escape(held)}`)?.getBoundingClientRect().top ?? 0) - scroller.getBoundingClientRect().top;
      if (Math.abs(top) > 1 && !(atEnd() && top > 0)) return;
      held = null; rest = scroller.scrollTop;
      return void onSeen?.();
    }
    // the page moved from where it came to rest, however the reader moved it (a scrollbar dragged says nothing else)
    if (pinned && Math.abs(scroller.scrollTop - rest) > 1) pinned = false;
    if (at !== current && !pinned) mark(at);
    onSeen?.();
  }
  scroller.addEventListener("scroll", () => { if (!framed) { framed = true; requestAnimationFrame(spy); } }, { passive: true });
  // the reader taking the scroll over lets go of the section chosen
  for (const type of ["wheel", "touchstart", "keydown"]) scroller.addEventListener(type, () => { held = null; pinned = false; }, { passive: true });

  // a section above the one chosen growing as it is drawn, while the page is on its way there, moves the way's end with it
  const growing = new ResizeObserver(() => { if (held && !scroller.hidden) scroller.querySelector(`#${CSS.escape(held)}`)?.scrollIntoView({ block: "start", behavior: still() ? "instant" : "smooth" }); });
  for (const c of cards) growing.observe(c);

  /**
   * A section shown at the page's top, or Images & Models; an address the page does not know shows Images & Models
   * @param {string} id
   * @param {{ focus?: boolean }} [options]
   */
  function go(id, { focus = true } = {}) {
    if (!ids.has(id) || cards.find((c) => c.id === id)?.hidden) { held = null; onView("images"); mark("images"); return; }
    held = id; pinned = true; mark(id);
    onView("page");
    const card = /** @type {HTMLElement} */ (scroller.querySelector(`#${CSS.escape(id)}`));
    card.scrollIntoView({ block: "start", behavior: still() ? "instant" : "smooth" });
    if (focus) card.querySelector("h3")?.focus({ preventScroll: true });
    onSection?.(id);
    spy();
  }
  rail.addEventListener("click", (e) => {
    const a = /** @type {HTMLAnchorElement | null} */ (/** @type {Element} */ (e.target).closest("a[data-section]"));
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const id = /** @type {string} */ (a.dataset.section);
    history.replaceState(history.state, "", `#${id}`);
    if (id !== current) onLeft?.();
    // Images & Models heads the rail: chosen, the rail and its folders are back at their top
    if (id === "images") for (const l of [rail, ...rail.querySelectorAll("[role=group]")]) l.scrollTop = 0;
    go(id);
  });

  return {
    go,
    // the view of Images & Models shown, as a folder in the rail is chosen
    images() { if (current !== "images") onLeft?.(); held = null; onView("images"); mark("images"); history.replaceState(history.state, "", "#images"); },
    // the settings page shown again, at the section it was left at
    spy,
    /** @param {string} id */
    has: (id) => ids.has(id),
    get current() { return current; },
  };
}
