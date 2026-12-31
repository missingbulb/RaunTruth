// The NoR Finder's summary, in a panel of its own (req/shell/study/sandbox/panels): the finalists inside the summary's mask
// counted, their density and a histogram of each measure, as the page's Download Summary saves them, and the nodes as a
// table beside it.
import * as C from "../model/nodes.js";
/** @import { NorPanel, NorSnapshot } from "../nor_shell.js" */
/** @import { SomeStats, Verdict } from "../model/nodes.js" */
/** @import { Counted } from "../../../../web/models/masked.js" */

export const watches = { summary: ["model", "read", "result", "study.answer", "page.image", "page.mask"] };

/** @param {NorPanel} shell */
export function mount(shell) {
  const { $, html } = shell, w = shell.watched, fmt = C.fmt, out = $("#summary");
  // the nodes of the model counted: of one shown read-only, those it lists
  const own = C.onShow(), read = C.onShow();
  const runOf = (/** @type {NorSnapshot} */ s) => (s.read ? read(s.result, null) : own(s.result, s.study.answer));

  // a histogram with a count axis, the mean as a line and one SD either side of it as a band
  /** @param {string} label @param {SomeStats} s */
  function hist(label, s) {
    const W = 300, H = 70, L = 24, T = 6, bins = 20;
    if (!s.n) return null;
    const lo = s.min, hi = s.max === s.min ? s.min + 1 : s.max, cnt = new Array(bins).fill(0);
    for (const x of s.v) cnt[Math.min(bins - 1, Math.floor(((x - lo) / (hi - lo)) * bins))]++;
    const top = Math.max(...cnt), bw = W / bins, /** @type {(v: number) => number} */ X = (v) => L + Math.min(W, Math.max(0, ((v - lo) / (hi - lo)) * W)), /** @type {(c: number) => number} */ Y = (c) => T + H - (c / top) * H;
    const ticks = [...new Set([0, Math.round(top / 2), top])];
    const axis = ticks.map((t) => html`<line class="grid" x1="${L}" x2="${L + W}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 4}" y="${Y(t) + 3}" text-anchor="end">${t}</text>`);
    const bars = cnt.map((c, k) => html`<rect class="bar" x="${L + k * bw + 0.5}" y="${Y(c)}" width="${bw - 1}" height="${T + H - Y(c)}"><title>${c}</title></rect>`);
    const sd = s.sd || 0, band = html`<rect class="sd" x="${X(s.mean - sd)}" y="${T}" width="${X(s.mean + sd) - X(s.mean - sd)}" height="${H}"/>`;
    return html`<div class="hist"><div>${label}: mean <b>${fmt(s.mean)}</b> ± ${fmt(sd)} SD, n ${s.n}</div><svg viewBox="0 0 ${L + W + 2} ${T + H + 14}">
      ${axis}${band}<g>${bars}</g><line class="mean" x1="${X(s.mean)}" x2="${X(s.mean)}" y1="${T}" y2="${T + H}"/>
      <text x="${L}" y="${T + H + 12}">${fmt(lo)}</text><text x="${L + W}" y="${T + H + 12}" text-anchor="end">${fmt(hi)}</text></svg></div>`;
  }

  // what the summary counts: the finalists whose centre is inside the summary's mask (req/shell/summary/mask)
  w.watch("summary", (s) => ({ m: s.result, passes: C.finalists(s.result, runOf(s))?.passes ?? null, mask: s.page.mask, image: s.page.image }), ({ m, passes: all, mask, image }) => {
    if (!all || !image) { shell.put(out, { textContent: "No nodes yet." }); shell.summary.set(null); return; }
    const { um } = image, passes = all.filter((c) => shell.isCounted(mask, c.cx, c.cy)), rows = C.summaryRows(m, passes, um), n = mask.areas.length;
    const scale = um ? `Pixel size: ${um.toFixed(4)} µm.` : "No scale in the file, so lengths are in pixels.";
    const D = density(passes.length, countedArea(mask.areas, image), um);
    shell.put(out, { classes: { dim: false } });
    shell.replaceChangedHTML(out, html`<div>${passes.length} NoRs${n ? " inside the mask" : ""}. ${scale}</div>
      <div class="density">Density: <b>${fmt(D.value, 0)}</b> ${D.unit} (${passes.length} in ${fmt(D.area, 4)} ${D.areaUnit})</div>
      <div class="hists">${rows.map(([l, s]) => hist(l, /** @type {SomeStats} */ (s)))}</div>`);
    shell.summary.set({ over: n ? `a mask of ${n} lassoed area${n === 1 ? "" : "s"}` : "the whole image", rows: [
      { measurement: "Finalists", unit: "count", value: passes.length },
      { measurement: "Density", unit: D.unit, value: D.value },
      { measurement: "Area counted", unit: D.areaUnit, value: D.area },
      ...rows.map(([, s], k) => ({ measurement: C.MEASURES[k][1], unit: C.MEASURES[k][2] ? C.unitName(um) : "ratio", n: s.n, mean: s.mean, sd: s.sd, median: s.med, min: s.min, max: s.max }))] });
  }, { same: w.shallow });

  // the area the summary counts over, in pixels: the whole image, or the mask's pixels (filled by exclusive or, as a point
  // of it is told), counted once per mask
  let /** @type {{ key: string, px: number } | null} */ counted = null;
  /** @param {Counted["areas"]} mask @param {{ W: number, H: number }} image */
  function countedArea(mask, { W, H }) {
    if (!mask.length) return W * H;
    const key = JSON.stringify([W, H, mask]);
    if (counted && counted.key === key) return counted.px;
    const cv = new OffscreenCanvas(W, H), ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (cv.getContext("2d")), path = new Path2D();
    for (const p of mask) { path.moveTo(...p[0]); for (const q of p.slice(1)) path.lineTo(...q); path.closePath(); }
    ctx.fill(path, "evenodd");
    const a = ctx.getImageData(0, 0, W, H).data; let px = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] >= 128) px++;
    counted = { key, px };
    return px;
  }
  // finalists per square millimetre (the unit the literature counts nodes in); per million pixels without a scale
  /** @param {number} k @param {number} px @param {number | null} um */
  const density = (k, px, um) => (um ? { value: px ? k / (px * um * um * 1e-6) : null, unit: "per mm²", area: px * um * um * 1e-6, areaUnit: "mm²" }
    : { value: px ? k / (px * 1e-6) : null, unit: "per million px²", area: px * 1e-6, areaUnit: "million px²" });

  // the log's own nodes inside the mask as a table, the added ones first, which the page's Download Analysis offers as a CSV
  const mine = C.onShow(), table = {
    key: "nodes", label: "Nodes (CSV)", suffix: "_nodes.csv",
    head: () => ["n", "x_px", "y_px", "decision", "lengths", ...C.MEASURES.map(([k, , s]) => (s ? `${k}_${w.get().page.image?.um ? "um" : "px"}` : k))],
    rows() {
      const { model: m, study: { answer }, page: { mask, image } } = w.get(), run = mine(m, answer);
      return run ? [...C.addedNodes(m), ...run.order].filter((c) => shell.isCounted(mask, c.cx, c.cy)).map((c) => [C.numOf(run, c), fmt(c.cx, 1), fmt(c.cy, 1),
        { in: "approved", out: "rejected by you" }[/** @type {Verdict} */ (C.verdictOf(m, c))] || (c.added ? "added by you" : ""), C.measured(m, c) || "", ...C.measures(m, c, image?.um ?? null).map(([, v]) => fmt(v, 3))]) : [];
    },
  };
  w.watch("tables", (s) => !!mine(s.model, s.study.answer), (on) => shell.tables.set(on ? [table] : null));
}
