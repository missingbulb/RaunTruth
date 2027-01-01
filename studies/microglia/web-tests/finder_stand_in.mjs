// The Microglia Finder's run as its page tests stand it in, in place of its Python: the answer it gives, the cells it is
// given as the finder's answer carries them, and a worker giving it to its one run, taking the image and answering
// nothing else.
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";

export const finderRun = (cells) => ({ format: "microglia-model/1", cells, um: 0.34, level: 6, seconds: 0 });
// maps: the run's CD68 puncta and Iba1 foreground beside its cells, a byte a pixel of a W × H image, CD68 1 in a 3 × 3
// block about each point of puncta
export const finderWorker = (cells, maps = null) => pythonStandIn(`
const RUN = ${JSON.stringify(finderRun(cells))};
const MAPS = ${JSON.stringify(maps)};
let bytes = null;
if (MAPS) {
  const { W, H, puncta } = MAPS, n = W * H;
  bytes = new Uint8Array(2 * n);
  for (const [x, y] of puncta) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) bytes[(y + dy) * W + x + dx] = 1;
  RUN.cd68 = { $bytes: [0, n], dtype: "uint8", shape: [H, W] };
  RUN.iba1 = { $bytes: [n, n], dtype: "uint8", shape: [H, W] };
}
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run") postMessage({ type: "result", action: "run", meta: RUN, bytes });
};`);
// the run the shell's style sweep stands in, finding the cells its section was drawn with
export const sweepRun = (sweep) => finderRun(sweep.cells);
