// Study Setup's Algorithm panel (req/setup/algorithm): the study's algorithm versions scored, the current algorithm and its scorer in
// pseudocode, and the development history as a timeline. Everything is the site's own, read the first time the panel is shown for a study
// in a visit (req/setup/algorithm/history), and never before.
"use strict";
import { work } from "../../base/pending.js";
import { redraw } from "../../base/redrawn.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */

/**
 * A version in the study's development history: its counts by name among the rest
 * @typedef {{ key: string, date?: string, idea?: string, lab_grade?: { f1?: number | null, judged_by?: string }, [count: string]: unknown }} HistoryVersion
 */
/** @typedef {{ versions?: HistoryVersion[], pseudocode?: { algorithm?: string, scorer?: string } }} DevelopmentHistory */
/**
 * The versions' scores against the owner's models, and what they were measured on
 * @typedef {{ measured?: unknown, versions?: Record<string, { precision?: unknown, recall?: unknown }> }} AlgorithmMetrics
 */
/** @typedef {{ key: string, title?: string, default?: boolean }} ListedAlgorithm */
/**
 * What the panel draws, each null or absent where the study publishes none
 * @typedef {{ history?: DevelopmentHistory | null, metrics?: AlgorithmMetrics | null, list?: ListedAlgorithm[] | null }} AlgorithmPages
 */

const DASH = "—";
const COUNTS = ["cycles", "tokens", "owner_prompts", "options", "images_tagged"];
const COUNT_HEADS = ["Cycles", "Tokens", "Owner prompts", "Options", "Images tagged"];
const LAB_NOTE = "judged by a model, not the owner";
const COUNTS_NOTE = "Counts recorded from the next version on.";

/** @type {(v: unknown) => number | null} */
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
// each a number once num() has said so
const score = /** @type {(v: unknown) => string} */ (/** @param {number} v */ (v) => (num(v) == null ? DASH : v.toFixed(3)));
const f1Of = /** @type {(p: number | null, r: number | null) => number | null} */ (/** @param {number} p @param {number} r */ (p, r) => (num(p) != null && num(r) != null && p + r > 0 ? (2 * p * r) / (p + r) : null));
/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} text
 * @param {string} [className]
 */
const cell = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text, ...(className ? { className } : {}) });
const row = (/** @type {string | null} */ key, /** @type {HTMLElement[]} */ ...cells) => { const tr = document.createElement("tr"); if (key) tr.dataset.key = key; tr.append(...cells); return tr; };
const dimLine = (/** @type {string} */ text) => cell("small", text, "dim");

// ctx: what the page lends its parts ($, the calls in flight, the status line, among them)
/**
 * @param {Pick<Lent, "$" | "calls" | "failed">} lent
 * @returns {Panel}
 */
export function panel({ $, calls, failed }) {
  const el = $('[data-panel="algorithm"]');
  let /** @type {SetupStudy | null} */ manifest = null, started = false, epoch = 0;

  // redrawn whole: the panel's empty form, put in once as it is made
  /** @type {HTMLElement} */ (el.querySelector(".set-body")).replaceChildren(/** @type {HTMLTemplateElement} */ ($('template[data-panel-template="algorithm"]')).content.cloneNode(true));
  const scores = /** @type {HTMLTableElement} */ (el.querySelector("table.scores")), timeline = /** @type {HTMLTableElement} */ (el.querySelector("table.timeline"));
  const pre = { algorithm: /** @type {HTMLPreElement} */ (el.querySelector('pre[data-part="algorithm"]')), scorer: /** @type {HTMLPreElement} */ (el.querySelector('pre[data-part="scorer"]')) };
  const note = dimLine(COUNTS_NOTE);
  const historyBox = /** @type {HTMLElement} */ (el.querySelector('[data-section="history"]'));

  const heads = (/** @type {HTMLTableRowElement[]} */ ...rows) => { const h = document.createElement("thead"); h.append(...rows); return h; };
  const body = (/** @type {HTMLTableRowElement[]} */ ...rows) => { const b = document.createElement("tbody"); b.append(...rows); return b; };

  /** @param {AlgorithmPages} pages */
  function draw({ history, metrics, list }) {
    const versions = history?.versions ?? [], titles = new Map((list ?? []).map((a) => [a.key, a.title ?? a.key]));
    const current = (list ?? []).find((a) => a.default === true)?.key ?? null;
    const measured = typeof metrics?.measured === "string" && metrics.measured ? metrics.measured : null;
    const labelOf = (/** @type {HistoryVersion} */ v) => titles.get(v.key) ?? v.key;
    const lab = cell("th", "Lab's grade"), owner = cell("th", "Against the owner's models");
    lab.append(dimLine(LAB_NOTE));
    if (measured) owner.append(dimLine(measured));
    owner.colSpan = 3;
    const version = cell("th", "Version"); version.rowSpan = 2;
    redraw(scores,
      heads(row(null, version, lab, owner), row(null, cell("th", "F1"), cell("th", "Precision"), cell("th", "Recall"), cell("th", "F1"))),
      body(...versions.map((v) => {
        const m = metrics?.versions?.[v.key], p = num(m?.precision), r = num(m?.recall);
        const tr = row(v.key, cell("th", labelOf(v)), cell("td", score(v.lab_grade?.f1)), cell("td", score(p)), cell("td", score(r)), cell("td", score(f1Of(p, r))));
        tr.classList.add(v.key === current ? "current" : "dim");
        if (v.lab_grade?.judged_by) /** @type {HTMLElement} */ (tr.children[1]).dataset.help = `Judged by ${v.lab_grade.judged_by}`;
        return tr;
      })));

    pre.algorithm.textContent = history?.pseudocode?.algorithm ?? "";
    pre.scorer.textContent = history?.pseudocode?.scorer ?? "";

    redraw(timeline,
      heads(row(null, ...["Date", "Idea", ...COUNT_HEADS, "F1"].map((t) => cell("th", t)))),
      body(...versions.map((v) => {
        const m = metrics?.versions?.[v.key];
        const idea = cell("td", ""); idea.append(Object.assign(document.createElement("b"), { textContent: labelOf(v) }), ` ${v.idea ?? ""}`);
        return row(v.key, cell("td", v.date ?? DASH), idea, ...COUNTS.map((c) => cell("td", num(v[c]) == null ? DASH : String(v[c]))), cell("td", score(f1Of(num(m?.precision), num(m?.recall)))));
      })));
    note.remove();
    if (versions.some((v) => COUNTS.some((c) => num(v[c]) == null))) historyBox.append(note);
  }

  // a file of the study's published page part, null where the study has none; a failure of the site's own throws
  /** @type {(rel: string) => Promise<unknown>} */
  const fetched = (rel) => work.during(calls.during("site", "the study's algorithm", () => fetch(`../studies/${/** @type {SetupStudy} */ (manifest).id}/${rel}`)).then((r) => {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${rel}: HTTP ${r.status}`);
    return r.json();
  }), `the algorithm's ${rel}`);

  async function read() {
    const mine = ++epoch, named = /** @type {SetupStudy} */ (manifest).algorithms;
    draw({});
    if (named) {
      const at = document.createElement("div");
      scores.before(at);
      const wait = calls.fill(at, "site", "the study's algorithm");
      try {
        const [history, metrics, list] = await Promise.all([named.history ? fetched(named.history) : null, named.metrics ? fetched(named.metrics) : null, named.list ? fetched(named.list) : null]);
        if (mine === epoch) draw(/** @type {AlgorithmPages} */ ({ history, metrics, list }));
      } catch (e) { if (mine === epoch) failed("Algorithm not read", e); }
      wait.done(); at.remove();
    }
    if (mine === epoch) el.dataset.read = "done";
  }

  return {
    el,
    mount(m) { manifest = m; started = false; epoch++; delete el.dataset.read; draw({}); },
    open() {},
    stageChanged() {},
    show(on) {
      if (on && manifest && !started) { started = true; read(); }
    },
  };
}
