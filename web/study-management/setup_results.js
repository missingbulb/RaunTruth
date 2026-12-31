// Results (req/setup/results): Study Setup's box for the study's numbers over its images. Nothing is read until Show results is pressed;
// then each image whose model its owner locked (req/shell/extractions/lock) has that model read and listed as one row (the image, the algorithm and version that
// made it or "by hand", and the study's measures, which its study.json names and titles under `results.measures`), the totals last, and Download CSV
// saves the same rows from the page, asking the network for nothing.
"use strict";
import { cell } from "../models/summary_download.js";
import { work } from "../base/pending.js";
import { asLoaded } from "../base/as_loaded.js";
import { holdOwns } from "../base/connection.js";
import { readHistory } from "../models/truth_actions.js";
import { lockedFile } from "../models/lock.js";
import { parseModel } from "../models/model_file.js";
import { redraw } from "../base/redrawn.js";
/** @import { ModelDoc } from "../models/model_file.js" */
/** @import { GtAction, AlgorithmRef, RunVersion } from "../models/truth_actions.js" */
/** @import { StudyMeasure } from "../study/study_contract.js" */
/** @import { Query } from "../shell/page.js" */
/** @import { NetworkCalls } from "../shell/network_calls.js" */
/** @import { StudyPlace } from "../shell/study_stage.js" */
/** @import { RootReader } from "../storage/study_root.js" */
/** @import { SetupStudy } from "./setup_parts.js" */

/**
 * Where a measure is in a model's document: a dotted path to a number, or the paths of lists whose lengths are added
 * @typedef {Pick<StudyMeasure, "count" | "path">} MeasureAt
 */
/**
 * A run as the history records it: its algorithm by key, or by name alone in an older history
 * @typedef {GtAction & { algorithm: AlgorithmRef | (string & { key?: undefined }), version?: RunVersion | null }} RecordedRun
 */
/**
 * A locked model's row: the image's name, how it was made, the measures' values
 * @typedef {{ name: string, how: string, values: (number | null)[] }} ResultRow
 */
/**
 * A line of the table and the CSV: the image and how its model was made, then the values
 * @typedef {[string, string, ...(string | number | null)[]]} ResultLine
 */

const READ_AT_ONCE = 6;

// a measure's value in an extraction's document: `path` (dotted: "labels.0.count") a number, or `count` the paths of lists whose lengths
// are added; null where the document has no such number
/** @type {(doc: unknown, path: string | undefined) => unknown} */
const at = (doc, path) => String(path).split(".").reduce((x, k) => (x == null ? undefined : /** @type {Record<string, unknown>} */ (x)[k]), doc);
/**
 * @param {unknown} doc
 * @param {MeasureAt} m
 * @returns {number | null}
 */
export function measureOf(doc, m) {
  if (m.count) {
    const lists = m.count.map((p) => at(doc, p));
    return lists.some(Array.isArray) ? lists.reduce((/** @type {number} */ n, l) => n + (Array.isArray(l) ? l.length : 0), 0) : null;
  }
  const v = at(doc, m.path);
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// how the extraction was made: the algorithm and the first eight of its code version where a batch run made it, "by hand" where a person
// is named, as the author of an action, or no run is recorded
/**
 * @param {ModelDoc | null | undefined} doc
 * @returns {Promise<string>}
 */
export async function howOf(doc) {
  const actions = await readHistory(doc?.history).catch(() => []);
  if (actions.some((a) => a?.by)) return "by hand";
  const run = /** @type {RecordedRun | undefined} */ (actions.find((a) => a?.type === "run" && a.algorithm));
  return run ? [run.algorithm.key ?? run.algorithm, run.version?.code && String(run.version.code).slice(0, 8)].filter(Boolean).join(" ") : "by hand";
}

// $: the page's selector; reader, place: the store's reads and the study's place in it; saveFile(name, text, type): the page's own download
/**
 * @param {{ $: Query, reader: RootReader, place: StudyPlace, saveFile: (name: string, text: string, type: string) => void, calls: NetworkCalls }} deps
 */
export function setupResults({ $, reader, place, saveFile, calls }) {
  const box = $("#results-box"), msg = $("#results-msg"), csv = $("#results-csv"), scroll = $("#results-scroll"), table = /** @type {HTMLTableElement & { tHead: HTMLTableSectionElement, tFoot: HTMLTableSectionElement }} */ ($("#results-scroll table"));
  // the box as the page loaded, put back when the study leaves
  const asStarted = asLoaded([box], holdOwns);
  let /** @type {StudyMeasure[]} */ measures = [], /** @type {ResultRow[] | null} */ shown = null, epoch = 0, busy = false;
  /** @param {string} t @param {boolean} [err] */
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const plural = (/** @type {number} */ n, /** @type {string} */ w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const row = (/** @type {(string | number | null)[]} */ cells, tag = "td") => {
    const tr = document.createElement("tr");
    for (const c of cells) tr.append(Object.assign(document.createElement(tag), { textContent: c ?? "" }));
    return tr;
  };

  // [{name, how, values}] of the images with a locked model, by name, read from the study file now and each file
  async function read() {
    const s = await place.settings({ fresh: true });
    const names = new Map((s?.index?.images || []).filter((i) => i.sha).map((i) => [i.sha, i.name]));
    const marked = /** @type {[string, string][]} */ (Object.entries(s?.marks || {}).map(([sha, m]) => [sha, lockedFile(m)]).filter(([, file]) => file));
    const /** @type {ResultRow[]} */ out = [], /** @type {string[]} */ failed = [];
    for (let k = 0; k < marked.length; k += READ_AT_ONCE) {
      await Promise.all(marked.slice(k, k + READ_AT_ONCE).map(async ([sha, file]) => {
        const name = names.get(sha) || sha.slice(0, 8);
        try {
          const doc = parseModel(await (reader.fresh ?? reader).text(file));
          out.push({ name, how: await howOf(doc), values: measures.map((x) => measureOf(doc, x)) });
        } catch (e) { console.warn(`the locked model of ${name} was not read:`, e); failed.push(name); }
      }));
    }
    return { rows: out.sort((a, b) => a.name.localeCompare(b.name)), failed };
  }

  const totals = (/** @type {ResultRow[]} */ rows) => measures.map((_, i) => {
    const v = rows.map((r) => r.values[i]).filter(/** @returns {x is number} */ (x) => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) : null;
  });
  /** @type {(rows: ResultRow[]) => ResultLine[]} */
  const lines = (rows) => [["Image", "Algorithm", ...measures.map((m) => m.title)],
    ...rows.map(/** @returns {ResultLine} */ (r) => [r.name, r.how, ...r.values]), [`Total (${plural(rows.length, "image")})`, "", ...totals(rows)]];

  function draw() {
    box.classList.toggle("busy", busy);
    /** @type {HTMLButtonElement} */ ($("#results-show")).disabled = busy;
    csv.hidden = !shown; scroll.hidden = !shown;
    if (!shown) { table.tHead.replaceChildren(); table.tBodies[0].replaceChildren(); table.tFoot.replaceChildren(); return; }
    const [head, ...rest] = lines(shown), foot = rest.pop();
    redraw(table.tHead, row(head, "th"));
    redraw(table.tBodies[0], ...rest.map((cells) => { const tr = row(cells); tr.dataset.name = cells[0]; return tr; }));
    redraw(table.tFoot, row(/** @type {ResultLine} */ (foot)));
  }

  async function show() {
    const mine = ++epoch, button = /** @type {HTMLButtonElement} */ ($("#results-show")), head = /** @type {HTMLElement} */ ($("#results-title"));
    // the keyboard on the button waits on the section's heading while the button is held, never sent elsewhere on the page
    const had = document.activeElement === button;
    if (had) head.focus({ preventScroll: true });
    busy = true; say("Reading the locked models…"); draw();
    try {
      const got = await calls.during("store", "the locked models", read);
      if (mine !== epoch) return;
      shown = got.rows;
      say(got.failed.length ? `Not read: ${got.failed.join(", ")}.` : shown.length ? "" : "No image has a locked model.", !!got.failed.length);
    } catch (e) { if (mine === epoch) say("The results could not be read: " + (/** @type {Error} */ (e).message || e), true); }
    if (mine === epoch) busy = false;
    draw();
    if (had && document.activeElement === head) button.focus({ preventScroll: true });
  }
  $("#results-show").onclick = () => work.during(show(), "the results read");
  csv.onclick = () => {
    if (!shown) return;
    saveFile("results.csv", lines(shown).map((r) => r.map(cell).join(",")).join("\n") + "\n", "text/csv");
  };

  return {
    // a study comes in: the measures its study.json names
    /** @param {SetupStudy} m */
    mount(m) { epoch++; measures = (m?.results?.measures || []).filter((x) => x?.title && (x.path || Array.isArray(x.count))); shown = null; busy = false; say(""); box.hidden = false; draw(); },
    open() {},
    signedIn() {},
    opened() {},
    leave() { epoch++; shown = null; measures = []; busy = false; asStarted(); },
    get on() { return false; },
  };
}
