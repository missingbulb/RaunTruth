// BBB as the perf driver measures it: 200 fragments, the model its render-cost scenarios take for a usual one.
import { image } from "../../world.mjs";
import { fragmentsOf } from "../../../studies/bbb/web-tests/render_cost.mjs";
import { finderWorker } from "../../../studies/bbb/web-tests/finder_stand_in.mjs";
import { checks } from "../stand_ins.mjs";

const METRICS = {
  primary: { igg_positive_pct_inside: 40, igg_positive_pct_outside: 2, igg_mean_inside: 280, igg_mean_outside: 120 },
  secondary: { cd31_pct: 3.5, vascular_pct: 3.6, leakage_burden_pct: 1.9, outside_inside_ratio: 0.43 },
  compartments: {},
  qc: [],
};

export const file = image.greyPng("field.png", { width: 1000, height: 800, value: checks(32, 30, 45) });
export const worker = finderWorker(fragmentsOf(1), METRICS);
export const given = { files: { from: ["drive"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } };
