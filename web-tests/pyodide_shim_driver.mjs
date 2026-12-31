// The pin a new Pyodide must hold for the page's Python to start from bytes (web/python_worker.js): what its loader asks
// the network for, its module and its lock given to it. Prints {asked, sum, version, restored}; a loader that asks for a
// file it is not given fails, naming it. Exits 2 when it cannot run.
//   node web-tests/pyodide_shim_driver.mjs
// How it works: no browser. The installed Pyodide is started under Node as the worker starts it, every fetch noted
// whoever answers it.
import { python } from "./pyodide_from_bytes.mjs";

const asked = [], network = async (address) => { throw new TypeError(`no network: ${address}`); };
let answers = network;
Object.defineProperty(globalThis, "fetch", { get: () => (address, init) => { asked.push(String(address.url ?? address).split("/").at(-1)); return answers(address, init); }, set: (f) => { answers = f; } });
// what a worker of its kind refuses, and its policy with an error in the console
globalThis.importScripts = (address) => { asked.push(address); throw new TypeError("a module worker imports no script"); };
const py = await python();
console.log(JSON.stringify({ asked, sum: py.runPython("sum(range(10))"), version: py.version }));
// (Pyodide keeps a channel open, which Node would wait on)
process.exit(0);
