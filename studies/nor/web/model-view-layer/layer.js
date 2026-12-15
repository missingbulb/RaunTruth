// The NoR Finder's model view layer (req/shell/study/parts): the candidates' outlines, numbers and measuring lines over the
// image, the NoRs added by hand, the selection ring, a candidate's tip under the pointer, the Show menu's look of all
// these, and a curated ground truth's NoRs. Each is drawn from the shell's watched state (req/shell/study/watched), a
// candidate alone as its verdict or lines change.
import * as N from "../model/gt_actions.js";
import * as C from "../model/candidates.js";
import * as W from "../model/walk.js";
/** @import { NorPartShell, NorShared, NorSnapshot, ShowSettings } from "../nor.js" */
/** @import { AddedCand, Cand, FoundCand, Run } from "../model/candidates.js" */
/** @import { Lines, ModelCand, NorModel, TruthDoc, LabelsDoc, NodesDoc } from "../model/gt_actions.js" */
/** @import { Frozen, PartHooks, PageImage } from "../../../../web/study/study_contract.js" */
/** @import { Stringifying, SetsAnyAttribute } from "../dom_strings.js" */
/**
 * @typedef {Readonly<{ c: FoundCand, mc: ModelCand | null, tagging: boolean }>} Item a run's candidate as drawn
 * @typedef {Readonly<{ c: AddedCand, tagging: boolean, n: number }>} AddedItem an added NoR as drawn
 * @typedef {{ g: SVGGElement, lines: SVGGElement, cls: string | null, L: string | undefined }} Drawn
 */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
/** @type {readonly never[]} */
const NONE = Object.freeze([]);
/** @param {NorPartShell} shell @param {Frozen<NorShared>} shared @returns {PartHooks<Cand, TruthDoc>["model-view-layer"]} */
export function mount(shell, { SHOW }) {
  const { $, writeJSON } = shell, w = shell.watched, el = shell.svg, st = shell.state;
  // a listener outside the study's own panels lasts only while the study is on show
  const here = { signal: shell.signal };
  // the study's own drawing over the image (req/shell/image/layers): the model, its candidates, added NoRs and the selection ring
  const drawing = () => shell.viewer.layer("nor", "model");
  /** @type {[key: keyof Lines, cls: string][]} */
  const MEASURED = /** @type {(keyof Lines)[]} */ (["length", "width", "red"]).map((k) => [k, k === "red" ? "r" : ""]);
  /** @param {Lines} L */
  const lineEls = (L) => MEASURED.map(([k, cls]) => { const [[x1, y1], [x2, y2]] = L[k]; return el("line", { x1, y1, x2, y2, ...(cls ? { class: cls } : {}) }); });

  // ---------- the run's candidates ----------
  // the run's outlines, built again for each run; the ring over them
  let /** @type {SVGElement | null} */ into = null, /** @type {(SVGCircleElement & SetsAnyAttribute) | null} */ ring = null;
  /** @type {Map<number, Drawn>} */
  const drawn = new Map();
  // a run's candidate as the layer holds it, beside the ring and the marks of others
  const isCand = (/** @type {Element} */ n) => n.localName === "g" && n.hasAttribute("data-i");
  w.watch("overlay", (s) => s.study.run, () => {
    const svg = drawing(); drawn.clear();
    // a run on the same layer keeps the candidates drawn, for the run's own to be drawn over them (req/shell/rendering/no-rebuild)
    if (svg === into && ring?.isConnected) { for (const n of [...svg.children]) if (n !== ring && !isCand(n) && !n.matches(".added-marks")) n.remove(); return; }
    svg.replaceChildren();
    ring = el("circle", { class: "ring", hidden: "" });
    svg.append(ring); into = svg;
  });
  // a run's candidate as drawn: itself, the model's own of it (its verdict and lines), and the mode
  /** @type {WeakMap<FoundCand, Item>} */
  const items = new WeakMap();
  /** @param {FoundCand} c @param {ModelCand | null} mc @param {boolean} tagging @returns {Item} */
  const itemOf = (c, mc, tagging) => {
    let it = items.get(c);
    if (!it || it.mc !== mc || it.tagging !== tagging) items.set(c, (it = Object.freeze({ c, mc, tagging })));
    return it;
  };
  const listed = w.memo((/** @type {NorModel | null} */ m, /** @type {Run | null} */ run, /** @type {boolean} */ tagging) => (run ? Object.freeze(run.order.map((c) => itemOf(c, C.modelCand(m, c.i), tagging))) : NONE));
  // each candidate as a finalist or rejected by the user, and while the study makes ground truth, as reviewed or not
  /** @param {NorModel | null} m @param {FoundCand} c @param {boolean} tagging */
  const classOf = (m, c, tagging) => {
    const v = C.verdicts(m).get(c.i);
    return (C.result(m, c.i) === null ? "pass" : "fail") + (v ? " forced" : "") + (tagging ? " " + C.reviewed(v) : "");
  };
  /** @param {FoundCand} c @param {Run} run @returns {Drawn} */
  function made(c, run) {
    const g = el("g", { "data-i": c.i });
    g.append(el("path", { class: "red", d: C.outline(c, c.blk, 1) }), el("path", { d: C.outline(c, c.blk, 2) }));
    const lines = el("g", { class: "lines" }); g.append(lines);
    const t = el("text", { x: c.bb[2] + 0.5, y: c.bb[1] }), num = el("tspan", { class: "num" });
    /** @type {Stringifying<"textContent">} */ (num).textContent = run.numbers.get(c.i); t.append(num); g.append(t);
    const [a, b, cc, d] = c.bb; g.append(el("rect", { class: "hit", x: a, y: b, width: cc - a, height: d - b }));
    return { g, lines, cls: null, L: undefined };
  }
  // a candidate's look and lines, each set where it changed
  /** @param {Drawn} e @param {FoundCand} c @param {NorSnapshot} s */
  function styled(e, c, s) {
    const cls = classOf(s.model, c, s.ui.tagging);
    if (cls !== e.cls) { e.g.setAttribute("class", cls); e.cls = cls; }
    const L = C.linesOf(s.model, c), key = JSON.stringify(L);
    if (key !== e.L) { shell.replaceChanged(e.lines, ...(L ? lineEls(L) : [])); e.L = key; }
  }
  /** @type {Item[]} */
  let changed = [];
  w.watchEach("candidates", (s) => listed(s.model, s.study.run, s.ui.tagging), (it) => it.c.i, {
    enter: (it) => changed.push(it), update: (it) => changed.push(it),
    exit: (it) => { drawn.get(it.c.i)?.g.remove(); drawn.delete(it.c.i); },
    done: (list, s) => {
      const todo = changed; changed = [];
      if (!into?.isConnected) return;
      const run = /** @type {Run} */ (s.study.run);
      if (!drawn.size) {
        const fresh = list.map(({ c }) => { const e = made(c, run); styled(e, c, s); drawn.set(c.i, e); return e.g; });
        const others = [...into.children].filter((n) => n !== ring && !isCand(n));
        shell.replaceChanged(into, ...fresh, /** @type {SVGCircleElement} */ (ring), ...others);
        // each candidate is the node the layer kept
        [...drawn.values()].forEach((e, k) => { e.g = /** @type {SVGGElement} */ (into?.children[k]); e.lines = /** @type {SVGGElement} */ (e.g.querySelector(":scope > .lines")); });
        return;
      }
      for (const { c } of todo) {
        let e = drawn.get(c.i);
        if (!e) {
          e = made(c, run); drawn.set(c.i, e);
          const k = list.findIndex((x) => x.c === c), next = list.slice(k + 1).find((x) => drawn.get(x.c.i)?.g.isConnected);
          into.insertBefore(e.g, next ? /** @type {Drawn} */ (drawn.get(next.c.i)).g : ring);
        }
        styled(e, c, s);
      }
    },
  });

  // the selection ring round the selected candidate, its gap as wide on screen at every zoom
  w.watch("ring", (s) => {
    const { p } = W.walkOf(s, shell.tasks.areas);
    return { c: C.candOf(s.model, s.study.run, p.sel), zoom: s.ui.zoom, run: s.study.run };
  }, ({ c, zoom }) => {
    if (!ring) return;
    ring.toggleAttribute("hidden", !c);
    if (!c) return;
    const [a, b, cc, d] = c.bb;
    ring.setAttribute("cx", (a + cc) / 2); ring.setAttribute("cy", (b + d) / 2);
    ring.setAttribute("r", Math.hypot(cc - a, d - b) / 2 + 4 / zoom);
  }, { same: w.shallow });

  // ---------- the NoRs added by hand, on the image: the lines, and until the user decides, the circle, glowing ----------
  /** @type {WeakMap<AddedCand, AddedItem>} */
  const addedItems = new WeakMap();
  /** @param {AddedCand} c @param {boolean} tagging @param {number} n @returns {AddedItem} */
  const addedItem = (c, tagging, n) => {
    let it = addedItems.get(c);
    if (!it || it.tagging !== tagging || it.n !== n) addedItems.set(c, (it = Object.freeze({ c, tagging, n })));
    return it;
  };
  const addedListed = w.memo((/** @type {NorModel | null} */ m, /** @type {Run | null} */ run, /** @type {boolean} */ tagging, /** @type {PageImage | null} */ image) => (image ? Object.freeze(C.addedCands(m).map((c) => addedItem(c, tagging, C.numOf(run, c)))) : NONE));
  /** @param {AddedItem} item */
  function addedMark({ c, tagging, n }) {
    const v = c.verdict, r = C.radiusOf(c), a = el("g", { "data-i": c.i, class: "added" + (tagging ? " " + C.reviewed(v) : "") });
    const t = el("text", { x: c.cx + r + 1, y: c.cy - r }); /** @type {Stringifying<"textContent">} */ (t).textContent = n;
    if (!v) a.append(el("circle", { class: "glow", cx: c.cx, cy: c.cy, r }));
    const lines = el("g", { class: "lines" }); lines.append(...lineEls(c.lines));
    a.append(lines, t, el("circle", { class: "hit", cx: c.cx, cy: c.cy, r }));
    return a;
  }
  let /** @type {SVGGElement | null} */ group = null;
  /** @type {Map<string, SVGGElement>} */
  const marks = new Map();
  w.watchEach("added", (s) => addedListed(s.model, s.study.run, s.ui.tagging, s.page.image), (it) => it.c.id, {
    enter: (it, k) => { if (group?.isConnected) { const a = addedMark(it); marks.set(it.c.id, a); group.insertBefore(a, group.children[k] ?? null); } },
    // a mark drawn again is the same group, changed where it differs (req/shell/rendering/no-rebuild)
    update: (it) => { const a = addedMark(it), was = marks.get(it.c.id); if (!was) return; was.setAttribute("class", /** @type {string} */ (a.getAttribute("class"))); shell.replaceChanged(was, ...a.childNodes); },
    exit: (it) => { marks.get(it.c.id)?.remove(); marks.delete(it.c.id); },
    done: (list) => {
      if (group?.isConnected || !list.length) return;
      $("#overlay").querySelector(".added-marks")?.remove();
      group = el("g", { class: "added-marks" }); marks.clear();
      for (const it of list) { const a = addedMark(it); marks.set(it.c.id, a); group.append(a); }
      drawing().append(group);
    },
  });

  // ---------- the tip under the pointer ----------
  /** @param {MouseEvent} e */
  function candAt(e) {
    const g = /** @type {(SVGElement & { dataset: { i: string } }) | null} */ (/** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest("g[data-i]")), s = w.get();
    return g ? C.candOf(s.model, s.study.run, g.dataset.i[0] === "u" ? g.dataset.i : +g.dataset.i) : null;
  }
  /** @param {MouseEvent} e */
  function tip(e) {
    const c = candAt(e), t = $("#tip"), s = w.get(), run = s.study.run;
    if (!c || $("#scroller").classList.contains("dragging")) { t.hidden = true; return; }
    const r = C.result(s.model, c.i);
    let text = `${C.nameOf(run, c)} ` + (c.added ? "added by you, " : "") + (r === null ? "finalist" : C.BY_YOU);
    if (c.m) text += "\n" + C.measures(s.model, c, st.um).slice(0, 3).map(([l, v]) => `${l}: ${C.fmt(v)}`).join("\n");
    t.textContent = text; t.hidden = false;
    shell.popup(t, { anchor: { x: e.clientX, y: e.clientY }, gap: 14 }).place();
  }
  $("#overlay").addEventListener("mousemove", tip, here);
  $("#overlay").addEventListener("mouseleave", () => ($("#tip").hidden = true), here);

  // ---------- the Show menu, remembered in this browser ----------
  // the overlay in the mode the study is in, the tasks' markings while it makes ground truth, the finder's while not:
  // the menu switches the tasks' own markings then, the finder's otherwise
  w.watch("show", (s) => ({ show: /** @type {Readonly<ShowSettings>} */ (s.study.show), tagging: s.ui.tagging }), ({ show: v, tagging }) => {
    const o = $("#overlay");
    o.classList.toggle("gt", tagging);
    for (const [k, cls] of /** @type {[keyof ShowSettings, string][]} */ ([["gtPass", "no-gt-pass"], ["gtAdded", "no-gt-added"], ["gtFrame", "no-gt-frame"]])) o.classList.toggle(cls, tagging && !v[k]);
    for (const [k, cls] of /** @type {[keyof ShowSettings, string][]} */ ([["pass", "no-pass"], ["fails", "no-fails"], ["nums", "no-nums"], ["lines", "no-lines"]])) o.classList.toggle(cls, !tagging && !v[k]);
    for (const [k, x] of [["--pass-c", v.passC], ["--fail-c", v.failC], ["--pass-w", v.passW + "px"], ["--fail-w", v.failW + "px"]]) o.style.setProperty(k, x);
  }, { same: w.shallow });
  {
    /** @type {Record<string, keyof ShowSettings>} */
    const bind = { "show-gt-pass": "gtPass", "show-gt-added": "gtAdded", "show-gt-frame": "gtFrame", "show-pass": "pass", "show-fails": "fails", "show-nums": "nums", "show-lines": "lines", "pass-w": "passW", "pass-c": "passC", "fail-w": "failW", "fail-c": "failC" };
    // the Model menu holds the controls of viewing or of annotating, as study.json says, and Show the frame
    const show = /** @type {Readonly<ShowSettings>} */ (w.get().study.show);
    for (const [id, k] of Object.entries(bind)) {
      const inp = /** @type {HTMLInputElement | null} */ ($("#" + id));
      if (!inp) continue;
      inp.type === "checkbox" ? (inp.checked = /** @type {boolean} */ (show[k])) : (/** @type {Stringifying<"value">} */ (inp).value = show[k]);
      inp.oninput = () => {
        const now = Object.freeze({ .../** @type {Readonly<ShowSettings>} */ (w.get().study.show), [k]: inp.type === "checkbox" ? inp.checked : inp.type === "range" ? +inp.value : inp.value });
        writeJSON(SHOW, now); w.set({ show: now });
      };
    }
  }

  return {
    pickAt: candAt,
    // annotating, the shell opens the candidate's step of the walk (req/shell/ground-truth/selection)
    pick: (c) => { if (!shell.makesTruth) w.set({ selected: c && w.get().ui.selected !== c.i ? c.i : null }); },
    open: (c) => { if (!shell.makesTruth) w.set({ selected: c.i }); },
    // a curated ground truth's final results (req/shell/ground-truth/view): each NoR it marks, ringed, numbered as in its
    // file, and none of the tasks' marks (no areas, no rejected candidates, nothing blacked out): the NoRs a person approved; a file
    // of labels, its labels marked right, and what it judged not NoRs
    showTruth(doc) {
      $("#overlay").querySelector(".truth-marks")?.remove();
      const svg = drawing(), g = el("g", { class: "truth-marks" });
      let /** @type {{ id?: number | string | null, x: number, y: number, r?: number, added?: boolean }[]} */ nors, added, /** @type {number | null} */ not = null;
      if (!Array.isArray(doc.labels)) {
        const m = N.load(/** @type {NodesDoc} */ (doc));
        nors = [...m.cands.filter((c) => c.approved).map((c) => ({ id: c.n, x: c.x, y: c.y })),
          ...m.added.filter((a) => a.approved).map((a) => { const [[p, q], [r, t]] = a.lines.length; return { id: N.numberOf(m, a.id), x: (p + r) / 2, y: (q + t) / 2, added: true }; })];
        added = nors.filter((x) => x.added).length;
      } else {
        const labels = doc.labels || [];
        nors = labels.filter((x) => x.label === 1).map((L) => ({ id: L.id, x: L.x, y: L.y, r: L.radius_px, added: L.kind === "missing" }));
        added = nors.filter((x) => x.added).length; not = labels.filter((x) => x.label === 0).length;
      }
      for (const L of nors) {
        const r = L.r || C.MISSING_RADIUS, t = el("text", { x: L.x + r + 1, y: L.y - r });
        /** @type {Stringifying<"textContent">} */ (t).textContent = L.id ?? "";
        g.append(el("circle", { cx: L.x, cy: L.y, r }), t);
      }
      svg.append(g);
      return `${nors.length} NoR${nors.length === 1 ? "" : "s"} (${added} added by hand)${not == null ? "" : `, ${not} candidate${not === 1 ? "" : "s"} judged not NoRs`}`;
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { $("#overlay").querySelector(".truth-marks")?.remove(); },
  };
}
