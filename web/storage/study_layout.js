// Where a study keeps the files the shell finds by name (req/shell/study/layout): its study.json names none of them, and
// the study's id is its folder's name. The names are study_layout.json's, which the build and the lab read too.
import layout from "./study_layout.json" with { type: "json" };

/**
 * What a study's folder fixes of its study.json
 * @typedef {{ id: string, icon: string, poster: string }} StudyPlaces
 */
/**
 * Where a study that runs Python keeps it, its algorithms and its ground truth's actions
 * @typedef {typeof layout.python} PythonPlaces
 */
/**
 * The left bar's panels a study may have, and its image browser in the Open Image dialog, each run in a frame of its own (req/shell/study/sandbox/panels), and where its files are
 * @typedef {keyof typeof layout.panels} PanelName
 */
/** @typedef {{ [panel in PanelName]?: { module: string, markup: string, style?: string } }} PanelPlaces */
/**
 * @typedef {typeof layout.algorithms} AlgorithmFiles
 * @typedef {{ readonly kind?: string, readonly on?: boolean, readonly items?: readonly MenuNode[] }} MenuNode
 * @typedef {{ readonly retires?: { readonly keys?: readonly string[] } }} TipNode
 * @typedef {{ readonly key: string, readonly path?: string }} MeasureNode
 */
/**
 * What of a study's study.json the layout and the shell's defaults read
 * @typedef {{ python?: object, groundTruth?: object, page?: false, logic?: true, panels?: { readonly [panel in PanelName]?: { readonly style?: true } }, root?: string, phases?: readonly object[], files?: object, summary?: object,
 *   actions?: readonly object[], modelMenu?: readonly MenuNode[], tips?: readonly TipNode[], results?: { readonly measures: readonly MeasureNode[] } }} StudyJsonParts
 */
/**
 * A study's study.json, M, with what its folder fixes filled in
 * @template {StudyJsonParts} M
 * @typedef {Omit<M, "python" | "groundTruth" | "page" | "logic" | "panels"> & StudyPlaces & { page?: string, logic?: string, panels?: PanelPlaces, python?: M["python"] & PythonPlaces, algorithms?: AlgorithmFiles, groundTruth?: M["groundTruth"] & { actions: string } }} CompletedStudy
 */

// what the shell fills in where the study's study.json says nothing (req/shell/study/defaults)
/** @type {(c: MenuNode) => MenuNode} */
const menu = (c) => (c.kind === "toggle" ? { on: true, ...c } : c.items ? { ...c, items: c.items.map(menu) } : c);
/** @param {StudyJsonParts} m */
function defaulted(m) {
  return {
    phases: m.phases ?? (m.python ? layout.defaults.phases : []),
    files: { from: m.root ? layout.defaults.from.rooted : layout.defaults.from.rootless, ...m.files },
    summary: { mask: false, ...m.summary },
    ...(m.actions && { actions: m.actions.map((a) => ({ kind: "press", legend: false, ...a })) }),
    ...(m.modelMenu && { modelMenu: m.modelMenu.map(menu) }),
    ...(m.tips && { tips: m.tips.map((t) => (t.retires?.keys?.length ? { needs: ["keyboard"], ...t } : t)) }),
    ...(m.results && { results: { ...m.results, measures: m.results.measures.map((x) => (x.path ? x : { count: [x.key], ...x })) } }),
  };
}

// m, a study's study.json, with what its folder fixes filled in: its id, icon, poster and, unless it says it has none, page module, the module of
// its logic where it says it has one, the files of each panel it says it has, and for a study that runs Python, where its Python, its algorithms and its ground truth's actions are
/**
 * @template {StudyJsonParts} M
 * @param {M} m
 * @param {string} id
 * @returns {CompletedStudy<M>}
 */
export function complete(m, id) {
  const { page, ...said } = m;
  const out = /** @type {CompletedStudy<M>} */ (/** @type {unknown} */ ({ ...said, ...defaulted(m), id, icon: layout.icon, poster: layout.poster }));
  if (page !== false) out.page = layout.page.replace("{id}", id);
  if (m.logic) out.logic = layout.logic;
  if (m.panels) out.panels = Object.fromEntries(Object.entries(m.panels).map(([panel, has]) => {
    const { style, ...files } = layout.panels[/** @type {PanelName} */ (panel)];
    return [panel, has.style ? { ...files, style } : files];
  }));
  if (m.python) {
    out.python = { wheels: [], ...m.python, paths: layout.python.paths };
    out.algorithms = layout.algorithms;
    out.groundTruth = { ...m.groundTruth, actions: layout.truthActions };
  }
  return out;
}
