// The NoR Finder's summary (req/shell/study/parts): the finalists inside the summary's mask counted, their density and
// a histogram of each measure, in the Summary box and as the shell's Download Summary saves it, drawn from the shell's
// watched state (req/shell/study/watched).
import * as C from "../model/nodes.js";
/** @import { NorPartShell } from "../nor.js" */
/** @import { Run, SomeStats } from "../model/nodes.js" */
/** @import { NorModel } from "../model/gt_actions.js" */
/** @import { SummaryMask } from "../../../../web/study/study_contract.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";
/** @param {NorPartShell} shell @returns {{}} */
export function mount(shell) {
  const { $, html } = shell, st = shell.state, w = shell.watched, fmt = C.fmt;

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

  // the nodes a model shown read-only lists, as a run of the finder would
  const /** @type {WeakMap<NorModel, Run | null>} */ runs = new WeakMap();
  /** @param {NorModel} m */
  const runOf = (m) => { if (!runs.has(m)) runs.set(m, C.adopted(m)); return runs.get(m) ?? null; };

  // what the summary counts: the finalists whose centre is inside the summary's mask (req/shell/summary/mask)
  w.watch("summary", (s) => ({ m: s.result, passes: C.finalists(s.result, s.read ? runOf(s.read) : s.result && s.study.run)?.passes ?? null, mask: s.ui.mask }), ({ m, passes: all }) => {
    if (!all) { shell.put($("#summary"), { textContent: "No nodes yet." }); shell.summary.set(null); return; }
    const mask = shell.mask.polygons(), passes = all.filter((c) => shell.mask.inside(c.cx, c.cy)), rows = C.summaryRows(m, passes, st.um);
    const scale = st.um ? `Pixel size: ${st.um.toFixed(4)} µm.` : "No scale in the file, so lengths are in pixels.";
    const D = density(passes.length, mask);
    shell.put($("#summary"), { classes: { dim: false } });
    shell.replaceChangedHTML($("#summary"), html`<div>${passes.length} NoRs${mask.length ? " inside the mask" : ""}. ${scale}</div>
      <div class="density">Density: <b>${fmt(D.value, 0)}</b> ${D.unit} (${passes.length} in ${fmt(D.area, 4)} ${D.areaUnit})</div>
      <div class="hists">${rows.map(([l, s]) => hist(l, /** @type {SomeStats} */ (s)))}</div>`);
    // the summary as the shell's Download Summary saves it (req/shell/summary/download)
    shell.summary.set({ over: mask.length ? `a mask of ${mask.length} lassoed area${mask.length === 1 ? "" : "s"}` : "the whole image", rows: [
      { measurement: "Finalists", unit: "count", value: passes.length },
      { measurement: "Density", unit: D.unit, value: D.value },
      { measurement: "Area counted", unit: D.areaUnit, value: D.area },
      ...rows.map(([, s], k) => ({ measurement: C.MEASURES[k][1], unit: C.MEASURES[k][2] ? C.unitName(st.um) : "ratio", n: s.n, mean: s.mean, sd: s.sd, median: s.med, min: s.min, max: s.max }))] });
  }, { same: w.shallow });

  // the area the summary counts over, in pixels: the whole image, or the mask's pixels (filled by exclusive or,
  // as inMask tests a point), counted once per mask
  let /** @type {{ key: string, px: number } | null} */ counted = null;
  /** @param {ReturnType<SummaryMask["polygons"]>} mask */
  function countedArea(mask) {
    if (!mask.length) return st.W * st.H;
    const key = JSON.stringify([st.W, st.H, mask]);
    if (counted && counted.key === key) return counted.px;
    const cv = new OffscreenCanvas(st.W, st.H), ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (cv.getContext("2d")), path = new Path2D();
    for (const p of mask) { path.moveTo(...p[0]); for (const q of p.slice(1)) path.lineTo(...q); path.closePath(); }
    ctx.fill(path, "evenodd");
    const a = ctx.getImageData(0, 0, st.W, st.H).data; let px = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] >= 128) px++;
    counted = { key, px };
    return px;
  }
  // finalists per square millimetre (the unit the literature counts nodes in); per million pixels without a scale
  /** @param {number} k @param {ReturnType<SummaryMask["polygons"]>} mask */
  function density(k, mask) {
    const px = countedArea(mask);
    return st.um ? { value: px ? k / (px * st.um * st.um * 1e-6) : null, unit: "per mm²", area: px * st.um * st.um * 1e-6, areaUnit: "mm²" }
      : { value: px ? k / (px * 1e-6) : null, unit: "per million px²", area: px * 1e-6, areaUnit: "million px²" };
  }
  return {};
}
