// The vessel model and its tasks as an open page holds them, for a driver to read: the study's code runs in the sandbox, so
// each comes of the page's watched state by the study's own model/ modules, here. A place on the view is where the stack's
// own camera puts it, in pixels from the view's top left.
import * as Areas from "../../../web/models/gt_areas.js";
import { look } from "../../../web-tests/world.mjs";
import * as Mo from "../web/model/model.js";
import { modelIn, onIn, readsIn, walkOf } from "../web/model/io.js";
import { rimsOf } from "../web/model/rims.js";
import { networks } from "../web/summary-box/networks.js";
import { nearestVessel, summarize } from "../web/summary-box/numbers.js";
import { current, isOpen, junctionsIn, pointNow, stepItems, stepNow, taskMark } from "../web/model/walk.js";

// what the page holds of the study: its state, and how the stack lies on the view
const held = (page) => look(page, () => {
  const { viewer, watched, mask } = window.shellForTests, s = watched?.get(), three = viewer?.three, meta = three?.meta;
  if (!s) return null;
  const { image, imageView, modelShown, flat, analysis } = s.page;
  const text = JSON.stringify({ model: s.model, shown: s.shown, read: s.read, ui: { tagging: s.ui.tagging, areas: s.ui.areas, hover: s.ui.hover, selected: s.ui.selected }, study: s.study,
    page: { mask: { areas: mask.polygons(), damaged: mask.damaged() }, image: image && { name: image.name, W: image.W, H: image.H, Z: image.Z, um: image.um }, imageView, modelShown, flat, analysis } });
  const { S, half } = three ?? {}, r = document.querySelector(flat ? "#overlay" : "#v3-stage").getBoundingClientRect();
  return { text, left: r.left, top: r.top, width: r.width, height: r.height, zoom: viewer?.zoom ?? 1,
    solid: !flat && meta && { shape: meta.shape, bin: meta.bin, half: [...half], vp: [...three.camera(r.width / r.height)], clip: S.clip && [...S.clip] } };
});
// a list's gap, which a text says as null, a gap again
const revived = (k, v) => (k === "points" && Array.isArray(v) ? v.map((p) => p ?? undefined) : v);

// where a place of the model, in µm and slices, lies on the view; null behind the camera
function placing({ width, height, solid }, image) {
  if (!solid) return ({ x, y }) => [x / image.um * width / image.W, y / image.um * height / image.H];
  const { shape: [Z, Y, X], bin, half: [hx, hy, hz], vp } = solid;
  return ({ x, y, z }) => {
    const p = [hx * (2 * x / image.um / (X * bin) - 1), hy * (1 - 2 * y / image.um / (Y * bin)), hz * (1 - (2 * z + 1) / Z), 1];
    const at = (k) => p.reduce((sum, v, j) => sum + v * vp[4 * j + k], 0), w = at(3);
    return w > 0 ? [(at(0) / w + 1) / 2 * width, (1 - at(1) / w) / 2 * height] : null;
  };
}

/** @typedef {Awaited<ReturnType<typeof studyNow>>} Now */
// the study now: its state, the model on show and the walk over it; null with no study
export async function studyNow(page) {
  const got = await held(page);
  if (!got) return null;
  const s = JSON.parse(got.text, revived), m = modelIn(s), on = onIn(Areas, s.ui.areas, s.study.zUm ?? 1, readsIn(s.study.reads)), walk = walkOf(s);
  return { s, m, on, walk, got, at: s.page.image && placing(got, s.page.image) };
}

// which of the two viewers shows, and of the stack and the model which it shows
const viewOf = ({ flat, imageView, modelShown }) => {
  const [both, model, stack] = flat ? ["widths", "wmodel", "wbare"] : ["overlay", "model", "image"];
  return !modelShown ? stack : imageView === "alone" ? model : both;
};

// the model as the page holds it, with where each of its points lies in the stack and on the view, what lines meet there,
// and the marks of the width asked
export async function modelNow(page) {
  const now = await studyNow(page), { s, m, on, walk, at } = now ?? {};
  if (!m) return { model: null, view: s && viewOf(s.page) };
  const shown = s.read ?? s.shown, { item } = taskMark(m, walk, s.ui.tagging, null, on), nodes = [...Mo.nodesOf(shown)], drawing = s.study.drawing;
  return { model: Mo.toJSON(shown), view: viewOf(s.page), left: now.got.left, top: now.got.top,
    at: Object.fromEntries(nodes.map(([id, { x, y, z }]) => [id, { x, y, z }])), points: Object.fromEntries(nodes.map(([id, n]) => [id, at(n)])),
    rim: item?.width?.points ?? null, dots: rimsOf(shown, item).dots.map((d) => ({ id: d.id, at: at(d.at), chosen: d.chosen })), drawing,
    kinds: Object.fromEntries(nodes.map(([id]) => {
      const lines = shown.segments.filter((x) => Mo.live(x) && (x.a === id || x.b === id)), kinds = new Set(lines.map(Mo.kind));
      return [id, `${kinds.size === 1 ? [...kinds][0] : "mixed"}-${lines.length === 2 ? "curve" : "end"}`];
    })) };
}

// the walk as it stands: the tile open, its step and the item asked, and what the tile holds of each
export async function tasksNow(page) {
  const now = await studyNow(page);
  if (!now) return null;
  const { s, m, on, walk, got } = now, open = isOpen(m, walk, s.ui.tagging), step = open ? stepNow(m, walk, on) : null, item = open ? current(m, walk, on) : null, { image } = s.page;
  const box = walk.area != null && m && image ? Areas.box(walk.area, on.areas.count(), image.W * image.um, image.H * image.um) : null;
  // the width asked at each point of the vessel: as the stack shows it, and as an answer would record it
  const asked = step === "vessels" && item && on.read ? item.points.map((id) => [id, pointNow(m, item, id, walk, on)]) : [];
  return { area: walk.submit ? null : walk.area, grid: on.areas.count(), focused: open && !!got.solid?.clip, box: box && { x0: box[0], y0: box[1], x1: box[2], y1: box[3] },
    step, key: item?.key ?? null, items: open ? stepItems(m, walk.area, step, on).length : 0,
    junctions: open ? junctionsIn(m, walk.area, on).map((j) => ({ key: j.key, done: j.done })) : [], point: walk.point,
    widths: { measured: asked.map(([, w]) => w.measured), now: Object.fromEntries(asked.map(([id, w]) => [id, w.um])) } };
}

// what the study's summary comes to over the model and the mask the page shows; null with no model
export async function summaryNow(page) {
  const { m, s } = await studyNow(page) ?? {};
  if (!m) return null;
  const { mask: { areas, damaged }, image: { um } } = s.page, inUm = (all) => all.map((p) => p.map(([x, y]) => [x * um, y * um]));
  const o = { mask: inUm(areas), damaged: inUm(damaged), zStepUm: s.study.zUm ?? 1 };
  return { summary: { ...summarize(m, o), nearest: nearestVessel(m, o) }, networks: networks(m, o) };
}
