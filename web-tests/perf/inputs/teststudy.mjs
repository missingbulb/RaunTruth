// The tests' own study as the perf driver measures it: four marks, the most its page draws.
import { image } from "../../world.mjs";
import { answering, checks } from "../stand_ins.mjs";

// what its Count answers: the pixels above its threshold, one in five of a tenth of the image, of which its page makes
// a mark in each quarter
const W = 800, H = 600;
const above = `(i % ${W}) % 5 === 0 && Math.floor(i / ${W}) % 10 === 0`;

export const file = image.greyPng("field.png", { width: W, height: H, value: checks(16, 40, 60) });
export const worker = answering({ count: (W / 5) * (H / 10) }, `Uint8Array.from({ length: ${W * H} }, (_, i) => (${above} ? 1 : 0))`);
// a mark is changed by dragging it, not by a key
export const edit = "drag";
