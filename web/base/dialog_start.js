// req/shell/dialogs/first-focus: a modal dialog opens with the keyboard where its markup says, data-starts: that
// control, or the control chosen in that list, else its first; a list with none yet starts on the dialog's cancel and
// gives the keyboard to its first item as it comes, until the person acts in the dialog. Escape runs the control
// data-cancel names, as a click would, or nothing where it says "none". The start shows no tip until the person
// moves there.
import { FOCUSABLE, usable } from "./focus_return.js";
import { focusQuietly } from "./help.js";

/** @param {HTMLDialogElement} d */
const cancelOf = (d) => /** @type {HTMLElement | null} */ (d.dataset.cancel && d.dataset.cancel !== "none" ? d.querySelector(d.dataset.cancel) : null);

/**
 * @param {HTMLDialogElement} d
 * @returns {HTMLElement | null}
 */
function startOf(d) {
  const s = /** @type {HTMLElement | null} */ (d.dataset.starts ? d.querySelector(d.dataset.starts) : null);
  if (usable(s) && /** @type {HTMLElement} */ (s).matches(FOCUSABLE)) return s;
  const list = usable(s) ? [.../** @type {NodeListOf<HTMLElement>} */ (/** @type {HTMLElement} */ (s).querySelectorAll(FOCUSABLE))].filter(usable) : [];
  const first = list.find((el) => el.getAttribute("aria-selected") === "true") || list[0];
  if (first) return first;
  const cancel = cancelOf(d);
  return usable(cancel) ? cancel : null;
}

/** @param {HTMLDialogElement} d */
function start(d) {
  const put = () => { const to = startOf(d); if (to && document.activeElement !== to) focusQuietly(to); };
  // the keyboard gone into a frame of the dialog's: the person acted there, which a press in a frame does not tell here
  const inFrame = () => document.activeElement instanceof HTMLIFrameElement && d.contains(document.activeElement);
  const watch = new MutationObserver(() => { if (inFrame()) stop(); else put(); });
  const stop = () => {
    watch.disconnect();
    for (const t of ["keydown", "pointerdown"]) d.removeEventListener(t, stop, true);
    d.removeEventListener("close", stop);
  };
  for (const t of ["keydown", "pointerdown"]) d.addEventListener(t, stop, true);
  d.addEventListener("close", stop);
  watch.observe(d, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "disabled", "aria-selected"] });
  put();
}

export function dialogStart() {
  new MutationObserver((changes) => {
    for (const c of changes) {
      const d = /** @type {HTMLDialogElement} */ (c.target);
      if (d.localName === "dialog" && c.oldValue === null && d.open && d.matches(":modal")) start(d);
    }
  }).observe(document.body, { subtree: true, attributeFilter: ["open"], attributeOldValue: true });

  document.addEventListener("cancel", (e) => {
    const d = /** @type {HTMLDialogElement} */ (e.target);
    if (d.localName !== "dialog" || !d.dataset.cancel) return;
    e.preventDefault();
    const cancel = cancelOf(d);
    if (usable(cancel)) /** @type {HTMLElement} */ (cancel).click();
  }, true);
}
