// The Microglia Finder's run as its page tests stand it in, in place of its Python: the answer it gives, the cells it is
// given as the finder's answer carries them, and a worker giving it to its one run, taking the image and answering
// nothing else.
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";

export const finderRun = (cells) => ({ format: "microglia-model/1", cells, um: 0.34, level: 6, seconds: 0 });
export const finderWorker = (cells) => pythonStandIn(`
const RUN = ${JSON.stringify(finderRun(cells))};
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run") postMessage({ type: "result", action: "run", meta: RUN, bytes: null });
};`);
// the run the shell's style sweep stands in, finding the cells its section was drawn with
export const sweepRun = (sweep) => finderRun(sweep.cells);
