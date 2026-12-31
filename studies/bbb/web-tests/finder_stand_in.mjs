// The BBB Leakage study's run as its page tests stand it in, in place of its Python: the answer it gives, the fragments
// and metrics it is given, and a worker giving it to its one run, taking the stack and answering nothing else.
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";

export const finderRun = (fragments, metrics) => ({ format: "bbb-model/2", um: 0.17, z_step: null, fragments, metrics, seconds: 0 });
export const finderWorker = (fragments, metrics) => pythonStandIn(`
const RUN = ${JSON.stringify(finderRun(fragments, metrics))};
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run") postMessage({ type: "result", action: "run", meta: RUN, bytes: null });
};`);
