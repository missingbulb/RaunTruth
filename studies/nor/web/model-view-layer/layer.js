// The NoR Finder's model view layer (req/shell/study/parts): the candidates' outlines, numbers and measuring lines over the
// image, the NoRs added by hand, the selection ring, a candidate's tip under the pointer, the Show menu's look of all
// these, and a curated ground truth's NoRs. What it needs of the study's page is the page module's shared, to which it
// adds what the page and the other parts draw with.
import * as N from "../ground-truth-tasks/gt_actions.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell, n) {
  const { $, writeJSON } = shell, st = shell.state, el = shell.svg;
  const truth = () => shell.makesTruth, tagging = () => truth() && shell.tasks.tagging();
  // a listener outside the study's own panels lasts only while the study is on show
  const here = { signal: shell.signal };
  // the study's own drawing over the image (req/shell/image/layers): the model, its candidates, added NoRs and the selection ring
  const drawing = () => shell.viewer.layer("nor", "model");

  function buildOverlay() {
    const svg = drawing(); svg.replaceChildren();
    const frag = document.createDocumentFragment();
    for (const c of st.order) {
      const g = el("g", { "data-i": c.i });
      g.append(el("path", { class: "red", d: n.outline(c, c.blk, 1) }), el("path", { d: n.outline(c, c.blk, 2) }));
      c.lineEl = el("g", { class: "lines" }); g.append(c.lineEl);
      const t = el("text", { x: c.bb[2] + 0.5, y: c.bb[1] });
      const num = el("tspan", { class: "num" });
      num.textContent = st.numbers.get(c.i); t.append(num); g.append(t);
      const [a, b, cc, d] = c.bb; g.append(el("rect", { class: "hit", x: a, y: b, width: cc - a, height: d - b }));
      c.el = g; c.text = t; frag.append(g); drawLines(c);
    }
    st.ring = el("circle", { class: "ring" }); st.ring.style.display = "none";
    frag.append(st.ring);
    svg.append(frag);
  }
  function drawLines(c) {
    const L = n.linesOf(c); c.lineEl.replaceChildren();
    if (!L) return;
    for (const [k, cls] of [["length", ""], ["width", ""], ["red", "r"]]) {
      const [[x1, y1], [x2, y2]] = L[k];
      c.lineEl.append(el("line", { x1, y1, x2, y2, ...(cls ? { class: cls } : {}) }));
    }
  }
  // each candidate as a finalist or rejected by the user, and while the study makes ground truth, as reviewed or not
  function markResults() {
    for (const c of st.order) {
      const cls = n.result(c.i) === null ? "pass" : "fail";
      c.el.setAttribute("class", cls + (st.forced.has(c.i) ? " forced" : "") + (truth() ? " " + n.reviewed(st.forced.get(c.i)) : ""));
    }
  }

  // the NoRs added by hand, on the image: the lines, and until the user decides, the circle, glowing
  function drawAdded() {
    $("#overlay").querySelector(".added-marks")?.remove();
    n.gtButton();
    if (!st.W) return;
    const svg = drawing();
    const g = el("g", { class: "added-marks" });
    for (const c of n.addedCands()) {
      const v = st.added[c.k].verdict, a = el("g", { "data-i": c.i, class: "added" + (truth() ? " " + n.reviewed(v) : "") });
      const t = el("text", { x: c.cx + n.radiusOf(c) + 1, y: c.cy - n.radiusOf(c) }); t.textContent = n.numOf(c);
      if (!v) a.append(el("circle", { class: "glow", cx: c.cx, cy: c.cy, r: n.radiusOf(c) }));
      const lines = el("g", { class: "lines" });
      for (const [k, cls] of [["length", ""], ["width", ""], ["red", "r"]]) {
        const [[x1, y1], [x2, y2]] = c.lines[k]; lines.append(el("line", { x1, y1, x2, y2, ...(cls ? { class: cls } : {}) }));
      }
      a.append(lines, t, el("circle", { class: "hit", cx: c.cx, cy: c.cy, r: n.radiusOf(c) }));
      g.append(a);
    }
    svg.append(g);
    n.renderTasks();
  }

  function placeRing() {
    if (!st.ring) return;
    const c = truth() && !tagging() ? null : n.candOf(st.sel);
    st.ring.style.display = c ? "" : "none";
    if (!c) return;
    const [a, b, cc, d] = c.bb;
    st.ring.setAttribute("cx", (a + cc) / 2); st.ring.setAttribute("cy", (b + d) / 2);
    st.ring.setAttribute("r", Math.hypot(cc - a, d - b) / 2 + 4 / st.zoom);
  }

  function candAt(e) {
    const g = e.target.closest && e.target.closest("g[data-i]");
    return g ? n.candOf(g.dataset.i[0] === "u" ? g.dataset.i : +g.dataset.i) : null;
  }
  function tip(e) {
    const c = candAt(e), t = $("#tip");
    if (!c || $("#scroller").classList.contains("dragging")) { t.hidden = true; return; }
    const r = n.result(c.i);
    let s = `${n.nameOf(c)} ` + (c.added ? "added by you, " : "") + (r === null ? "finalist" : n.BY_YOU);
    if (c.m) s += "\n" + n.measures(c).slice(0, 3).map(([l, v]) => `${l}: ${n.fmt(v)}`).join("\n");
    t.textContent = s; t.hidden = false;
    shell.popup(t, { anchor: { x: e.clientX, y: e.clientY }, gap: 14 }).place();
  }
  $("#overlay").addEventListener("mousemove", tip, here);
  $("#overlay").addEventListener("mouseleave", () => ($("#tip").hidden = true), here);

  // ---------- the Show menu, remembered in this browser ----------
  function applyShow() {
    const s = st.show, o = $("#overlay");
    // the menu switches the tasks' own markings while the study makes ground truth, the finder's while it does not
    for (const [k, cls] of [["gtPass", "no-gt-pass"], ["gtAdded", "no-gt-added"], ["gtFrame", "no-gt-frame"]]) o.classList.toggle(cls, truth() && !s[k]);
    for (const [k, cls] of [["pass", "no-pass"], ["fails", "no-fails"], ["nums", "no-nums"], ["lines", "no-lines"]]) o.classList.toggle(cls, !truth() && !s[k]);
    for (const [k, v] of [["--pass-c", s.passC], ["--fail-c", s.failC], ["--pass-w", s.passW + "px"], ["--fail-w", s.failW + "px"]]) o.style.setProperty(k, v);
  }
  {
    const bind = { "show-gt-pass": "gtPass", "show-gt-added": "gtAdded", "show-gt-frame": "gtFrame", "show-pass": "pass", "show-fails": "fails", "show-nums": "nums", "show-lines": "lines", "pass-w": "passW", "pass-c": "passC", "fail-w": "failW", "fail-c": "failC" };
    // the Model menu holds the controls of viewing or of annotating, as study.json says, and Show the frame
    for (const [id, k] of Object.entries(bind)) {
      const inp = $("#" + id);
      if (!inp) continue;
      inp.type === "checkbox" ? (inp.checked = st.show[k]) : (inp.value = st.show[k]);
      inp.oninput = () => {
        st.show[k] = inp.type === "checkbox" ? inp.checked : inp.type === "range" ? +inp.value : inp.value;
        writeJSON(n.SHOW, st.show); applyShow(); n.tellKeys(); if (/C$/.test(k) && st.meta) { st.crops.clear(); n.renderSelected(); }
      };
    }
  }
  // the overlay in the mode the study is in: the tasks' markings while it makes ground truth, the finder's while not
  function markMode() { $("#overlay").classList.toggle("gt", truth()); applyShow(); }
  markMode();

  Object.assign(n, { buildOverlay, drawLines, drawAdded, markResults, placeRing, candAt, applyShow, markMode });
  return {
    pickAt: candAt,
    // annotating, the shell opens the candidate's step of the walk (req/shell/ground-truth/selection)
    pick: (c) => { if (!truth()) n.select(c && st.sel !== c.i ? c.i : null); },
    open: (c) => { if (!truth()) n.select(c.i); },
    zoomed: placeRing,
    // a curated ground truth's final results (req/shell/ground-truth/view): each NoR it marks, ringed, numbered as in its
    // file, and none of the tasks' marks (no areas, no rejected candidates, nothing blacked out): the NoRs a person approved; a file
    // of labels, its labels marked right, and what it judged not NoRs
    showTruth(doc) {
      $("#overlay").querySelector(".truth-marks")?.remove();
      const svg = drawing(), g = el("g", { class: "truth-marks" });
      let nors, added, not = null;
      if (!Array.isArray(doc.labels)) {
        const m = N.load(doc);
        nors = [...m.cands.filter((c) => c.approved).map((c) => ({ id: c.n, x: c.x, y: c.y })),
          ...m.added.filter((a) => a.approved).map((a) => { const [[p, q], [r, t]] = a.lines.length; return { id: N.numberOf(m, a.id), x: (p + r) / 2, y: (q + t) / 2, added: true }; })];
        added = nors.filter((x) => x.added).length;
      } else {
        const labels = doc.labels || [];
        nors = labels.filter((x) => x.label === 1).map((L) => ({ id: L.id, x: L.x, y: L.y, r: L.radius_px, added: L.kind === "missing" }));
        added = nors.filter((x) => x.added).length; not = labels.filter((x) => x.label === 0).length;
      }
      for (const L of nors) {
        const r = L.r || n.MISSING_RADIUS, t = el("text", { x: L.x + r + 1, y: L.y - r });
        t.textContent = L.id ?? "";
        g.append(el("circle", { cx: L.x, cy: L.y, r }), t);
      }
      svg.append(g);
      return `${nors.length} NoR${nors.length === 1 ? "" : "s"} (${added} added by hand)${not == null ? "" : `, ${not} candidate${not === 1 ? "" : "s"} judged not NoRs`}`;
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { $("#overlay").querySelector(".truth-marks")?.remove(); },
  };
}
