// The page's state as a part of a study has it in the sandbox (req/shell/study/sandbox/state): the keys it watches,
// kept as the page sends those that changed, and drawn from as on the page (watching.js); and the study's GT actions,
// answering the page with what they make of a model it names. The study's code is handed what `given` holds.
import { play, tried } from "../../models/replay.js";
import { memo, shallow, watching } from "../../base/watching.js";
import { studyModels } from "../held_models.js";
import { changeOf } from "../model_change.js";
/** @import { GtAction, NewAction, TruthStudy } from "../../models/truth_actions.js" */
/** @import { Named } from "../held_models.js" */
/** @typedef {TruthStudy<object>} Truth */
/** @typedef {{ readonly [key: string]: unknown }} Fields */
/** @typedef {{ set: Fields, models?: { [key: string]: Named | null }, drop?: number[] }} Changed what a snapshot brings: the keys that changed, those that are models apart */

/**
 * What a study's module may say of itself beside its mount
 * @typedef {object} Declares
 * @property {Truth} [truth]       its GT actions, as model/gt_actions.js exports them; its logic's alone
 * @property {Fields} [viewState]  its own view state, each key at its first value; its logic's alone
 * @property {{ readonly [role: string]: readonly string[] }} [watches]  the keys each of its parts watches
 * @property {readonly number[]} [zooms]  the zooms from which it draws otherwise, told by page.zoomed as each is crossed
 * @property {readonly number[]} [zooms3d]  those of the 3D view, in times the whole stack, told by page.zoomed3d
 * @property {boolean} [on3d]  whether its logic draws over a stack in 3D: false opens a stack in 2D
 */

// what the page asks of the GT actions a study may not have
const MAY = ["final", "work", "ids", "describe", "where"];

// an object of the page's keys that a part watches, reading any other an error in the study's code rather than undefined
/** @template {object} T @param {T} fields @param {string} what @returns {T} */
const only = (fields, what) => new Proxy(Object.freeze(fields), {
  get(t, k) { if (typeof k === "string" && !(k in t)) throw new Error(`${what}${k} is not among what this part watches`); return Reflect.get(t, k); },
});

// what a page that only lists a study's models asks of one's document, nothing of the study mounted: its drawing, whether
// it is final and how many of its tasks are done, each null where the study says none of it
/** @param {Truth | undefined} truth */
export const readingOf = (truth) => ({
  /** @param {{ doc: unknown }} p */
  "gt.reading"({ doc }) {
    if (!truth?.load) return { drawing: null, final: null, progress: null };
    const model = truth.load(/** @type {Parameters<NonNullable<Truth["load"]>>[0]} */ (doc));
    return { drawing: truth.summary?.(model) ?? null, final: truth.final?.(model) ?? null, progress: truth.progress?.(model) ?? null };
  },
});

/**
 * @param {object} deps
 * @param {string} deps.role
 * @param {Declares} deps.study
 * @param {(kind: string, p?: unknown) => void} deps.tell
 * @param {(kind: string, p: unknown) => Promise<unknown>} deps.ask
 * @param {(e: unknown) => void} deps.failed
 * @param {AbortSignal} deps.signal
 */
export function studyState({ role, study, tell, ask, failed, signal }) {
  const models = studyModels(), logic = role === "runtime", truth = logic ? study.truth : undefined;
  /** @type {Map<string, unknown>} */
  const values = new Map();
  /** @type {Readonly<Record<string, unknown>> | null} */
  let snap = null;
  function snapshot() {
    if (snap) return snap;
    /** @type {{ [group: string]: { [key: string]: unknown } }} */
    const groups = { ui: {}, study: {}, page: {} };
    /** @type {{ [key: string]: unknown }} */
    const top = {};
    for (const [key, v] of values) { const [group, name] = key.split("."); if (name === undefined) top[key] = v; else groups[group][name] = v; }
    for (const g of Object.keys(groups)) top[g] = only(groups[g], `${g}.`);
    return snap = only(top, "");
  }
  const { watch, watchEach, flush, touch, stats } = watching({ snapshot, signal, failed: (_what, e) => failed(e), touched: () => { snap = null; },
    // why the model changed is of the one change alone
    settled: () => { if (values.get("why")) { values.set("why", null); values.set("action", null); snap = null; } } });
  /** @typedef {(model: object | null, why: string, action?: GtAction) => void} Hears */
  /** @type {Set<Hears>} */
  const listeners = new Set();
  /** @param {Changed} p */
  function changed({ set, models: named = {}, drop }) {
    for (const [key, v] of Object.entries(set)) values.set(key, v);
    for (const [key, v] of Object.entries(named)) values.set(key, models.taken(v));
    models.letGo(drop);
    touch();
    if (set.why) for (const hears of [...listeners]) try { hears(/** @type {object | null} */ (values.get("model") ?? null), /** @type {string} */ (set.why), /** @type {GtAction | undefined} */ (set.action ?? undefined)); } catch (e) { failed(e); }
    flush();
  }

  // a model made from the one shown, as the page is told of it; null for none
  /** @param {object | null} model */
  const offer = (model) => (model === null ? null : models.offer(model, /** @type {object} */ (values.get("model"))));
  // what a gesture comes to so far, seen here at once, ahead of the page's own word of it
  /** @param {object | null} model */
  function preview(model) {
    for (const [key, v] of /** @type {const} */ ([["ui.preview", model], ["shown", model ?? values.get("model") ?? null]])) if (values.has(key) && values.get(key) !== v) { values.set(key, v); touch(); }
    flush();
  }

  /** @param {object | null} model */
  const finalOf = (model) => (model && truth?.final ? !!truth.final(model) : null);
  /** @type {{ [kind: string]: (p: never) => unknown }} */
  const handlers = { snapshot: changed };
  if (truth) Object.assign(handlers, {
    /** @param {{ from: { model: Named | null, skipped: [number, string][], dead: number }, actions: GtAction[], first: number, as: number, drop?: number[] }} p */
    "gt.play"({ from, actions, first, as, drop }) {
      let was = models.taken(from.model);
      models.letGo(drop);
      const { state, kept } = play(truth, { model: was, skipped: new Map(from.skipped), dead: from.dead }, actions, first), end = first + actions.length;
      const states = [...kept.filter(([n]) => n !== end), /** @type {const} */ ([end, state])].map(([n, s]) => {
        const change = changeOf(was, s.model);
        was = s.model;
        return { n, change, skipped: [...s.skipped], dead: s.dead };
      });
      models.made(as, state.model);
      return { states, final: finalOf(state.model) };
    },
    /** @param {{ model: Named, action: NewAction, as: number, drop?: number[] }} p */
    "gt.tried"({ model: named, action, as, drop }) {
      const model = /** @type {object} */ (models.taken(named));
      models.letGo(drop);
      const r = tried(truth, model, action);
      if ("skip" in r) return { skip: r.skip };
      models.made(as, r.model);
      return { action: r.action, change: changeOf(model, r.model), final: finalOf(r.model) };
    },
    /** @param {{ model: Named, what: "document" | "work" | "final" }} p */
    "gt.read": ({ model, what }) => ({ value: truth[what]?.(/** @type {object} */ (models.taken(model))) ?? null }),
    /** @param {{ model: Named | null, of: { action: GtAction, count: number }[] }} p */
    "gt.words"({ model: named, of }) {
      const model = models.taken(named);
      return { words: of.map(({ action, count }) => { try { return truth.describe?.(action, count, model) ?? action.type; } catch { return action.type; } }) };
    },
    /** @param {{ model: Named, action: GtAction }} p */
    "gt.where"({ model, action }) { try { return { box: truth.where?.(action, /** @type {object} */ (models.taken(model))) ?? null }; } catch { return { box: null }; } },
    /** @param {{ model: unknown }} p */
    "gt.ids": ({ model }) => ({ ids: [...truth.ids?.(model) ?? []] }),
  });

  return {
    handlers, offer, preview, model: () => /** @type {object | null} */ (values.get("model") ?? null),
    // the page told what this part watches and says of its model, and the state it watches come; nothing is asked where
    // the study's module says nothing of either
    async begin() {
      const watches = study.watches?.[role] ?? [], view = logic ? study.viewState : undefined;
      if (!watches.length && !view && !truth && study.on3d === undefined) return;
      changed(/** @type {Changed} */ (await ask("declare", { watches, ...(view ? { view } : {}), ...(study.zooms ? { zooms: [...study.zooms] } : {}), ...(study.zooms3d ? { zooms3d: [...study.zooms3d] } : {}), ...(study.on3d === undefined ? {} : { on3d: study.on3d }), ...(truth ? { truth: {
        has: MAY.filter((name) => name in truth), ...(truth.COLUMNS ? { columns: truth.COLUMNS } : {}), ...(truth.VERSION === undefined ? {} : { version: truth.VERSION }),
        ...(truth.MODEL_ONLY_VIEW ? { modelOnly: true } : {}) } } : {}) })));
    },
    given: Object.freeze({
      watched: Object.freeze({
        get: snapshot, watch, watchEach, flush, memo, shallow, stats,
        // written once the page has taken it, and seen here when it comes back; a preview is a model made from the one shown
        /** @param {Fields} patch */
        set({ preview, ...patch }) {
          tell("view.set", { patch, ...(preview === undefined ? {} : { preview: offer(/** @type {object | null} */ (preview)) }) });
        },
      }),
      gt: Object.freeze({
        // whether the page took it, its model then in the state here
        /** @param {NewAction} action @returns {Promise<boolean>} */
        act: (action) => ask("gt.act", { action }).then((r) => /** @type {{ took: boolean }} */ (r).took, () => false),
        model: () => values.get("model") ?? null,
        // fn(model, why, action) at each change of the log, before what is watched is drawn, for a part that watches why
        /** @param {Hears} fn */
        on(fn) {
          for (const key of ["why", "action"]) if (!values.has(key)) throw new Error(`${key} is not among what this part watches`);
          listeners.add(fn);
        },
      }),
      /** @param {string} key @param {boolean} done */
      step: (key, done) => tell("step", { key, done }),
      /** @param {string} text */
      status: (text) => tell("status", { text }),
      /** @param {boolean} on @param {string} [text] */
      busy: (on, text) => tell("busy", { on, ...(text === undefined ? {} : { text }) }),
      // what it holds of the image in memory now, each a line of the page's own list of it
      /** @param {readonly { name: string, what: string, size: number }[]} rows */
      memory: (rows) => tell("memory", { rows }),
    }),
  };
}
