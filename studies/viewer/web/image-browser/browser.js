// The Image Viewer's own image browser (req/viewer/image-browser), in a frame of its own in the Open Image dialog: a link
// to the store pasted, a folder's subfolders and images listed, down into a subfolder, back by the trail, and Up to the
// folder holding the one listed. The shell draws the rows and opens what is chosen; a folder is known here by the ref the
// shell gave it.
/** @import { BrowserOpened, BrowserShell } from "../../../../web/study/study_contract.js" */
/** @typedef {{ ref: string, name: string }} Crumb */
/**
 * @typedef {object} Given
 * @property {(selector: string) => HTMLElement | null} $
 * @property {(el: Element, ...children: Node[]) => void} redraw
 * @property {(kind: string, answer: (p: never) => unknown) => void} answers
 * @property {BrowserShell} browser
 */

/** @param {Given} shell */
export function mount({ $, redraw, answers, browser }) {
  // the folders from the one the link gave, or the highest Up reached, down to the one listed
  /** @type {Crumb[]} */
  let trail = [];
  const link = /** @type {HTMLInputElement} */ ($("#viewer-link")), path = /** @type {HTMLElement} */ ($("#viewer-path")), list = /** @type {HTMLElement} */ ($("#viewer-trail"));
  const go = /** @type {HTMLButtonElement} */ ($("#viewer-go")), up = /** @type {HTMLButtonElement} */ ($("#viewer-up"));
  let held = false;
  const drawTrail = () => {
    path.hidden = held || !trail.length;
    redraw(list, ...trail.map((t, k) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: t.name });
      b.onclick = () => { trail = trail.slice(0, k + 1); show(); };
      return b;
    }));
    list.scrollLeft = list.scrollWidth;
  };
  // the folder at the trail's end listed
  function show() {
    drawTrail();
    browser.show(trail.map((t) => t.ref));
  }
  async function follow() {
    const said = await browser.link(link.value.trim());
    if (said.kept) return;
    trail = said.folder ? [said.folder] : [];
    if (said.folder) show(); else drawTrail();
  }
  // Up: within the trail, the folder above; at its top, the folder the store says holds it
  async function upward() {
    if (trail.length > 1) { trail.pop(); return show(); }
    const top = trail[0];
    if (!top) return;
    const { folder } = await browser.up(top.ref);
    if (!folder) return;
    trail = [folder]; show();
  }
  /** @param {boolean} on  the store asks the site to wait, and nothing here calls it */
  const hold = (on) => { held = link.disabled = go.disabled = up.disabled = on; drawTrail(); };
  go.onclick = follow;
  up.onclick = upward;
  link.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); follow(); } });
  answers("browser.opened", /** @param {BrowserOpened} p */ (p) => {
    link.placeholder = p.words.placeholder; link.setAttribute("aria-label", p.words.label); link.dataset.help = p.words.hint;
    hold(p.held);
    // a row opened from the listing goes down into it
    if (p.folder) { trail = [...trail, p.folder]; show(); return {}; }
    if (p.kept) { drawTrail(); return {}; }
    link.value = p.link ?? "";
    // a link that named a folder starts the trail; opened bare, the last pasted, a folder's listed at once
    if (p.linked) { if (!trail.some((t) => t.ref === p.linked)) trail = [{ ref: p.linked, name: "Folder" }]; show(); return {}; }
    trail = []; drawTrail();
    return {};
  });
  answers("browser.held", /** @param {{ on: boolean }} p */ ({ on }) => { hold(on); return {}; });
  answers("browser.online", () => { if (trail.length) show(); return {}; });
  return {};
}
