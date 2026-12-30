// What stands between a study's code and the shell, in the frame: it says it is there, brings the study in when told
// to, and tells the shell of the study's work and of its errors. It reaches the shell by the port alone and asks
// nothing of a document, so the study's logic may run in a page or in a worker.
import { channel, VERSION } from "../protocol.js";

/** @typedef {{ mount?: (shell: StudySide) => unknown }} StudyModule what a study's module offers */
/**
 * What a study is given as shell
 * @typedef {object} StudySide
 * @property {string} role            which of the study's frames this is
 * @property {Readonly<Record<string, unknown>>} manifest  the study's study.json
 * @property {(kind: string, p?: unknown) => void} tell    a message of protocol.js sent to the shell
 * @property {(kind: string, answer: (p: never) => unknown) => void} answers  what the shell asks by that kind answered so
 * @property {AbortSignal} signal     aborted when the study leaves
 * @property {{ during<T>(promise: T): Promise<Awaited<T>> }} work  counts what is under way as the page's work
 */

/** @param {unknown} thrown */
const told = (thrown) => {
  const e = /** @type {{ name?: unknown, message?: unknown, stack?: unknown } | null | undefined} */ (thrown);
  return { name: String(e?.name ?? "Error").slice(0, 200), message: String(e?.message ?? thrown).slice(0, 2000), stack: String(e?.stack ?? "").slice(0, 20000) };
};

// study brings the study's module in, or null where this part has none
/**
 * @param {MessagePort} port
 * @param {{ role: string }} part
 * @param {() => Promise<StudyModule> | null} study
 */
export function start(port, { role }, study) {
  const leaving = new AbortController();
  let under = 0;
  /** @type {StudySide["work"]["during"]} */
  const during = async (promise) => { counted(1); try { return await promise; } finally { counted(-1); } };
  /** @type {Record<string, (p: never) => unknown>} */
  const handlers = {
    /** @param {{ manifest: Readonly<Record<string, unknown>> }} p */
    async start({ manifest }) {
      /** @type {StudySide} */
      const given = Object.freeze({ role, manifest, signal: leaving.signal,
        tell: (kind, p) => shell.tell(kind, p), answers: (kind, answer) => { handlers[kind] = answer; }, work: Object.freeze({ during }) });
      await (await study())?.mount?.(given);
    },
    leave() { leaving.abort(); },
  };
  const shell = channel(port, { trusted: true, handlers });
  /** @param {number} by */
  const counted = (by) => { under += by; shell.tell("work", { n: under }); };
  // told once, by the shell
  addEventListener("error", (e) => { e.preventDefault(); shell.tell("fault", told(e.error ?? e.message)); });
  addEventListener("unhandledrejection", (e) => { e.preventDefault(); shell.tell("fault", told(e.reason)); });
  shell.tell("hello", { v: VERSION, role });
}
