// The NoR Finder's model edit layer (req/shell/study/parts): a NoR added by hand where the finder proposed none, or removed,
// and the measuring lines' ends dragged on a card's crop, each a GT action. What it needs of the study's page is the page
// module's shared, to which it adds what the cards and the right-click menu edit with.
import * as N from "../model/gt_actions.js";
import { dragLines, movedLines } from "../model/lines.js";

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
        const moved = movedLines(from, L);
        if (Object.keys(moved).length) act({ type: "set-lines", cand: c.id, lines: moved });
      };
      shell.drag(svg, e, { move, drop, cancel: () => { L = from; draw(); } });
    });
    return svg;
  }

  Object.assign(n, { addAdded, removeAdded, cropMarks });
  return {};
}
