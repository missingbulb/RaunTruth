// The page's side of the state a study in the sandbox works from (req/shell/study/sandbox/state): each part sent the
// keys it watches as they change and no other, a model as what changed of it, and once; what a part writes back taken
// where the table of writers gives it (view_writers.js); and the GT actions it asks for, kept, saved and undone here.
import { heldModels } from "../sandbox/held_models.js";
import { refused, WHY } from "../sandbox/plain_data.js";
import { ended } from "../sandbox/protocol.js";
import { shallow } from "../base/watching.js";
import { actionOf, askedTruth } from "./truth/asked_truth.js";
import { roleMayWrite } from "./view_writers.js";
/** @import { Role } from "../sandbox/protocol.js" */
/** @import { Refusal } from "../sandbox/plain_data.js" */
/** @import { Offered } from "../sandbox/held_models.js" */
/** @import { NewAction } from "../models/truth_actions.js" */
/** @import { GtRun, PageImage, PageValues, Snapshot } from "./study_contract.js" */
/** @import { SaidOfTruth } from "./truth/asked_truth.js" */
/** @import { watchedState } from "./watched_state.js" */
/** @typedef {Snapshot<{}, object>} Snap */
/** @typedef {{ readonly [key: string]: unknown }} Fields */
/** @typedef {ReturnType<typeof watchedState<{}, object>>} PageWatched */

// the keys of the page's state a study may watch, as it is given each, past the view state's (ui.) and its own (study.)
/** @type {{ readonly [key: string]: (s: Snap) => unknown }} */
const READS = {
  why: (s) => s.why, action: (s) => s.action,
  "page.image": (s) => imageOf(s.page.image), "page.modelShown": (s) => s.page.modelShown, "page.imageView": (s) => s.page.imageView, "page.flat": (s) => s.page.flat, "page.framed": (s) => s.page.framed, "page.analysis": (s) => s.page.analysis,
  "page.canvas": (s) => canvasOf(s.page.image),
};
// the image as what is drawn lies over it: a number of its own, and its size
/** @type {WeakMap<PageImage, { readonly n: number, readonly W: number, readonly H: number }>} */
const canvases = new WeakMap();
let opened = 0;
/** @param {PageImage | null} image */
export function canvasOf(image) {
  if (!image) return null;
  if (!canvases.has(image)) canvases.set(image, Object.freeze({ n: ++opened, W: image.W, H: image.H }));
  return canvases.get(image) ?? null;
}
/** @type {{ readonly [key: string]: (s: Snap) => object | null }} */
const MODELS = { model: (s) => s.model, shown: (s) => s.shown, read: (s) => s.read, result: (s) => s.result, "ui.preview": (s) => s.ui.preview };
// an image's name and measures, none of its pixels, nor where it is kept
/** @type {WeakMap<PageImage, object>} */
const images = new WeakMap();
/** @param {PageImage | null} image */
function imageOf(image) {
  if (!image) return null;
  if (!images.has(image)) { const { name, W, H, um, umY, Z, spacing } = image; images.set(image, Object.freeze({ name, W, H, um, umY, Z, spacing })); }
  return images.get(image);
}
// what one of these holds under a name a study gave, which may be one every object has of its own accord
/** @template T @param {{ readonly [key: string]: T }} held @param {string} key @returns {T | undefined} */
const ownOf = (held, key) => (Object.hasOwn(held, key) ? held[key] : undefined);
/** @param {string} key @returns {(s: Snap) => unknown} */
function reader(key) {
  const own = ownOf(MODELS, key) ?? ownOf(READS, key);
  if (own) return own;
  const [group, name, more] = key.split(".");
  if (more !== undefined || !name || (group !== "ui" && group !== "study")) throw refused(WHY.UNKNOWN);
  return (s) => ownOf(/** @type {Fields} */ (s[group]), name) ?? null;
}

// the highest of these zooms the view is at or past, null below them all, and the zoom at which it came there; null
// itself where the view there is has no zoom
/** @param {readonly number[]} zooms @param {(s: Snap) => number | null} zoomOf @returns {(s: Snap) => unknown} */
function crossings(zooms, zoomOf) {
  /** @type {{ readonly past: number | null, readonly zoom: number } | null} */
  let last = null;
  return (s) => {
    const zoom = zoomOf(s);
    if (zoom === null) return last = null;
    const under = zooms.filter((z) => z <= zoom), past = under.length ? Math.max(...under) : null;
    if (!last || last.past !== past) last = Object.freeze({ past, zoom });
    return last;
  };
}

/**
 * @param {object} deps
 * @param {() => PageWatched} deps.watched
 * @param {{ act(action: NewAction): unknown, blank(): boolean, count(): number }} deps.gt  the image's log of GT actions
 * @param {() => boolean} deps.makesTruth  whether the person annotates now
 * @param {(role: Role, kind: string, p: object) => Promise<unknown>} deps.ask
 * @param {(role: Role, kind: string, p: object) => void} deps.tell
 * @param {(e: Error & Partial<Refusal>, kind: string) => void} deps.failed  told what the study could not answer
 * @param {() => number | null} [deps.zoom3d]  how many times the whole stack's the 3D view's zoom is, null while it is not on show
 * @param {() => object} [deps.looks]  the study's looks as drawn now, by key, the same object until one changes
 * @param {() => object} [deps.toggles]  each toggle of the Model menu, on or not, the same object until one is turned
 * @param {() => object} [deps.choices]  what each row of choices and each slider of that menu is at, so too
 * @param {() => object | null} [deps.algorithm]  the algorithm chosen, {key, title}, the same object until another is
 * @param {(revision: number) => object} [deps.mask]  what the Summary counts, at this revision of it
 * @param {{ step(key: string, done: boolean): void, status(text: string): void, draws3d(on: boolean): void, busy(on: boolean, text?: string): void }} deps.page
 */
export function sandboxedState({ watched, gt, makesTruth, ask, tell, failed, page, zoom3d = () => null, looks = () => NONE, toggles = () => NONE, choices = () => NONE, algorithm = () => null, mask = () => NONE }) {
  /** @typedef {{ models: ReturnType<typeof heldModels>, off?: () => void, waits?: boolean }} Part waits: for the logic, to be given its first state */
  /** @typedef {{ watches: string[], view?: Fields, truth?: SaidOfTruth, zooms?: number[], zooms3d?: number[], on3d?: boolean }} Declared */
  /** @type {Map<Role, Part>} the parts in the sandbox now */
  let parts = new Map();
  /** @type {SaidOfTruth | null} */
  let said = null;
  // the study's logic in, or that it is not coming
  const coming = () => {
    /** @type {() => void} */
    let resolve = () => {};
    /** @type {(e: Error) => void} */
    let reject = () => {};
    const promise = /** @type {Promise<void>} */ (new Promise((ok, no) => { resolve = ok; reject = no; }));
    promise.catch(() => {});
    return { promise, resolve, reject };
  };
  let held = /** @type {readonly { name: string, what: string, size: number }[]} */ ([]);
  let there = coming(), told = false, masked = { revision: -1, of: /** @type {object} */ (NONE) };
  // what the shell holds of the page past the watched state, each the same object until it changes
  /** @type {{ readonly [key: string]: (s: Snap) => unknown }} */
  const SHELLS = { blank: () => gt.blank(), edits: () => gt.count(), "page.looks": looks, "page.toggles": toggles, "page.choices": choices, "page.algorithm": algorithm,
    "page.mask": ({ ui }) => { if (masked.revision !== ui.mask) masked = { revision: ui.mask, of: mask(ui.mask) }; return masked.of; } };
  const arrive = () => { told = true; there.resolve(); };
  /** @param {string} key @param {readonly number[]} zooms @param {readonly number[]} zooms3d */
  const readerOf = (key, zooms, zooms3d) => ownOf(SHELLS, key) ?? (key === "page.zoomed" ? crossings(zooms, (s) => s.ui.zoom)
    : key === "page.zoomed3d" ? crossed3d = crossings(zooms3d, zoom3d) : reader(key));
  // the crossing of the 3D view's zooms, where a part watches it, and the last it was told of
  let crossed3d = /** @type {((s: Snap) => unknown) | null} */ (null), at3d = /** @type {unknown} */ (undefined);
  /** @param {Role} role */
  const partOf = (role) => { if (!parts.has(role)) parts.set(role, { models: heldModels() }); return /** @type {Part} */ (parts.get(role)); };

  // what a part is sent of a snapshot: the keys whose value is not the one it had
  /** @param {Part} part @param {Fields} now @param {Fields} [was] */
  function changes({ models }, now, was = {}) {
    /** @type {{ [key: string]: unknown }} */
    const set = {}, /** @type {{ [key: string]: unknown }} */ named = {};
    for (const [key, v] of Object.entries(now)) {
      // why the model changed is said each time it did, and its end, which the part sees for itself, not at all
      const had = Object.hasOwn(was, key), said = key === "why" || key === "action";
      if (had && (said ? v === null : Object.is(was[key], v))) continue;
      if (Object.hasOwn(MODELS, key)) named[key] = models.give(/** @type {object | null} */ (v)); else if (key !== EVENT) set[key] = v;
    }
    return { set, ...(Object.keys(named).length ? { models: named } : {}) };
  }

  // a model of the part's own making, made from one it was given
  /** @param {Role} role @param {Offered | null} preview */
  function offered(role, preview) {
    if (!preview) return null;
    const { models } = partOf(role), model = models.offered(preview), drop = models.overdue;
    if (drop) tell(role, "snapshot", { set: {}, ...drop });
    return model;
  }

  // a part's first state, and from then on what changes of it
  /** @param {Declared} p @param {Role} role */
  function begins({ watches, view, truth, zooms = [], zooms3d = [], on3d }, role) {
    const part = partOf(role), w = watched();
    const reads = watches.map((key) => /** @type {const} */ ([key, readerOf(key, zooms, zooms3d)]));
    if (view) { try { w.declare(view); } catch { throw refused(WHY.FORBIDDEN); } }
    if (role === "runtime") { said = truth ?? null; if (on3d !== undefined) page.draws3d(on3d); arrive(); }
    const events = watches.includes("why");
    const pick = (/** @type {Snap} */ s) => /** @type {Fields} */ ({ ...Object.fromEntries(reads.map(([key, read]) => [key, read(s)])), ...(events ? { [EVENT]: s.why ? s : null } : {}) });
    const first = pick(w.get());
    let sent = first;
    part.off = w.watch(`sandbox/${role}`, pick, (now) => {
      const was = sent;
      sent = now;
      if (shallow(now, was)) return;
      const p = changes(part, now, was);
      if (Object.keys(p.set).length || p.models) tell(role, "snapshot", p);
    }, { same: shallow });
    return changes(part, first);
  }

  const takes = {
    // a panel is given no state, and so is not mounted, until the logic has said what the study's own view state is: what
    // it wrote of that before would be refused
    /** @param {Declared} p @param {Role} role */
    declare(p, role) {
      const part = partOf(role);
      if (part.off || part.waits) throw refused(WHY.FORBIDDEN);
      if (role === "runtime") return begins(p, role);
      if (p.view || p.truth) throw refused(WHY.FORBIDDEN);
      part.waits = true;
      return there.promise.then(() => {
        if (parts.get(role) !== part) throw ended("left");
        part.waits = false;
        return begins(p, role);
      });
    },
    /** @param {{ patch: Fields, preview?: Offered | null }} p @param {Role} role */
    "view.set"({ patch, preview }, role) {
      const keys = [...Object.keys(patch), ...(preview === undefined ? [] : ["preview"])];
      if ("preview" in patch) throw refused(WHY.MALFORMED);
      if (!keys.every((key) => roleMayWrite(role, key))) throw refused(WHY.FORBIDDEN);
      const w = watched(), s = w.get();
      if (!Object.keys(patch).every((key) => Object.hasOwn(s.ui, key) || Object.hasOwn(s.study, key))) throw refused(WHY.UNKNOWN);
      w.forStudies.set({ ...patch, ...(preview === undefined ? {} : { preview: offered(role, preview) }) });
    },
    /** @param {{ action: Record<string, unknown> }} p @param {Role} role */
    async "gt.act"({ action }, role) {
      if (!makesTruth()) throw refused(WHY.FORBIDDEN);
      if (!watched().get().model) throw refused(WHY.EARLY);
      // when it was done is the log's to say
      if ("at" in action) throw refused(WHY.FORBIDDEN);
      const took = !!(await gt.act(actionOf(action)));
      // what it made is sent before the answer
      if (parts.has(role)) watched().flush();
      return { took };
    },
    /** @param {{ key: string, done: boolean }} p */
    step({ key, done }) { page.step(key, done); },
    /** @param {{ text: string }} p */
    status({ text }) { page.status(text); },
    /** @param {{ rows: readonly { name: string, what: string, size: number }[] }} p */
    memory({ rows }) { held = rows; },
    /** @param {{ on: boolean, text?: string }} p */
    busy({ on, text }) { page.busy(on, text); },
  };

  const asks = (/** @type {string} */ kind, /** @type {object} */ p) => ask("runtime", kind, p);
  /** @template T @param {string} kind @param {object} p @returns {Promise<T | null>} */
  const asked = async (kind, p) => {
    try { await there.promise; return /** @type {T} */ (await asks(kind, p)); } catch (e) { failed(/** @type {Error} */ (e), kind); return null; }
  };
  return {
    takes,
    // the study's logic asked something once it is in; null where it could not answer
    asked,
    // what a gesture of the logic's would make of the model, null for nothing
    /** @param {Offered | null} preview */
    offered: (preview) => offered("runtime", preview),
    // the 3D view's zoom may have changed: what is told of it is told where it crossed one the logic named
    zoomed3d() {
      const now = crossed3d?.(watched().get());
      if (now !== at3d) { at3d = now; watched().touch(); }
    },
    truth: askedTruth({ ask: asks, models: () => partOf("runtime").models, ready: () => there.promise, told: () => said, failed }),
    // a part of the study is in: the logic, where it had no word to say of its state
    /** @param {Role} role */
    mounted(role) { if (role === "runtime") arrive(); },
    // the study's frames as they come and go: new ones hold nothing yet, a study that is in without a word of its state
    // has none, and once they are gone whatever waited for them ends
    /** @param {"starting" | "ready" | "stopped" | "left"} state */
    turned(state) {
      if (state === "ready") return arrive();
      held = [];
      for (const { off } of parts.values()) off?.();
      parts = new Map();
      if (state !== "starting") { told = true; return there.reject(ended("left")); }
      if (told) there = coming();
      told = false;
    },
    memory: () => held,
    // the study's document with nothing marked, before any run, null where it makes none
    /** @returns {Promise<object | null>} */
    blank: async () => /** @type {{ doc: object | null } | null} */ (await asked("run.blank", {}))?.doc ?? null,
    // a step of the study's algorithm about to run, by what the study adds to its call
    /** @param {string} action @param {{ key: string, title?: string }} algorithm @returns {Promise<object>} */
    starting: async (action, { key, title }) => (await asked("run.starting", { action, algorithm: { key, title } })) ?? {},
    // and its answer, by the run the study makes of it, null where it makes none
    /** @param {string} action @param {unknown} meta @param {Uint8Array | null} bytes @returns {Promise<{ params?: Fields, output: unknown } | null>} */
    async result(action, meta, bytes) {
      const r = /** @type {{ run?: { params?: Fields, output: unknown } } | null} */ (await asked("run.result", { action, meta, bytes }));
      return r?.run ?? null;
    },
  };
}
const NONE = Object.freeze({});
// a change of the model, as a key of its own among what is compared: the same words may be said twice running
const EVENT = "event";
