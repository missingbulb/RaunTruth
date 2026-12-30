// Microglia as the perf driver measures it: 200 cells, the model its render-cost scenarios take for a usual one.
import { image } from "../../world.mjs";
import { cellsOf } from "../../../studies/microglia/web-tests/render_cost.mjs";
import { finderWorker } from "../../../studies/microglia/web-tests/finder_stand_in.mjs";
import { checks } from "../stand_ins.mjs";

export const file = image.greyPng("section.png", { width: 1000, height: 800, value: checks(32, 30, 45) });
export const worker = finderWorker(cellsOf(1));
export const given = { files: { from: ["drive"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } };
