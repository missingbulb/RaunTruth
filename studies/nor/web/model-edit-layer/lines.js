// The NoR Finder's model edit layer (req/shell/study/parts): a NoR added by hand where the finder proposed none, or removed,
// and the measuring lines' ends dragged on a card's crop, each a GT action. What it needs of the study's page is the page
// module's shared, to which it adds what the cards and the right-click menu edit with.
import * as N from "../ground-truth-tasks/gt_actions.js";

// The measuring lines after a handle (line k, end j) is dragged to P. The two green ends and the two red
// ends stay on one straight axis, in order and at least a pixel apart. A red end only slides along it. A
// green end turns the axis, through P, about the other green end, and every other point keeps its
// distance from that end.
// A width end sets where along the axis the width is measured and, mirrored across the axis, how wide.
export function dragLines(L, k, j, P) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const at = (o, u, s) => [o[0] + s * u[0], o[1] + s * u[1]], unit = (a) => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n]; };
  const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [A, B] = L.length, u = unit(sub(B, A)), n = [-u[1], u[0]], len = Math.hypot(...sub(B, A));
  const wc = mid(L.width), hw = Math.hypot(...sub(L.width[1], L.width[0])) / 2, side = Math.sign(dot(sub(L.width[0], wc), n)) || 1;
  if (k === "width") {
    const s = Math.max(0, Math.min(len, dot(sub(P, A), u))), off = dot(sub(P, A), n), c = at(A, u, s);
    const w = Math.max(0.5, Math.abs(off)), sg = Math.sign(off) || 1, out = [at(c, n, sg * w), at(c, n, -sg * w)];
    return { ...L, width: j === 0 ? out : [out[1], out[0]] };
  }
  // the turning end, and the distance of each point from it along the axis
  const piv = k === "length" ? 1 - j : dot(sub(L.red[j], A), u) < len / 2 ? 1 : 0;
  const O = L.length[piv], v = unit(sub(L.length[1 - piv], O)), d = (p) => dot(sub(p, O), v);
  const pts = [["length", 1 - piv, len], ["red", 0, d(L.red[0])], ["red", 1, d(L.red[1])]].sort((a, b) => a[2] - b[2]);
  const me = pts.findIndex(([kk, jj]) => kk === k && jj === j);
  const lo = me > 0 ? pts[me - 1][2] + 1 : 1, hi = me < pts.length - 1 ? pts[me + 1][2] - 1 : Infinity;
  const nv = k === "red" ? v : unit(sub(P, O)), nn = [-nv[1] * Math.sign(dot(n, [-v[1], v[0]])), nv[0] * Math.sign(dot(n, [-v[1], v[0]]))];
  pts[me][2] = Math.max(lo, Math.min(hi, k === "red" ? d(P) : Math.hypot(...sub(P, O))));
  const out = { length: [[...A], [...B]], red: [[...L.red[0]], [...L.red[1]]] };
  for (const [kk, jj, s] of pts) out[kk][jj] = at(O, nv, s);
  out.length[piv] = [...O];
  const far = pts.find(([kk]) => kk === "length")[2], ws = Math.max(0, Math.min(far, d(wc))), c = at(O, nv, ws);
  return { ...L, ...out, width: [at(c, nn, side * hw), at(c, nn, -side * hw)] };
}

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell, n) {
  const st = shell.state, el = shell.svg;
  const truth = () => shell.makesTruth, tagging = () => truth() && shell.tasks.tagging();
  const act = (action) => shell.gt.act(action);

  function addAdded(x, y) {
    if (!n.rooted()) return;
    const id = N.nextAdded(shell.gt.model()), r1 = (v) => Math.round(v * 10) / 10, to = [r1(x), r1(y)];
    if (!act({ type: "add", cand: id, to, lines: n.typicalLines(...to) })) return;
    st.sel = id;
    if (tagging() && st.meta) n.goTo("c:" + st.sel);
  }
  // thumbing an added NoR down removes it, as its card's Remove does
  function removeAdded(k) {
    const id = st.added[k]?.id;
    if (id == null) return;
    if (st.sel === id) st.sel = null;
    act({ type: "delete", cand: id });
  }

  // bars, length labels and draggable ends over a crop, in its own turned coordinates
  function cropMarks(c, L, g) {
    const o = st.opt, f = st.um || 1, svg = el("svg", { class: "marks", viewBox: `${g.u0} ${g.v0} ${g.uw} ${g.vw}`, width: g.uw * g.s, height: g.vw * g.s });
    const px = 1 / g.s, line = (k, cls) => { const [[a, b], [p, q]] = L[k].map(g.toUV); return el("line", { x1: a, y1: b, x2: p, y2: q, class: cls }); };
    const draw = () => {
      svg.replaceChildren();
      if (o.bars) svg.append(line("length", "bar"), line("width", "bar"), line("red", "bar r"));
      if (o.lenImg) {
        for (const [k, cls, dy] of [["length", "", -5], ["red", "r", 11]]) {
          const [[a, b], [p, q]] = L[k].map(g.toUV), t = el("text", { x: (a + p) / 2, y: Math.min(b, q) + dy * px, class: cls, "font-size": 10 * px, "stroke-width": 2 * px });
          t.textContent = n.fmt(n.dist(L[k]) * f, 1); svg.append(t);
        }
      }
      if (o.adjust && (truth() || n.result(c.i) === null)) for (const k of ["length", "red", "width"]) L[k].forEach((p, j) => {
        const [u, v] = g.toUV(p), h = el("circle", { cx: u, cy: v, r: 4 * px, class: "handle" + (k === "red" ? " r" : k === "width" ? " w" : ""), "stroke-width": px });
        h.dataset.k = k; h.dataset.j = j; svg.append(h);
      });
    };
    draw();
    // a handle goes wherever it is dragged; the result is kept in image coordinates
    svg.addEventListener("pointerdown", (e) => {
      const h = e.target.closest(".handle"); if (!h) return;
      e.preventDefault(); e.stopPropagation();
      const k = h.dataset.k, j = +h.dataset.j, from = L;
      const move = (ev) => {
        const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const q = pt.matrixTransform(svg.getScreenCTM().inverse());
        L = dragLines(from, k, j, g.toXY([q.x, q.y])); draw();
      };
      const drop = () => {
        if (L === from) return;
        // only the lines that moved are the action's
        const r2 = (seg) => seg.map((p) => p.map((v) => Math.round(v * 100) / 100)), moved = {};
        for (const k of ["length", "red", "width"]) if (JSON.stringify(r2(L[k])) !== JSON.stringify(r2(from[k]))) moved[k] = r2(L[k]);
        if (Object.keys(moved).length) act({ type: "set-lines", cand: c.id, lines: moved });
      };
      shell.drag(svg, e, { move, drop, cancel: () => { L = from; draw(); } });
    });
    return svg;
  }

  Object.assign(n, { addAdded, removeAdded, cropMarks });
  return {};
}
