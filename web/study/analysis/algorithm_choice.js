// The study's algorithm (req/shell/processing/algorithms): of the list its study.json names, the one the list marks `default`
// is the one the page runs, with no choice of it on the page. A (?) beside Run algorithm opens a popup saying how it works,
// how well it did where measured, and how the study scores (req/shell/processing/scoring). The study reads which
// one it is; whoever runs each of them in turn (a batch, req/setup/batch) chooses through the same reading.
import { work } from "../../base/pending.js";
import { redraw } from "../../base/redrawn.js";
/** @import { StudyAlgorithm, StudyManifest } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */
/** @typedef {{precision?: number, recall?: number, note?: string, stamp?: StudyAlgorithm["stamp"]}} MeasuredVersion */
/** @typedef {{measured?: string, versions?: {[key: string]: MeasuredVersion | undefined}, scoring?: string}} Metrics */
/**
 * @param {StudyAlgorithm} a
 * @returns {a is StudyAlgorithm & {precision: number, recall: number}}
 */
const measured = (a) => typeof a.precision === "number" && typeof a.recall === "number";

// the score's stamp from Review on (req/shell/processing/stamp), {version, dataset_sha256, frozen, commit}: what the numbers were measured on
// and when it was frozen, with a link to the commit that holds the ground truth; null where the metrics carry none
/** @type {(v: MeasuredVersion | null | undefined) => StudyAlgorithm["stamp"]} */
const stampOf = (v) => {
  const t = v?.stamp;
  return t && typeof t.dataset_sha256 === "string" && typeof t.frozen === "string" ? t : null;
};

/**
 * @param {object} deps
 * @param {Query} deps.$
 * @param {(text: string | string[]) => DocumentFragment} deps.outline
 * @param {(text: string, err?: boolean) => void} deps.status
 * @param {string} deps.repo
 */
export function algorithmChoice({ $, outline, status, repo }) {
  const box = $("#algorithm-help"), scoring = $("#scoring-note"), heard = /** @type {((key: string) => void)[]} */ ([]);
  let list = /** @type {StudyAlgorithm[]} */ ([]), doc = /** @type {{measured?: string} | null} */ (null), ready = /** @type {Promise<StudyAlgorithm[]>} */ (Promise.resolve([])), key = /** @type {string | null} */ (null);
  const chosen = () => list.find((a) => a.key === key);
  function about() {
    stamped(); const a = chosen(), note = $("#algorithm-note");
    note.replaceChildren();
    if (!a) return;
    note.append(outline(a.about));
    if (!measured(a)) return;
    const p = document.createElement("p"), b = document.createElement("strong");
    b.textContent = `It shows precision of ${a.precision.toFixed(2)} and recall of ${a.recall.toFixed(2)}${/** @type {{measured?: string}} */ (doc).measured ? " " + /** @type {{measured?: string}} */ (doc).measured : ""}`;
    p.append(b); if (a.note) p.append(` (${a.note})`);
    note.append(p);
  }
  // the stamp of the one that runs, beside its numbers
  function stamped() {
    const el = $("#algorithm-stamp"), t = chosen()?.stamp;
    el.hidden = !t;
    if (!t) { el.replaceChildren(); return; }
    const said = `Frozen ${t.frozen} · algorithm version ${t.version ?? /** @type {StudyAlgorithm} */ (chosen()).key} · data set ${t.dataset_sha256.slice(0, 8)}`;
    if (typeof t.commit === "string" && t.commit) {
      const link = Object.assign(document.createElement("a"), { href: `https://github.com/${repo}/commit/${t.commit}`, target: "_blank", rel: "noopener", textContent: `ground truth ${t.commit.slice(0, 8)}` });
      redraw(el, said, " · ", link);
    } else redraw(el, said);
  }
  /** @param {string | null} k */
  function choose(k) {
    if (k == null || key === k || !list.some((a) => a.key === k)) return;
    key = k; about();
    for (const fn of [...heard]) fn(k);
  }
  return {
    // the study coming in: its list and their numbers fetched, the page never waiting on them; an algorithm the
    // numbers leave out shows none. A list that marks no one algorithm default, or several, is the study's error, said.
    /**
     * @param {StudyManifest} manifest
     * @param {string} base
     * @param {AbortSignal} signal
     * @param {Record<string, Promise<Response>>} [asked]  a file of the study's already asked for, by its path in the study
     */
    mount(manifest, base, signal, asked = {}) {
      const named = manifest.algorithms;
      box.hidden = !named;
      if (!named) { ready = Promise.resolve([]); return; }
      /** @param {string} rel */
      const json = (rel) => work.during((asked[rel] ?? fetch(base + rel)).then((r) => { if (!r.ok) throw new Error(`${rel}: HTTP ${r.status}`); return r.json(); }), "the study's algorithms read");
      ready = Promise.all([json(named.list), named.metrics ? json(named.metrics) : {}])
        .then(/** @type {(got: [StudyAlgorithm[], Metrics]) => StudyAlgorithm[] | Promise<never>} */ ([own, m]) => {
          if (signal.aborted) return new Promise(() => {});
          const defaults = own.filter((a) => a.default === true);
          if (defaults.length !== 1) throw new Error(`${named.list} marks ${defaults.length} algorithms default, where it must mark one`);
          doc = { measured: m.measured };
          list = own.map((a) => { const v = m.versions?.[a.key]; return v ? { ...a, precision: v.precision, recall: v.recall, note: v.note, stamp: stampOf(v) } : a; });
          $("#scoring-part").hidden = !m.scoring;
          // redrawn whole: drawn once, as the study opens
          scoring.replaceChildren(...(m.scoring ? [outline(m.scoring)] : []));
          key = defaults[0].key; about();
          return list;
        }).catch((e) => { if (signal.aborted) return new Promise(() => {}); status(`The study's algorithm could not be read: ${e.message || e}`, true); return []; });
    },
    // the study leaving: as before any study came in
    leave() {
      heard.length = 0; list = []; doc = null; key = null; box.hidden = true; $("#algorithm-stamp").hidden = true;
      if ($("#algorithm-pop").matches(":popover-open")) $("#algorithm-pop").hidePopover();
      $("#scoring-part").hidden = true; scoring.replaceChildren(); $("#algorithm-note").replaceChildren();
    },
    // what the study is handed: the list once fetched, the key and title of the one that runs, and each change of it
    api: {
      get ready() { return ready; },
      get key() { return chosen()?.key; },
      get title() { return chosen()?.title; },
      get list() { return list.slice(); },
      // the list's default
      get default() { return list.find((a) => a.default === true)?.key; },
      choose,
      /** @param {(key: string) => void} fn */
      on(fn) { heard.push(fn); },
    },
  };
}
