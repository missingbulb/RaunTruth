// The NoR Finder's summary (req/shell/study/parts): the finalists inside the summary's mask counted, their density and
// a histogram of each measure, in the Summary box and as the shell's Download Summary saves it. What it needs of the
// study's page is the page module's shared, to which it adds how the page redraws and empties it.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";
export function mount(shell, n) {
  const { $ } = shell, st = shell.state, fmt = n.fmt;

  // a histogram with a count axis, the mean as a line and one SD either side of it as a band
  function hist(label, s) {
    const W = 300, H = 70, L = 24, T = 6, bins = 20;
    if (!s.n) return "";
    const lo = s.min, hi = s.max === s.min ? s.min + 1 : s.max, cnt = new Array(bins).fill(0);
    for (const x of s.v) cnt[Math.min(bins - 1, Math.floor(((x - lo) / (hi - lo)) * bins))]++;
    const top = Math.max(...cnt), bw = W / bins, X = (v) => L + Math.min(W, Math.max(0, ((v - lo) / (hi - lo)) * W)), Y = (c) => T + H - (c / top) * H;
    const ticks = [...new Set([0, Math.round(top / 2), top])];
    const axis = ticks.map((t) => `<line class="grid" x1="${L}" x2="${L + W}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 4}" y="${Y(t) + 3}" text-anchor="end">${t}</text>`).join("");
    const bars = cnt.map((c, k) => `<rect class="bar" x="${L + k * bw + 0.5}" y="${Y(c)}" width="${bw - 1}" height="${T + H - Y(c)}"><title>${c}</title></rect>`).join("");
    const sd = s.sd || 0, band = `<rect class="sd" x="${X(s.mean - sd)}" y="${T}" width="${X(s.mean + sd) - X(s.mean - sd)}" height="${H}"/>`;
    return `<div class="hist"><div>${label}: mean <b>${fmt(s.mean)}</b> ± ${fmt(sd)} SD, n ${s.n}</div><svg viewBox="0 0 ${L + W + 2} ${T + H + 14}">
      ${axis}${band}<g>${bars}</g><line class="mean" x1="${X(s.mean)}" x2="${X(s.mean)}" y1="${T}" y2="${T + H}"/>
      <text x="${L}" y="${T + H + 12}">${fmt(lo)}</text><text x="${L + W}" y="${T + H + 12}" text-anchor="end">${fmt(hi)}</text></svg></div>`;
  }

  function summaryRows(passes) {
    return n.MEASURES.map((_, k) => [n.measures(passes[0] || { m: {} })[k][0], n.stats(passes.map((c) => n.measures(c)[k][1]))]);
  }
  function renderSummary() {
    if (!st.passes) return;
    // what the summary counts: the finalists whose centre is inside the mask
    const passes = st.passes.filter(n.inMask), rows = summaryRows(passes);
    const scale = st.um ? `Pixel size: ${st.um.toFixed(4)} µm.` : "No scale in the file, so lengths are in pixels.";
    const D = density(passes.length);
    $("#summary").classList.remove("dim");
    $("#summary").innerHTML = `<div>${passes.length} NoRs${st.mask.length ? " inside the mask" : ""}. ${scale}</div>
      <div class="density">Density: <b>${fmt(D.value, 0)}</b> ${D.unit} (${passes.length} in ${fmt(D.area, 4)} ${D.areaUnit})</div>
      <div class="hists">${rows.map(([l, s]) => hist(l, s)).join("")}</div>`;
    // the summary as the shell's Download Summary saves it (req/shell/summary/download)
    shell.summary.set({ over: st.mask.length ? `a mask of ${st.mask.length} lassoed area${st.mask.length === 1 ? "" : "s"}` : "the whole image", rows: [
      { measurement: "Finalists", unit: "count", value: passes.length },
      { measurement: "Density", unit: D.unit, value: D.value },
      { measurement: "Area counted", unit: D.areaUnit, value: D.area },
      ...rows.map(([, s], k) => ({ measurement: n.MEASURES[k][1], unit: n.MEASURES[k][2] ? n.unitName() : "ratio", n: s.n, mean: s.mean, sd: s.sd, median: s.med, min: s.min, max: s.max }))] });
  }

  // ---------- the summary mask: the shell's (req/shell/summary/mask), a candidate counted where its centre lies ----------
  shell.mask.on(() => { st.mask = shell.mask.polygons(); renderSummary(); }, shell.signal);
  // the area the summary counts over, in pixels: the whole image, or the mask's pixels (filled by exclusive or,
  // as inMask tests a point), counted once per mask
  function countedArea() {
    if (!st.mask.length) return st.W * st.H;
    const key = JSON.stringify(st.mask);
    if (st.maskArea && st.maskArea.key === key) return st.maskArea.px;
    const cv = new OffscreenCanvas(st.W, st.H), ctx = cv.getContext("2d"), path = new Path2D();
    for (const p of st.mask) { path.moveTo(...p[0]); for (const q of p.slice(1)) path.lineTo(...q); path.closePath(); }
    ctx.fill(path, "evenodd");
    const a = ctx.getImageData(0, 0, st.W, st.H).data; let px = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] >= 128) px++;
    st.maskArea = { key, px };
    return px;
  }
  // finalists per square millimetre (the unit the literature counts nodes in); per million pixels without a scale
  function density(k) {
    const px = countedArea();
    return st.um ? { value: px ? k / (px * st.um * st.um * 1e-6) : null, unit: "per mm²", area: px * st.um * st.um * 1e-6, areaUnit: "mm²" }
      : { value: px ? k / (px * 1e-6) : null, unit: "per million px²", area: px * 1e-6, areaUnit: "million px²" };
  }

  Object.assign(n, { renderSummary, summaryRows, emptySummary: () => { $("#summary").textContent = "No candidates yet."; } });
  return {};
}
