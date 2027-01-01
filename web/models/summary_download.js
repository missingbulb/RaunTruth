// Download Summary (req/shell/summary/download): the study works out its summary and hands it over as data; the shell
// saves it as one CSV, the same table for every study. set({over, rows}) offers it, set(null) takes it back; each row is
// {measurement, unit, value} for a single number or text, or {measurement, unit, n, mean, sd, median, min, max} for a
// distribution.
/**
 * @typedef {object} SummaryRow
 * @property {string} measurement
 * @property {string} unit
 * @property {number | string | null} [value]
 * @property {number} [n]
 * @property {number} [mean]
 * @property {number} [sd]
 * @property {number} [median]
 * @property {number} [min]
 * @property {number} [max]
 */
/** @import { StudySummary } from "../study/study_contract.js" */
const COLUMNS = ["image", "study", "counted_over", "measurement", "unit", "value", "n", "mean", "sd", "median", "min", "max"];
// words a spreadsheet would work out as a formula, and run, where they are a study's or a file's own: all but a number
const FORMULA = /^[=@\t\r]|^[+-](?!$|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$)/;
/**
 * @param {unknown} v
 * @returns {string}
 */
export const cell = (v) => {
  if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "";
  const t = typeof v === "number" ? String(Number(v.toPrecision(6))) : String(v).replace(FORMULA, "'$&");
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

// the CSV's text for a summary of the image `image` in the study `study`
/**
 * @param {{over: string, rows: readonly SummaryRow[]}} summary
 * @param {string} image
 * @param {string | null | undefined} study
 */
export function summaryCsv(summary, image, study) {
  const lines = [COLUMNS.join(",")];
  for (const r of summary.rows) {
    /** @type {Record<string, unknown>} */
    const at = { image, study, counted_over: summary.over, ...r };
    lines.push(COLUMNS.map((k) => cell(at[k])).join(","));
  }
  return lines.join("\n") + "\n";
}

// the button at the Summary box's foot, and the study's summary it saves
/**
 * @param {object} parts
 * @param {HTMLElement} parts.button
 * @param {(name: string, text: string, type: string) => void} parts.saveFile
 * @param {() => string | null | undefined} parts.image
 * @param {() => string | null | undefined} parts.study
 */
export function summaryDownload({ button, saveFile, image, study }) {
  /** @type {{over: string, rows: readonly SummaryRow[]} | null} */
  let summary = null;
  const show = () => { button.hidden = !summary; };
  button.onclick = () => {
    if (!summary) return;
    const name = image() || "image";
    saveFile(name.replace(/\.[^.]*$/, "") + "_summary.csv", summaryCsv(summary, name, study()), "text/csv");
  };
  show();
  return {
    api: {
      /** @param {StudySummary | null | undefined} s */
      set(s) { summary = s && Array.isArray(s.rows) ? { over: s.over ?? "", rows: s.rows } : null; show(); } },
    clear() { summary = null; show(); },
  };
}
