// The Microglia Finder's model edit layer (req/shell/study/parts): while annotating, a cell the finder missed added where
// the tagger clicks in the walk's area, outlined as Grow would; and with an outline tool on (req/microglia/truth/outline-tools),
// the walk's cell's outline changed by it, each change one GT action: Grow, a click pulling in what the brightest path
// from the soma reaches there; Brush, a stroke painting pixels in; Erase, a stroke taking them out, the cell keeping only
// what stays joined to its soma, so a stroke across a process cuts it off. No tool paints over another cell's pixels.
import { added, cell, cellAt, fieldOf, inArea } from "../model/cells.js";
import { decode, encode, has, within, joined, stroke } from "../model/masks.js";
import { pathLevels, at, levelAt, REACH_UM } from "../model/grow.js";
import { outlineImage } from "../model/outline_image.js";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

// the image's Iba1, by place among the study's channels (study.json)
const IBA1 = 1;
// the level a cell added by a click is first outlined at, in robust sigmas over the local background (model/grow.js)
export const ADDED_LEVEL = 3;

export function mount(shell) {
  const { $ } = shell, st = shell.state, w = shell.watched;
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  const field = w.memo((n, image) => fieldOf(shell.tasks.areas, n, image));
  const um = () => st.um || 0.338;
  const iba1 = () => (st.img && st.img.n > IBA1 ? st.img.planes.subarray(IBA1 * st.W * st.H, (IBA1 + 1) * st.W * st.H) : null);
  // the cell a tool works on: the walk's, while annotating with a tool on
  const target = () => { const s = w.get(); return tagging() && s.study.tool ? cell(s.model, s.ui.selected) : null; };
  // whether another cell than id holds image pixel (x, y)
  const takenBy = (m, id) => {
    const others = (m?.cells ?? []).filter((c) => c.id !== id && c.mask && c.verdict !== "no").map((c) => decode(c.mask));
    return (x, y) => others.some((o) => has(o, x, y));
  };
  const centre = (c) => c.nucleus ? [c.nucleus[0] + 0.5, c.nucleus[1] + 0.5] : [c.x, c.y];
  // Grow's map of a cell, kept until another cell or image
  let grown = null;
  const mapOf = (c) => {
    const key = `${st.fileName}|${c.id}|${centre(c).join()}`;
    if (grown?.key !== key) { const p = iba1(); grown = p ? { key, map: pathLevels(p, st.W, st.H, centre(c), um()) } : null; }
    return grown?.map ?? null;
  };
  // a tool's outline kept: the part joined to the nucleus (else to the soma's centre, else all of it, for an outline
  // that holds neither)
  const commit = (c, o, tool) => {
    const seed = [c.nucleus, [Math.floor(c.x), Math.floor(c.y)]].find((p) => p && has(o, p[0], p[1]));
    const mask = encode(seed ? joined(o, ...seed) : o);
    if (mask) shell.gt.act({ type: "outline", cell: c.id, mask, tool });
  };

  // the outline being painted, shown over the model until it is let go (req/shell/study/drag-preview)
  let preview = null;
  const show = (o) => {
    preview?.remove(); preview = null;
    if (!o) return;
    preview = outlineImage(shell.svg, o, "#ff00ff", { edge: 1, fill: 0.3 });
    if (preview) shell.viewer.layer("mg-edit", "tools").replaceChildren(preview);
  };

  function paint(e, c, tool) {
    const s = w.get(), r = Math.max(0.5, s.study.brush), reach = REACH_UM / um(), [cx, cy] = centre(c);
    const box = [Math.max(0, Math.floor(cx - reach)), Math.max(0, Math.floor(cy - reach)), Math.min(st.W, Math.ceil(cx + reach)), Math.min(st.H, Math.ceil(cy + reach))];
    const o = within(c.mask ? decode(c.mask) : null, box), points = [shell.viewer.toImage(e)], taken = takenBy(s.model, c.id), v = tool === "brush" ? 1 : 0;
    stroke(o, points, r, v, taken); show(o);
    shell.drag($("#scroller"), e, {
      move: (ev) => { const p = shell.viewer.toImage(ev); stroke(o, [points.at(-1), p], r, v, taken); points.push(p); show(o); },
      drop: () => { show(null); commit(c, o, tool); },
      cancel: () => show(null),
    });
  }
  function grow(e, c) {
    const map = mapOf(c), [x, y] = shell.viewer.toImage(e);
    if (!map) return;
    const t = levelAt(map, x, y);
    if (!(t > -Infinity)) return shell.status("Grow reaches only within 40 µm of the cell's soma.");
    const reached = at(map, t, takenBy(w.get().model, c.id)), o = within(c.mask ? decode(c.mask) : null, [map.x0, map.y0, map.x0 + map.w, map.y0 + map.h]);
    for (let i = 0; i < o.on.length; i++) o.on[i] |= reached.on[i];
    commit(c, o, "grow");
  }

  // a press with a tool on is the tool's; without one, a click, not a drag, on no cell adds one there
  let press = null;
  $("#scroller").addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const c = target();
    if (c) {
      e.preventDefault();
      const tool = w.get().study.tool;
      if (tool === "grow") grow(e, c); else paint(e, c, tool);
      return;
    }
    press = tagging() && !cellAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom)) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  }, { signal: shell.signal });
  $("#scroller").addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !tagging()) return;
    const [x, y] = shell.viewer.toImage(e), s = w.get();
    if (!s.model || !inArea(field(s.ui.areas, s.page.image), s.ui.area, x, y)) return;
    // the cell added is outlined as Grow outlines from where it was clicked, where the image is there to read
    const plane = iba1(), a = added(s.model, x, y);
    if (plane) {
      const map = pathLevels(plane, st.W, st.H, [x, y], um()), o = joined(at(map, ADDED_LEVEL, takenBy(s.model, null)), Math.floor(x), Math.floor(y)), mask = encode(o);
      if (mask) a.mask = mask;
    }
    shell.gt.act(a);
  }, { signal: shell.signal });

  // the brush's size drawn under the pointer while a painting tool is on
  let cursor = null;
  $("#scroller").addEventListener("pointermove", (e) => {
    const s = w.get(), on = target() && (s.study.tool === "brush" || s.study.tool === "erase");
    if (!on) { if (cursor) { cursor.remove(); cursor = null; } return; }
    const [x, y] = shell.viewer.toImage(e);
    if (!cursor?.isConnected) { cursor = shell.svg("circle", { class: "mg-brush" }); shell.viewer.layer("mg-cursor", "tools").replaceChildren(cursor); }
    cursor.setAttribute("cx", x); cursor.setAttribute("cy", y); cursor.setAttribute("r", Math.max(0.5, s.study.brush));
    cursor.classList.toggle("erase", s.study.tool === "erase");
  }, { signal: shell.signal });

  return {
    // while a tool is on the walk's cell, a press is the tool's: the view neither pans nor picks on it
    capturesPointer: () => !!target(),
  };
}
