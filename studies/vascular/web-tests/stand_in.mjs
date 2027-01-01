// The vascular page's test surface: a local server for the site, with a stand-in for the study's Python worker
// that offers two algorithms (their names, icons and steps as the study lists them; their precision and recall the
// lab's, from the study's own file), a drawn stack to open as many
// slices deep as the given model (drawnStack), and answers
// Execute with that model, the arguments it was asked with in its "asked" field; and the study at the stage asked
// for (atStage). A study kit (tests-aaa-or-explained): its drivers arrange through vascularWorld, built on world.mjs's
// testWorld, and read the page's model, tasks and summary through its inspectors.
import { writeTiff } from "../../../web/formats/tiff_file.js";
import { frames, idle, testWorld, untilHeard } from "../../../web-tests/world.mjs";
import { LOAD } from "../../../web-tests/deadlines.mjs";
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { siteOf } from "../../../web-tests/harness.mjs";
import { modelNow, summaryNow, tasksNow } from "./on_page.mjs";

export const ALGORITHMS = [
  { key: "v5", default: true, name: "v5-no-short-islands", title: "island-free", icon: "🏝️", about: "- Start from the dead-end check's network\n- Drop every vessel shorter than 45 µm\n  - that touches no junction at either end" },
  { key: "v4", name: "v4-line-evidence", title: "dead-end check", icon: "🔍", about: "- Start from the bridges network\n- Drop a short dead end that is no line" },
];

// the side of the stack drawn, in pixels
export const STACK_PX = 120;
// a CD31 stack as many slices deep as the model and over the model's field, its signal a grid of bright lines nowhere
// near most of the model's vessels, as the TIFF a study's Drive folder would hold
export function drawnStack(model) {
  const W = STACK_PX, H = STACK_PX, Z = model.slices, n = W * H, planes = [];
  for (let z = 0; z < Z; z++) {
    const p = new Uint8Array(n);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p[y * W + x] = (x % 17 < 2 || y % 23 < 2) ? 240 : 10;
    planes.push(p);
  }
  const res = (um) => [1e6, Math.round(um * 1e6)];
  return Buffer.from(writeTiff({ w: W, h: H, bps: 1, planes, xres: res((model.um_per_px * model.size_px[0]) / W), yres: res((model.um_per_px * model.size_px[1]) / H),
    description: `ImageJ=1.54f\nimages=${Z}\nslices=${Z}\nunit=micron\n` }));
}

const standIn = (model) => `
const MODEL = ${JSON.stringify(model)}, info = {}, ALGORITHMS = ${JSON.stringify(ALGORITHMS)};
postMessage({ type: "ready", info });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run")
    postMessage({ type: "result", action: "run", meta: { ...MODEL, algorithm: ALGORITHMS.find((a) => a.key === m.args.algorithm).name, asked: m.args }, bytes: null });
};`;

// the server, on a free port: {origin, close(), answering(model)}, answering setting the model Execute answers with in pages
// opened after it
export async function serve(studies, model) {
  const answers = {
    "/web/python_worker.js": pythonStandIn(standIn(model)),
    "/studies/vascular/web/algorithms.json": JSON.stringify(ALGORITHMS),
    "/web/vendor/wheels.json": "[]",
    "/web/studies.json": { file: studies },
  };
  const { origin, server } = await serveSite(answers);
  return { origin, close: () => server.close(), answering: (next) => { answers["/web/python_worker.js"] = pythonStandIn(standIn(next)); } };
}
// the study as these tests serve it, at stage, and its drawn stack's levels shown as drawn
export function atStage(browser, stage) {
  const { studies } = siteOf(browser);
  studies.atStage("vascular", stage);
  studies.edit("vascular", (m) => ({ ...m, view: { ...m.view, stretch: false } }));
}

// the site served with the stand-in answering Execute with model, a browser launched, its world (world.mjs's testWorld),
// the study at stage as atStage says; w.answering(next) sets the model Execute answers with in pages opened after it
export async function vascularWorld({ studies, model, stage }) {
  let answer = model;
  const w = await testWorld({ studies, serves: {
    "/web/python_worker.js": () => pythonStandIn(standIn(answer)),
    "/studies/vascular/web/algorithms.json": JSON.stringify(ALGORITHMS),
    "/web/vendor/wheels.json": "[]",
  } });
  atStage(w.browser, stage);
  return Object.assign(w, { answering(next) { answer = next; return w; } });
}

// what the page holds of the study: the model with the view's points, the walk through its
// tasks, and what its summary comes to
export const vascularModel = modelNow;
export const vascularTasks = tasksNow;
export const vascularSummary = summaryNow;
// until said, of the tasks as vascularTasks tells them, holds, what is under way on the page over at each reading
export async function untilTasks(page, said, { timeout = LOAD } = {}) {
  let now = null;
  const told = await untilHeard(async () => { await idle(page); now = await tasksNow(page); return !!now && said(now); }, () => frames(page), { timeout });
  if (told) return now;
  throw new Error(`the tasks never came to ${said}: ${JSON.stringify(now)}`);
}

export { BLUE, legend, legendKeys } from "../../../web-tests/keys_legend.mjs";
