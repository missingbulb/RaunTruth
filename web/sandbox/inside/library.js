// What stands between a study's code and the shell, in the frame: it says it is there, brings the study in when told
// to, and tells the shell of the study's work and of its errors. It reaches the shell by the port alone and asks
// nothing of a document, so the study's logic may run in a page or in a worker.
import { areaAt, box, place } from "../../models/gt_areas.js";
import { channel, VERSION } from "../protocol.js";
import { said, studyDrawings, svg } from "./drawings.js";
import { studyGestures } from "./gestures.js";
import { glb } from "./glb.js";
import { imageMenu } from "./image_menu.js";
import { studyStack } from "./stack3d.js";
import { readingOf, studyState } from "./state.js";
import { tube } from "./tube.js";
/** @import { Canvas } from "./drawings.js" */
/** @import { Declares } from "./state.js" */

/**
 * What a study's module may answer from its mount: what it adds to a call of its algorithm, and the run it makes of an
 * answer, {output, params}, or none; and its document with nothing marked, before any run
 * @typedef {{ blank?: () => object | null, starting?: (action: string, algorithm: { key: string, title?: string }) => unknown, result?: (action: string, meta: unknown, bytes: Uint8Array | null) => unknown }} RunHooks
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
 * @property {(kind: string, p?: unknown, moved?: Transferable[]) => void} tell    a message of protocol.js sent to the shell
 * @property {(kind: string, answer: (p: never) => unknown) => void} answers  what the shell asks by that kind answered so
 * @property {ReturnType<typeof studyStack>["given"]} stack  the stack's voxels, and what is drawn over it in 3D
 * @property {typeof glb} glb           drawn elements as a file for the stack's layers
 * @property {typeof tube} tube         a line with radii as a mesh for one
 * @property {AbortSignal} signal     aborted when the study leaves
 * @property {ReturnType<typeof studyDrawings>["layer"]} layer  a layer over the image to draw into, for a logic that says what it watches
 * @property {typeof svg} svg         an element of a drawing as text, and words of one
 * @property {typeof said} said
 * @property {ReturnType<typeof studyGestures>["gesture"]} gesture  a gesture over the image the study answers
 * @property {ReturnType<typeof imageMenu>["menu"]} menu  what the study offers on a right-click over the image
 * @property {{ place: typeof place, areaAt: typeof areaAt, box: typeof box }} areas  the areas the ground truth is walked through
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
 * @property {StudyLink["work"]["during"]} during  counts what is under way as the page's work
 * @property {() => Promise<void>} settled  once no such work is under way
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
  let under = 0, waiting = /** @type {(() => void)[]} */ ([]);
  // what the page asks of the study's run before the study is mounted waits until it is
  /** @type {(hooks: RunHooks | PromiseLike<RunHooks>) => void} */
  let mounts = () => {};
  const mounted = /** @type {Promise<RunHooks>} */ (new Promise((ok) => { mounts = ok; }));
  /** @type {StudySide["work"]["during"]} */
  const during = async (promise) => { counted(1); try { return await promise; } finally { counted(-1); } };
  /** @type {Record<string, (p: never) => unknown>} */
  const handlers = {
    /** @param {{ manifest: Readonly<Record<string, unknown>> } & Record<string, unknown>} p */
    async start({ manifest, ...rest }) {
      /** @type {Omit<Begun, "manifest" | "said">} */
      const by = { failed: (e) => shell.tell("fault", told(e)), tell: (kind, p) => shell.tell(kind, p), ask: (kind, p) => shell.ask(kind, p), during, settled: () => new Promise((ok) => { if (under) waiting.push(ok); else ok(); }) };
      const added = adding({ manifest, said: rest, ...by });
      // the page tells a part of what changes from its start on, the study's code still on its way
      Object.assign(handlers, added.handlers);
      // a page that only reads the study's models mounts nothing of it
      if (rest.reading) return void Object.assign(handlers, readingOf((await study())?.truth));
      const own = await study(), logic = role === "runtime" && !!own?.watches?.runtime;
      // what it draws lies over the image the page says is open, which every logic that draws so watches
      const module = logic ? { ...own, watches: { ...own.watches, runtime: [...new Set([...own.watches?.runtime ?? [], "page.canvas"])] } } : own;
      const state = studyState({ role, study: module ?? {}, signal: leaving.signal, ...by });
      const drawings = studyDrawings({ tell: (kind, p, moved) => shell.tell(kind, p, moved), canvas: () => (logic ? /** @type {{ page: { canvas: Canvas | null } }} */ (state.given.watched.get()).page.canvas : null) });
      const gestures = studyGestures({ tell: by.tell, state });
      Object.assign(handlers, gestures.handlers, state.handlers, { snapshot(/** @type {never} */ p) { state.handlers.snapshot(p); drawings.follow(); } });
      await state.begin();
      /** @type {StudySide} */
      const given = Object.freeze({ ...state.given, role, manifest, signal: leaving.signal,
        layer: logic ? drawings.layer : () => { throw new Error("only a logic that says what it watches draws"); }, svg, said, menu: offered.menu, gesture: gestures.gesture, stack: stack.given, glb, tube, areas: Object.freeze({ place, areaAt, box }),
        tell: (kind, p, moved) => shell.tell(kind, p, moved), answers: (kind, answer) => { handlers[kind] = answer; }, work: Object.freeze({ during }), ...added.given });
      mounts(Promise.resolve(module?.mount?.(given)).then((hooks) => /** @type {RunHooks} */ (hooks ?? {})));
      await mounted;
      added.mounted();
    },
    /** @param {{ action: string, algorithm: { key: string, title?: string } }} p */
    "run.starting": async ({ action, algorithm }) => (await (await mounted).starting?.(action, algorithm)) ?? {},
    /** @param {{ action: string, meta: unknown, bytes: Uint8Array | null }} p */
    async "run.result"({ action, meta, bytes }) { const run = await (await mounted).result?.(action, meta, bytes); return run ? { run } : {}; },
    "run.blank": async () => ({ doc: (await mounted).blank?.() ?? null }),
    // what a study may say of a click, and of an Analysis File shown read-only, where it says nothing
    picked: () => ({}), "truth.show": () => ({ says: "" }), "truth.drop": () => ({}),
    leave() { leaving.abort(); },
  };
  const offered = imageMenu((kind) => shell.tell(kind));
  Object.assign(handlers, offered.handlers);
  const shell = channel(port, { trusted: true, handlers }), stack = studyStack((kind, p, moved) => shell.tell(kind, p, moved), (kind, p) => shell.ask(kind, p));
  Object.assign(handlers, stack.handlers);
  /** @param {number} by */
  const counted = (by) => { under += by; shell.tell("work", { n: under }); if (!under) for (const ok of waiting.splice(0)) ok(); };
  // told once, by the shell
  addEventListener("error", (e) => { e.preventDefault(); shell.tell("fault", told(e.error ?? e.message)); });
  addEventListener("unhandledrejection", (e) => { e.preventDefault(); shell.tell("fault", told(e.reason)); });
  shell.tell("hello", { v: VERSION, role });
}
