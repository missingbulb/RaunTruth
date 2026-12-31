// The page's log of what the user does and what goes wrong (req/shell/report/action-log), as a page keeps it: its clientLog,
// fed by the page's controls, each by its fixed name, the errors nothing caught, and what its code warns of.
import { clientLog } from "./client_log.js";
import { installErrorCapture, redact } from "./error_capture.js";
import { controlName } from "./control_name.js";
import { SHELL_CODES } from "./log_codes.js";
import { work } from "./pending.js";
/** @import { LogPage } from "./client_log.js" */
// the log as Settings lists it among what is kept on this device only, to clear
export const LOG_ENTRY = "rauntruth-log";
export const LOG_LABEL = "Your actions, errors and usage counts here, for a problem report";
// the log the page kept before, one key in the browser, retired
const RETIRED = "rauntruth-actions";

// a message's first words, a file's name in them masked: what the log keeps of a warning or of the status line
/** @param {string} text */
const gist = (text) => redact(text.split(/[:\n]/)[0]).replace(/[^\s"“”]+\.[A-Za-z][\w]{1,4}\b/g, "…").slice(0, 60);

/** @param {{ page: LogPage, version?: string, store?: string, codes?: { [code: string]: string } }} o store: the remote store's short name, as its codes say it; codes: the storage systems' own (storeCodes) */
export function actionLog({ page, version = "", store = "", codes = {} }) {
  try { localStorage.removeItem(RETIRED); } catch { /* no storage */ }
  const browser = (navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|Safari)\/(\d+)/) || []).slice(1).join(" ");
  const log = clientLog({ page, codes: { ...SHELL_CODES, ...codes }, store, version, browser, track: (p) => work.during(p, "the log's write", { quiet: true }) });
  installErrorCapture((thrown, src) => log.error(thrown, { src }));
  // what the page's code warns of, by its first words, which name no file: the detail after them stays in the console
  // aside(what): a warning in the console alone, of what a code of its own already tells the log
  const warns = console.warn.bind(console), aside = (/** @type {string} */ what) => warns(what);
  for (const level of /** @type {const} */ (["warn", "error"])) {
    const was = console[level].bind(console);
    console[level] = (...a) => { was(...a); if (typeof a[0] === "string") log.add(level === "warn" ? "console.warn" : "console.error", gist(a[0])); };
  }
  // what the user does with the page's controls, by their fixed names, never what they type
  /** @param {Document | HTMLElement} [root] */
  function watch(root = document) {
    root.addEventListener("click", (e) => {
      const el = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest?.("button, a, summary, [role=tab], [role=menuitem], canvas"));
      if (!el) return;
      if (el.tagName === "CANVAS") return log.count("click.image");
      log.add("click", controlName(el));
    }, true);
    root.addEventListener("contextmenu", (e) => { if (/** @type {Element} */ (e.target).tagName === "CANVAS") log.count("contextmenu.image"); }, true);
    root.addEventListener("change", (e) => {
      const el = /** @type {HTMLInputElement | HTMLSelectElement} */ (e.target);
      if (!el.matches?.("input, select")) return;
      const what = controlName(el);
      const on = /** @type {HTMLInputElement} */ (el).checked;
      if (el.type === "checkbox" || el.type === "radio") log.add(on ? "tick" : "untick", what);
      // a list whose options are the user's own is marked, or inside a mark, and what was chosen of it is not told
      else if (el.tagName === "SELECT") log.add("choose", el.closest("[data-log]") ? what : `${what} = ${el.value}`);
      else if (el.type === "range" || el.type === "number" || el.type === "color") log.add("set", `${what} = ${el.value}`);
      else if (el.type === "file") log.add("file", what);
      else log.add("change", what);
    }, true);
  }
  // what the status line said in red: the page telling the person of something it handled, a line of the log and no error
  /** @param {string} text */
  const toldRed = (text) => log.add("status.red", gist(text.replace(/^Error:\s*/, "")));
  return Object.assign(log, { watch, toldRed, aside });
}
/** @typedef {ReturnType<typeof actionLog>} PageLog */
