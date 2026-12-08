// The Microglia Finder's ground-truth controls (req/shell/study/parts, req/microglia/truth/tasks): the tasks in the left
// bar, one cell at a time, area by area, the walk's area framed on the image and its areas on the minimap, how finished
// the ground truth is, its Save, and the image with no cell before the finder has run. It adds the walk to the page
// module's shared, which the other parts move along.
import * as G from "./gt_actions.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";

// thumbs up and down (Lucide, ISC licence): the tagger's verdict on a cell
const THUMB = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`;

export function mount(shell, mg) {
  const { $ } = shell, st = shell.state, el = shell.svg, AREAS = shell.tasks.areas;
  const areaKey = (a) => "a" + a;
  const areaRows = () => Array.from({ length: mg.areaCount() }, (_, a) => ({ key: areaKey(a), name: `Area ${a + 1}`, title: "Every candidate in the area decided, and the area checked for microglia the finder missed" }));
  let areaOffered = null;

  // The tasks as one walk, area by area, so a whole region of the image is done before the next: in each area its
  // candidates, then the cells added there, each top to bottom, and last the area's check. Each step: {key, a, t, c, done},
  // key "c:<cell>" or "a:<area>", t "cand" or "missed".
  function walk(m = mg.model()) {
    if (!m || !st.W) return [];
    const by = Array.from({ length: mg.areaCount() }, () => ({ cand: [], missed: [] }));
    for (const c of m.cells) by[mg.areaOf(c)][G.isAdded(c.id) ? "missed" : "cand"].push(c);
    const out = [];
    by.forEach((g, a) => {
      for (const t of ["cand", "missed"]) for (const c of g[t].sort((p, q) => p.y - q.y || p.x - q.x)) out.push({ key: "c:" + c.id, a, t, c, done: !!c.verdict });
      out.push({ key: "a:" + a, a, t: "missed", done: mg.areaChecked(a, m) });
    });
    return out;
  }
  // the walk's next step not done after key (from the start when key is null), else null
  function nextOpen(key, w = walk()) {
    const k = w.findIndex((x) => x.key === key);
    return [...w.slice(k + 1), ...w.slice(0, Math.max(k, 0))].find((x) => !x.done && x.key !== key) || null;
  }
  // going to a step sets its cell, its area and what Back returns to; none left: Save
  function goTo(key, { dir = 1, remember = true } = {}) {
    const x = key ? walk().find((y) => y.key === key) : null, was = mg.area;
    if (remember && mg.cur && mg.cur !== (x ? x.key : null)) mg.back.push(mg.cur);
    mg.cur = x ? x.key : null; mg.dir = dir; mg.sel = x?.c ? x.c.id : null; mg.area = x ? x.a : null;
    mg.redraw();
    // entering an area frames it; inside one, the image pans to the cell only when it is out of the middle of the view
    frameArea(mg.area != null && (mg.area !== was || !x.c));
    if (x?.c && mg.area === was) bringIntoView(x.c);
  }
  const goStep = (x, o) => goTo(x ? x.key : null, o);
  mg.moveOn = () => goStep(nextOpen(mg.cur));
  function goArea(a) {
    const steps = walk().filter((x) => x.a === a);
    goStep(steps.find((x) => !x.done) || steps.at(-1));
  }
  function goAreaStep(t) {
    const steps = walk().filter((x) => x.a === mg.area && x.t === t);
    const x = steps.find((y) => !y.done) || steps[0];
    if (x) goStep(x);
  }
  mg.checkArea = (a) => {
    shell.gt.act({ type: "check-area", area: a, grid: AREAS.count(), box: mg.areaPixels(a), on: true });
    if (mg.cur === "a:" + a) mg.moveOn();
  };
  $("#mg-task-skip").onclick = () => { const x = nextOpen(mg.cur); if (x) goStep(x); };
  // Back skips a step that is gone (an added cell removed)
  $("#mg-task-back").onclick = () => {
    const w = walk();
    while (mg.back.length) { const k = mg.back.pop(); if (w.some((x) => x.key === k)) return goTo(k, { dir: -1, remember: false }); }
    mg.redraw();
  };
  $("#mg-area-ok").onclick = () => { if (mg.area != null) mg.checkArea(mg.area); };

  function bringIntoView(c) {
    const sc = $("#scroller"), x = c.x * st.zoom - sc.clientWidth / 2 - sc.scrollLeft, y = c.y * st.zoom - sc.clientHeight / 2 - sc.scrollTop;
    if (Math.abs(x) > sc.clientWidth * 0.35 || Math.abs(y) > sc.clientHeight * 0.35) shell.viewer.focus(c.x, c.y);
  }
  // the area the walk is in, framed on the image, the shell's current area, which its key 4 frames or leaves for the whole
  // image (req/shell/analysis/area-key)
  function frameArea(go) {
    const layer = shell.viewer.layer("mg-area", "tools"), on = mg.tagging() && mg.area != null && !!st.W;
    if (!on) {
      layer.replaceChildren();
      if (areaOffered != null) { areaOffered = null; shell.area.current(null); }
      return;
    }
    const [x0, y0, x1, y1] = mg.areaPixels(mg.area), box = [x0, y0, x1, y1];
    layer.replaceChildren(el("rect", { class: "mg-frame", x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
    if (go || areaOffered !== mg.area) { areaOffered = mg.area; shell.area.current((framed) => (framed ? shell.viewer.frame(box, 0.6) : shell.viewer.fit())); }
    if (go) shell.viewer.frame(box, 0.6);
  }

  // the walk's cell: its crop the box's whole width with a ring at its soma, the verdicts side by side under it
  function card(c) {
    const d = document.createElement("div");
    d.className = "mg-card"; d.dataset.cell = c.id;
    // wider than tall, so the verdicts under it stay in view: the soma and the processes either side of it
    const r = mg.radius(c), halfH = Math.max(24, Math.ceil(r * 3)), halfW = 2 * halfH, width = Math.max(160, Math.round($("#gt-tasks").clientWidth || 280));
    const sx = Math.round(c.x - halfW), sy = Math.round(c.y - halfH), s = width / (2 * halfW), dpr = devicePixelRatio || 1;
    const cv = document.createElement("canvas");
    cv.width = Math.round(width * dpr); cv.height = Math.round(2 * halfH * s * dpr);
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, -sx * s * dpr, -sy * s * dpr);
    const cx0 = Math.max(0, sx), cy0 = Math.max(0, sy), cw = Math.min(st.W, sx + 2 * halfW) - cx0, ch = Math.min(st.H, sy + 2 * halfH) - cy0;
    if (st.plain && cw > 0 && ch > 0) ctx.drawImage(st.plain, cx0, cy0, cw, ch, cx0, cy0, cw, ch);
    ctx.lineWidth = 1.5 / s; ctx.strokeStyle = "#ff00ff";
    ctx.beginPath(); ctx.arc(c.x, c.y, r + 2 / s, 0, 2 * Math.PI); ctx.stroke();
    const v = document.createElement("div");
    v.className = "verdict"; v.setAttribute("role", "group"); v.setAttribute("aria-label", "Your verdict");
    const added = G.isAdded(c.id);
    for (const [cls, on, help, say] of [
      ["up", c.verdict === "yes", c.verdict === "yes" ? (added ? "You added this microglia" : "You said this is a microglia. Click to undo") : "A microglia", c.verdict === "yes" && !added ? null : "yes"],
      ["down", c.verdict === "no", added ? "Not a microglia: remove it" : c.verdict === "no" ? "You said this is not a microglia. Click to undo" : "Not a microglia", c.verdict === "no" ? null : "no"],
    ]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = cls + (on ? " on" : ""); b.innerHTML = THUMB;
      b.dataset.help = help; b.setAttribute("aria-label", help); b.setAttribute("aria-pressed", String(on));
      // a verdict moves the walk on to its next step not done
      b.onclick = (e) => { e.stopPropagation(); if (!mg.decide(c.id, say)) return; if (say) mg.moveOn(); };
      v.append(b);
    }
    d.append(cv, v);
    return d;
  }

  // how finished the ground truth is, each issue it can have resolved or not
  function state(m, w) {
    const open = m ? m.cells.filter((c) => !c.verdict).length : 0, left = mg.areaCount() - w.filter((x) => x.key.startsWith("a:") && x.done).length;
    const items = [
      { level: "warn", grade: true, ok: !open, text: open ? `Decide every candidate: ${open} left` : "Decide every candidate" },
      { level: "warn", grade: true, ok: !left, text: left ? `Check every area for missed microglia: ${left} of ${mg.areaCount()} left` : "Check every area for missed microglia" },
    ];
    return { state: !m ? "todo" : m && G.final(m) ? "done" : w.some((x) => x.done) ? "part" : "todo", items };
  }
  const submit = () => {
    const m = mg.model(), w = walk(m);
    shell.submitTruth({ count: m ? m.cells.filter((c) => c.verdict).length + m.checked.length : 0, items: state(m, w).items,
      empty: "Decide on the candidates, or click the image to add a cell the finder missed." });
  };

  function render(m) {
    const ready = !!m && !!st.W, tagging = mg.tagging();
    const w = ready ? walk(m) : [];
    // the walk starts at its first step not done; a step gone (an added cell removed) goes on from its area's check
    if (ready && tagging && mg.cur === undefined) { const x = nextOpen(null, w); mg.cur = x ? x.key : null; mg.sel = x?.c ? x.c.id : null; mg.area = x ? x.a : null; frameArea(true); }
    if (ready && mg.cur && !w.some((x) => x.key === mg.cur)) { mg.cur = "a:" + mg.area; mg.sel = null; }
    if (!ready || !tagging) { if (shell.makesTruth && !tagging) { mg.cur = undefined; mg.area = null; mg.back = []; } }
    // rows made anew for another grid would take what is on the open one with them
    if (!shell.tasks.row(areaKey(mg.areaCount() - 1)) || shell.tasks.row(areaKey(mg.areaCount()))) $("#mg-tasks").append($("#mg-task-tools"), $("#mg-task-now"), $("#mg-area-check"));
    shell.tasks.list(areaRows());
    for (let a = 0; a < mg.areaCount(); a++) {
      const steps = w.filter((x) => x.a === a);
      shell.tasks.count(areaKey(a), ready ? steps.filter((x) => x.done).length : null, steps.length || 1, ready && steps.every((x) => x.done), "");
    }
    const step = w.find((x) => x.key === mg.cur), inArea = ready && tagging && mg.area != null;
    const li = shell.tasks.open(inArea ? areaKey(mg.area) : ready ? "submit" : null);
    const tools = $("#mg-task-tools"), now = $("#mg-task-now"), check = $("#mg-area-check");
    if (li && inArea) {
      li.querySelector(".task-head").append(tools);
      li.querySelector(".task-body").append(now, check);
      const cands = w.filter((x) => x.a === mg.area && x.t === "cand"), did = cands.filter((x) => x.done).length, checked = mg.areaChecked(mg.area, m);
      shell.tasks.steps(areaKey(mg.area), [
        { key: "cand", name: "Candidates", said: cands.length ? `${did}/${cands.length}` : "none", done: did === cands.length },
        { key: "missed", name: "Missed", said: checked ? "done" : "to do", done: checked },
      ], step?.t, goAreaStep);
    } else { $("#mg-tasks").append(tools, now, check); shell.tasks.steps(null); }
    tools.hidden = !li || !inArea;
    check.hidden = !inArea || !mg.cur?.startsWith("a:");
    $("#mg-task-skip").disabled = !ready || !nextOpen(mg.cur, w);
    $("#mg-task-back").disabled = !mg.back.length;
    $("#mg-area-ok").disabled = mg.area == null;
    const c = inArea && step?.c ? step.c : null;
    now.hidden = !c;
    $("#mg-task-card").replaceChildren(...(c ? [card(c)] : []));
    frameArea(false);
    drawAreaMap(ready && tagging, w);
    const s = state(m, w), open = s.items.filter((t) => t.grade && !t.ok);
    shell.tasks.ready(!!st.img, st.img ? s.state : undefined, (open.length ? open.map((t) => t.text + ".").join(" ") : "Every task is done.") + " Click to export or submit.");
    shell.actions.report({ tagging, step: !!mg.cur });
  }
  // the areas on the minimap (req/shell/ground-truth/area-map): each done, begun or not started; a click opens one
  function drawAreaMap(on, w) {
    if (!on) return shell.viewer.areaMap(null);
    const by = new Map();
    for (const x of w) by.set(x.a, [...(by.get(x.a) || []), x]);
    shell.viewer.areaMap({ n: AREAS.count(), now: mg.area, state(a) {
      const steps = by.get(a), did = steps.filter((x) => x.done).length;
      return { mark: did === steps.length ? "done" : did ? "part" : "", title: `Area ${a + 1}: ${did === steps.length ? "done" : did ? `${did} of ${steps.length} steps done` : "not started"}` };
    }, pick(a) { goArea(a); } });
  }
  // the walk settles what is on show before the layers draw it
  mg.draws.unshift((m) => render(m));
  mg.walk = () => walk().map(({ key, a, t, done }) => ({ key, a, t, done }));
  AREAS.on(() => { mg.cur = undefined; mg.back = []; mg.redraw(); });

  shell.tasks.list(areaRows(), {
    submit,
    pick: (k) => { if (mg.model() && k.startsWith("a")) goArea(+k.slice(1)); },
    // a cell on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf: (id) => walk().filter((x) => x.c?.id === id).map((x) => ({ task: areaKey(x.a), step: x.t, item: x.key, done: x.done })),
    go: (x) => goTo(x.item),
    current: () => (mg.cur ? { task: areaKey(mg.area), step: walk().find((x) => x.key === mg.cur)?.t ?? "missed", item: mg.cur } : null),
    tagging: (on) => {
      $("#show-gt-frame") && ($("#show-gt-frame").disabled = !on);
      mg.cur = undefined; mg.back = []; mg.area = null; mg.sel = null;
      mg.redraw();
    },
  });

  return {
    // the image alone, with no cell
    blank: () => G.blank(mg.imageInfo()),
    // the walk's next or last step (a sideways swipe)
    step: (dir) => { if (mg.tagging()) (dir > 0 ? $("#mg-task-skip") : $("#mg-task-back")).click(); },
  };
}
