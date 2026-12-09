// Study Setup's Algorithm panel (req/setup/algorithm): the study's algorithm versions scored, the current algorithm and its scorer in
// pseudocode, and the development history as a timeline. Everything is read the first time the panel is shown for a study in a visit
// (req/setup/algorithm/history, req/setup/github-facts), and never before.
"use strict";
import { work } from "../../shared/pending.js";
import { facts } from "../../shared/github.js";

const DASH = "—";
const COUNTS = ["cycles", "tokens", "owner_prompts", "options", "images_tagged"];
const COUNT_HEADS = ["Cycles", "Tokens", "Owner prompts", "Options", "Images tagged"];
const LAB_NOTE = "judged by a model, not the owner";
const COUNTS_NOTE = "Counts recorded from the next version on.";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const score = (v) => (num(v) == null ? DASH : v.toFixed(3));
const f1Of = (p, r) => (num(p) != null && num(r) != null && p + r > 0 ? (2 * p * r) / (p + r) : null);
const cell = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text, ...(className ? { className } : {}) });
const row = (key, ...cells) => { const tr = document.createElement("tr"); if (key) tr.dataset.key = key; tr.append(...cells); return tr; };
const dimLine = (text) => cell("small", text, "dim");

// ctx: what the page lends its parts ($, the calls in flight, the status line, among them)
export function panel({ $, calls, status }) {
  const el = $('#setup-aspect > [data-panel="algorithm"]');
  let manifest = null, started = false, epoch = 0;

  const scores = document.createElement("table"), timeline = document.createElement("table");
  scores.className = "scores"; timeline.className = "timeline";
  const pre = { algorithm: Object.assign(document.createElement("pre"), { className: "pseudo" }), scorer: Object.assign(document.createElement("pre"), { className: "pseudo" }) };
  pre.algorithm.dataset.part = "algorithm"; pre.scorer.dataset.part = "scorer";
  const note = dimLine(COUNTS_NOTE);
  const section = (name, head, ...body) => {
    const s = document.createElement("section");
    s.className = "box"; s.dataset.section = name;
    s.append(Object.assign(document.createElement("h2"), { textContent: head }), ...body);
    return s;
  };
  const wide = (table) => { const d = document.createElement("div"); d.className = "table-scroll"; d.append(table); return d; };
  const part = (head, key) => { const d = document.createElement("div"); d.className = "pseudo-part"; d.append(Object.assign(document.createElement("h3"), { textContent: head }), pre[key]); return d; };
  el.replaceChildren(section("scores", "Scores", wide(scores)), section("pseudocode", "Pseudocode", part("The algorithm", "algorithm"), part("The scorer", "scorer")),
    section("history", "Development history", wide(timeline)));
  const historyBox = el.querySelector('[data-section="history"]');

  const heads = (...rows) => { const h = document.createElement("thead"); h.append(...rows); return h; };
  const body = (...rows) => { const b = document.createElement("tbody"); b.append(...rows); return b; };

  function draw({ history, metrics, list }) {
    const versions = history?.versions ?? [], titles = new Map((list ?? []).map((a) => [a.key, a.title ?? a.key]));
    const current = (list ?? []).find((a) => a.default === true)?.key ?? null;
    const measured = typeof metrics?.measured === "string" && metrics.measured ? metrics.measured : null;
    const labelOf = (v) => titles.get(v.key) ?? v.key;
    const lab = cell("th", "Lab's grade"), owner = cell("th", "Against the owner's models");
    lab.append(dimLine(LAB_NOTE));
    if (measured) owner.append(dimLine(measured));
    owner.colSpan = 3;
    const version = cell("th", "Version"); version.rowSpan = 2;
    scores.replaceChildren(
      heads(row(null, version, lab, owner), row(null, cell("th", "F1"), cell("th", "Precision"), cell("th", "Recall"), cell("th", "F1"))),
      body(...versions.map((v) => {
        const m = metrics?.versions?.[v.key], p = num(m?.precision), r = num(m?.recall);
        const tr = row(v.key, cell("th", labelOf(v)), cell("td", score(v.lab_grade?.f1)), cell("td", score(p)), cell("td", score(r)), cell("td", score(f1Of(p, r))));
        tr.classList.add(v.key === current ? "current" : "dim");
        if (v.lab_grade?.judged_by) tr.children[1].dataset.help = `Judged by ${v.lab_grade.judged_by}`;
        return tr;
      })));

    pre.algorithm.textContent = history?.pseudocode?.algorithm ?? "";
    pre.scorer.textContent = history?.pseudocode?.scorer ?? "";

    timeline.replaceChildren(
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
  const fetched = (rel) => work.during(calls.during("site", "the study's algorithm", () => fetch(`../studies/${manifest.id}/${rel}`)).then((r) => {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${rel}: HTTP ${r.status}`);
    return r.json();
  }), `the algorithm's ${rel}`);

  async function read() {
    const mine = ++epoch, named = manifest.algorithms;
    draw({});
    if (named) {
      // the model format is asked for here, as the Sources sub-tab asks, once per study in a visit
      facts(manifest.id, { calls }).catch(() => null);
      try {
        const [history, metrics, list] = await Promise.all([named.history ? fetched(named.history) : null, named.metrics ? fetched(named.metrics) : null, named.list ? fetched(named.list) : null]);
        if (mine === epoch) draw({ history, metrics, list });
      } catch (e) { if (mine === epoch) status(`The study's algorithm could not be read: ${e.message || e}`, true); }
    }
    if (mine === epoch) el.dataset.read = "done";
  }

  return {
    el,
    mount(m) { manifest = m; started = false; epoch++; delete el.dataset.read; draw({}); },
    open() {},
    stageChanged() {},
    show(on) {
      el.hidden = !on;
      if (on && manifest && !started) { started = true; read(); }
    },
  };
}
