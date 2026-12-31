// What stands between a study's code and the shell, in the frame: it says it is there, brings the study in when told
// to, and tells the shell of the study's work and of its errors. It reaches the shell by the port alone and asks
// nothing of a document, so the study's logic may run in a page or in a worker.
import { channel, VERSION } from "../protocol.js";
import { studyState } from "./state.js";
/** @import { Declares } from "./state.js" */

/**
 * What a study's module may answer from its mount: what it adds to a call of its algorithm, and the run it makes of an
 * answer, {output, params}, or none; and its document with nothing marked, before any run
 * @typedef {{ blank?: () => object | null, starting?: (action: string) => unknown, result?: (action: string, meta: unknown, bytes: Uint8Array | null) => unknown }} RunHooks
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
 * @property {AbortSignal} signal     aborted when the study leaves
 * @property {{ during<T>(promise: T): Promise<Awaited<T>> }} work  counts what is under way as the page's work
 */

/**
 * What a panel's own library adds to this one (panel.js): what its study is given besides, what it answers the page, and
 * what it does once the study is mounted
 * @typedef {{ given: object, handlers: Record<string, (p: never) => unknown>, mounted: () => void }} Added
 */
/**
 * What it makes them of
 * @typedef {object} Begun
 * @property {Readonly<Record<string, unknown>>} manifest
 * @property {Readonly<Record<string, unknown>>} said  what else the page began this part with
 * @property {(kind: string, p?: unknown) => void} tell
 * @property {(kind: string, p: unknown) => Promise<unknown>} ask
 * @property {(e: unknown) => void} failed  told an error of the study's own code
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
 * @param {(begun: Begun) => Added} [adding]
 */
export function start(port, { role }, study, adding = () => ({ given: {}, handlers: {}, mounted() {} })) {
  const leaving = new AbortController();
  let under = 0;
  // what the page asks of the study's run before the study is mounted waits until it is
  /** @type {(hooks: RunHooks | PromiseLike<RunHooks>) => void} */
  let mounts = () => {};
  const mounted = /** @type {Promise<RunHooks>} */ (new Promise((ok) => { mounts = ok; }));
  /** @type {StudySide["work"]["during"]} */
  const during = async (promise) => { counted(1); try { return await promise; } finally { counted(-1); } };
  /** @type {Record<string, (p: never) => unknown>} */
  const handlers = {
    /** @param {{ manifest: Readonly<Record<string, unknown>> } & Record<string, unknown>} p */
    async start({ manifest, ...said }) {
      const by = { failed: (/** @type {unknown} */ e) => shell.tell("fault", told(e)), tell: (/** @type {string} */ kind, /** @type {unknown} */ p) => shell.tell(kind, p), ask: (/** @type {string} */ kind, /** @type {unknown} */ p) => shell.ask(kind, p) };
      const added = adding({ manifest, said, ...by });
      // the page tells a part of what changes from its start on, the study's code still on its way
      Object.assign(handlers, added.handlers);
      const module = await study();
      const state = studyState({ role, study: module ?? {}, signal: leaving.signal, ...by });
      Object.assign(handlers, state.handlers);
      await state.begin();
      /** @type {StudySide} */
      const given = Object.freeze({ ...state.given, ...added.given, role, manifest, signal: leaving.signal,
        tell: (kind, p) => shell.tell(kind, p), answers: (kind, answer) => { handlers[kind] = answer; }, work: Object.freeze({ during }) });
      mounts(Promise.resolve(module?.mount?.(given)).then((hooks) => /** @type {RunHooks} */ (hooks ?? {})));
      await mounted;
      added.mounted();
    },
    /** @param {{ action: string }} p */
    "run.starting": async ({ action }) => (await (await mounted).starting?.(action)) ?? {},
    /** @param {{ action: string, meta: unknown, bytes: Uint8Array | null }} p */
    async "run.result"({ action, meta, bytes }) { const run = await (await mounted).result?.(action, meta, bytes); return run ? { run } : {}; },
    "run.blank": async () => ({ doc: (await mounted).blank?.() ?? null }),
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
