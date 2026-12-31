// What stands between a study's code and the shell, in the frame: it says it is there, brings the study in when told
// to, and tells the shell of the study's work and of its errors. It reaches the shell by the port alone and asks
// nothing of a document, so the study's logic may run in a page or in a worker.
import { channel, VERSION } from "../protocol.js";
import { glb } from "./glb.js";
import { studyStack } from "./stack3d.js";
import { studyState } from "./state.js";
import { tube } from "./tube.js";
/** @import { Declares } from "./state.js" */

/**
 * What a study's module may answer from its mount: what it adds to a call of its algorithm, and the run it makes of an
 * answer, {output, params}, or none
 * @typedef {{ starting?: (action: string) => unknown, result?: (action: string, meta: unknown, bytes: Uint8Array | null) => unknown }} RunHooks
 */
/** @typedef {Declares & { mount?: (shell: StudySide) => unknown }} StudyModule what a study's module offers */
/**
 * What a study is given as shell, its watched state and its log of GT actions with it (state.js)
 * @typedef {ReturnType<typeof studyState>["given"] & StudyLink} StudySide
 */
/**
 * @typedef {object} StudyLink
 * @property {string} role            which of the study's frames this is
 * @property {Readonly<Record<string, unknown>>} manifest  the study's study.json
 * @property {(kind: string, p?: unknown) => void} tell    a message of protocol.js sent to the shell
 * @property {(kind: string, answer: (p: never) => unknown) => void} answers  what the shell asks by that kind answered so
 * @property {ReturnType<typeof studyStack>["given"]} stack  the stack's voxels, and what is drawn over it in 3D
 * @property {typeof glb} glb           drawn elements as a file for the stack's layers
 * @property {typeof tube} tube         a line with radii as a mesh for one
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
  /** @type {Promise<RunHooks>} */
  let mounted = Promise.resolve({});
  /** @type {StudySide["work"]["during"]} */
  const during = async (promise) => { counted(1); try { return await promise; } finally { counted(-1); } };
  /** @type {Record<string, (p: never) => unknown>} */
  const handlers = {
    /** @param {{ manifest: Readonly<Record<string, unknown>> }} p */
    async start({ manifest }) {
      const module = await study();
      const state = studyState({ role, study: module ?? {}, signal: leaving.signal, failed: (e) => shell.tell("fault", told(e)), tell: (kind, p) => shell.tell(kind, p), ask: (kind, p) => shell.ask(kind, p) });
      Object.assign(handlers, state.handlers);
      await state.begin();
      /** @type {StudySide} */
      const given = Object.freeze({ ...state.given, role, manifest, signal: leaving.signal,
        stack: stack.given, glb, tube, tell: (kind, p) => shell.tell(kind, p), answers: (kind, answer) => { handlers[kind] = answer; }, work: Object.freeze({ during }) });
      mounted = Promise.resolve(module?.mount?.(given)).then((hooks) => /** @type {RunHooks} */ (hooks ?? {}));
      await mounted;
    },
    /** @param {{ action: string }} p */
    "run.starting": async ({ action }) => (await (await mounted).starting?.(action)) ?? {},
    /** @param {{ action: string, meta: unknown, bytes: Uint8Array | null }} p */
    async "run.result"({ action, meta, bytes }) { const run = await (await mounted).result?.(action, meta, bytes); return run ? { run } : {}; },
    leave() { leaving.abort(); },
  };
  const shell = channel(port, { trusted: true, handlers }), stack = studyStack((kind, p, moved) => shell.tell(kind, p, moved), (kind, p) => shell.ask(kind, p));
  Object.assign(handlers, stack.handlers);
  /** @param {number} by */
  const counted = (by) => { under += by; shell.tell("work", { n: under }); };
  // told once, by the shell
  addEventListener("error", (e) => { e.preventDefault(); shell.tell("fault", told(e.error ?? e.message)); });
  addEventListener("unhandledrejection", (e) => { e.preventDefault(); shell.tell("fault", told(e.reason)); });
  shell.tell("hello", { v: VERSION, role });
}
