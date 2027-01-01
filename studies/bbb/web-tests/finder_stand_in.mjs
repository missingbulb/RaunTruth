// The BBB Leakage study's run as its page tests stand it in, in place of its Python: the answer it gives, the fragments
// and metrics it is given, and a worker giving it to its one run, taking the stack and answering nothing else. maps: the
// run's four maps beside them, {w, h, bytes}, the bytes each map's after the last in the order it names them.
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";

const MAPS = ["e_planes", "v_planes", "g_inside", "g_outside"];
export const finderRun = (fragments, metrics, maps = null) => ({ format: "bbb-model/2", um: 0.17, z_step: null, fragments, metrics, seconds: 0,
  ...(maps && Object.fromEntries(MAPS.map((k, n) => [k, { $bytes: [n * maps.w * maps.h, maps.w * maps.h], dtype: "uint8", shape: [maps.h, maps.w] }]))) });
export const finderWorker = (fragments, metrics, maps = null) => pythonStandIn(`
const RUN = ${JSON.stringify(finderRun(fragments, metrics, maps))}, MAPS = ${JSON.stringify(maps && maps.bytes)};
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run") postMessage({ type: "result", action: "run", meta: RUN, bytes: MAPS && Uint8Array.from(atob(MAPS), (c) => c.charCodeAt(0)) });
};`);
