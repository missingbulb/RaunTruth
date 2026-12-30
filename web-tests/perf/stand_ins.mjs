// What the studies' perf inputs are made with (each study's perf_input.mjs): the greys of a drawn image, and a worker that answers a run at
// once with a model drawn beforehand.
// How it works: the worker is a script made here, put in the place of the page's own, which answers each call the page
// makes on the way to a run, and the run with the answer given: a run is then the page's own work and no Python's.
import { EARLY } from "../early_messages.mjs";

// a checkerboard of squares side pixels wide, so that a shift of the picture shows
export const checks = (side, dark, light) => (x, y) => (Math.floor(x / side) + Math.floor(y / side)) % 2 ? dark : light;

// meta: the run's answer; bytes: an expression, evaluated in the worker, of the Uint8Array beside it
export const answering = (meta, bytes = "null") => EARLY + `
const META = ${JSON.stringify(meta)};
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "study") postMessage({ type: "ready", info: {} });
  else if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run") {
    const bytes = ${bytes};
    postMessage({ type: "result", action: "run", meta: META, bytes, echo: m.echo }, bytes ? [bytes.buffer] : []);
  }
};`;
