// The study page's view state and its model, watched (req/shell/study/watched): a control names what it shows of one
// snapshot (select) and how to show it (draw), and is drawn at the end of the event, once, only when what it selected
// changed. The shell builds one per study mount; a study reaches it as shell.watched.

import { memo, shallow, watching } from "../base/watching.js";
/** @import { Watched, Snapshot, ShellView, GtWhy, GtAction, PageValues } from "./study_contract.js" */
/** @import { Fields } from "../base/watching.js" */
import { firstView, isShells, isShellsAlone } from "./view_writers.js";
export { memo, shallow };

// model(): the log's model; blank(): whether nothing has been counted or marked in it; read(): the model of the document shown
// read-only, or null; page(): a frozen copy of the page's state; declared: the study's own keys and their first
// values; signal: the study's lifetime, which every watch ends with unless given its own
/**
 * @template {object} View
 * @template Model
 * @param {{ model: () => Model | null, blank?: () => boolean, read?: () => Model | null, page: () => Readonly<PageValues>, declared?: View, signal?: AbortSignal }} opts
 */
export function watchedState({ model, blank = () => false, read = () => null, page, declared = /** @type {View} */ ({}), signal }) {
  /** @param {object} keys */
  const notShells = (keys) => { for (const k of Object.keys(keys)) if (isShells(k)) throw new Error(`view state "${k}" is the shell's`); };
  notShells(declared);

  /** @typedef {Snapshot<View, Model>} Snap */
  let /** @type {ShellView<Model>} */ ui = /** @type {ShellView<Model>} */ (Object.freeze(firstView())), /** @type {Readonly<View>} */ study = Object.freeze({ ...declared });
  let /** @type {GtWhy | null} */ why = null, /** @type {GtAction | null} */ action = null, /** @type {Snap | null} */ snap = null;

  const { watch, watchEach, flush, touch, stats } = watching({ snapshot: get, signal, touched: () => { snap = null; }, settled: () => { if (why !== null) { why = null; action = null; snap = null; } } });

  /** @returns {Snap} */
  function get() {
    if (!snap) {
      const m = model(), r = read();
      snap = Object.freeze({ model: m, shown: ui.preview ?? m, read: r, result: r ?? (blank() ? null : m), why, action, ui, study, page: page() });
    }
    return snap;
  }

  /**
   * @param {Fields} patch
   * @param {boolean} byShell
   */
  function write(patch, byShell) {
    /** @type {Fields} */
    let u = ui, s = /** @type {Fields} */ (study);
    for (const [k, v] of Object.entries(patch)) {
      if (isShells(k)) {
        if (isShellsAlone(k) && !byShell) throw new Error(`view state "${k}" is written by the shell alone`);
        if (!shallow(u[k], v)) u = { ...u, [k]: v };
      } else if (Object.hasOwn(study, k)) {
        if (!shallow(s[k], v)) s = { ...s, [k]: v };
      } else throw new Error(`view state "${k}" is not declared`);
    }
    if (u === ui && s === study) return;
    stats.sets++;
    ui = /** @type {ShellView<Model>} */ (Object.freeze(u)); study = /** @type {Readonly<View>} */ (Object.freeze(s));
    touch();
  }

  // the log changed: why, as the log says it, and the action where one was acted; a preview ends with it
  /**
   * @param {GtWhy} w
   * @param {GtAction | null} [a]
   */
  function logged(w, a) {
    why = w; action = w === "act" ? a ?? null : null;
    if (ui.preview !== null) ui = Object.freeze({ ...ui, preview: null });
    touch();
  }

  // keys of the study's own that come later, from its code in the sandbox, each at its first value; those of a study
  // started again are back at it
  /** @param {Fields} keys */
  function declare(keys) {
    notShells(keys);
    study = Object.freeze({ ...study, ...keys });
    touch();
  }

  /** @type {Watched<View, Model>} */
  const forStudies = Object.freeze({ get, set: (/** @type {Fields} */ patch) => write(patch, false), watch, watchEach, flush, memo, shallow, stats });
  return { ...forStudies, forStudies, declare, setByShell: (/** @type {Partial<ShellView<Model>>} */ patch) => write(patch, true), logged, touch };
}
