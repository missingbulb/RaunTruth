// NoR as the perf driver measures it: 170 NoRs, the model its render-cost scenarios take for a usual one.
import { image } from "../../../web-tests/world.mjs";
import { nodesOf } from "./render_cost.mjs";
import { answering, checks } from "../../../web-tests/perf/stand_ins.mjs";

// each NoR's outline of H x W pixels, the Caspr ends 2 and the Nav middle 1, and its measuring lines
const H = 8, W = 18;
const cands = nodesOf(1).map(([, x1, y, x2, , rx1, ry1, rx2, ry2], i) => {
  const cx = (x1 + x2) / 2;
  return {
    i, off: i * H * W, h: H, w: W, x0: x1 - 1, y0: y - 4, cx, cy: y, fail: null,
    lines: { length: [[x1, y], [x2, y]], red: [[rx1, y], [rx2, y]], width: [[cx, ry1], [cx, ry2]] },
    m: { length: x2 - x1, red_length: rx2 - rx1, width: ry2 - ry1 },
  };
});
const outlines = `Uint8Array.from({ length: ${cands.length * H * W} }, (_, k) => (k % ${W} > 3 && k % ${W} < 14 ? 1 : 2))`;

export const file = image.greyPng("section.png", { width: 1632, height: 720, value: checks(16, 50, 70) });
export const worker = answering({ finder: "tl", cands }, outlines);
export const given = { groundTruth: { areas: 10 } };
