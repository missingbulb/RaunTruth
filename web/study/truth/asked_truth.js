// A study's GT actions asked of its own code in the sandbox (req/shell/study/sandbox/ground-truth): the same functions as
// its model/gt_actions.js, each answering with a promise, for the action log (truth_actions.js) and the session to work
// through. A replay, however long, is one message each way, and a model the study holds is named and not sent. What it
// answers is checked before it is a model or an action of the page's; a failure is told once here and thrown on.
import { applied } from "../../sandbox/model_change.js";
import { refused, WHY } from "../../sandbox/plain_data.js";
import { work } from "../../base/pending.js";
import { isKept } from "../../models/replay.js";
/** @import { heldModels } from "../../sandbox/held_models.js" */
/** @import { Refusal } from "../../sandbox/plain_data.js" */
/** @import { AskedStudy, GtAction, NewAction, ReplayState } from "../../models/truth_actions.js" */
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @import { Box } from "../study_contract.js" */
/** @typedef {{ has: string[], columns?: { [type: string]: string[] }, version?: number, modelOnly?: boolean }} SaidOfTruth what a study says of its GT actions as it comes in */
/** @typedef {{ state: ReplayState<object>, model: object | null, final: boolean | null }} Ended */
/** @typedef {ReturnType<typeof askedTruth>} AskedTruth */
/** @param {object} truth @returns {truth is AskedTruth} */
export const isAsked = (truth) => "play" in truth;

// the kinds of action that are the log's own, and the fields it alone writes
const OWN_KINDS = new Set(["open", "run", "base"]), OWN_FIELDS = ["by", "session"];
// an action a study may add to the log: one with a name, and nothing in it that is the log's to say
/** @param {Record<string, unknown>} action @returns {NewAction} */
export function actionOf(action) {
  if (typeof action.type !== "string" || !action.type) throw refused(WHY.MALFORMED);
  if (OWN_KINDS.has(action.type) || OWN_FIELDS.some((k) => k in action)) throw refused(WHY.FORBIDDEN);
  if (action.at !== undefined && typeof action.at !== "string") throw refused(WHY.MALFORMED);
  return /** @type {NewAction} */ (action);
}
// whether a failure to answer has been told, as the study's own, or is the study's leaving, and so asks nothing more here
/** @param {unknown} e */
export const isTold = (e) => { const { why, said, ended } = /** @type {{ why?: string, said?: boolean, ended?: boolean }} */ (e ?? {}); return !!(why || said || ended); };
/** @param {unknown} was @param {unknown} change @returns {object | null} */
function modelOf(was, change) {
  const model = applied(was, change);
  if (model !== null && (typeof model !== "object" || Array.isArray(model))) throw refused(WHY.MALFORMED);
  return model;
}
// who acted, and when their session began, are the page's to know
/** @param {readonly GtAction[]} actions */
const bare = (actions) => actions.map(({ by: _by, session: _session, ...a }) => a);

/**
 * @param {object} deps
 * @param {(kind: string, p: object) => Promise<unknown>} deps.ask  the study's logic asked, failing where it cannot be
 * @param {() => ReturnType<typeof heldModels>} deps.models  the models it and the page both hold
 * @param {() => Promise<unknown>} deps.ready  settled once the study is in
 * @param {() => SaidOfTruth | null} deps.told  what it said of itself, null before it is in
 * @param {(e: Error & Partial<Refusal>, kind: string) => void} deps.failed
 */
export function askedTruth({ ask, models, ready, told, failed }) {
  /** @type {WeakMap<object, boolean>} what the study said of a model as it made it */
  const finals = new WeakMap();
  // message(): what is asked, made as it is sent, so that the models it names are those held then; take(answer): what
  // the page makes of the answer
  /**
   * @template A, T
   * @param {string} kind
   * @param {() => object} message
   * @param {(answer: A) => T} take
   * @returns {Promise<T>}
   */
  const asks = (kind, message, take) => work.during((async () => {
    await ready();
    try { return take(/** @type {A} */ (await ask(kind, message()))); } catch (e) {
      const err = /** @type {Error & Partial<Refusal>} */ (e);
      failed(err, kind);
      throw err;
    }
  })(), "the study's answer");
  // a study in the sandbox that never said it has one of these is asked for none
  const has = (/** @type {string} */ name) => !!told()?.has.includes(name);
  const read = (/** @type {object} */ model, /** @type {string} */ what) => asks("gt.read", () => ({ model: models().give(model), what }), (/** @type {{ value: unknown }} */ { value }) => value);

  return {
    get COLUMNS() { return told()?.columns; },
    get VERSION() { return told()?.version; },
    get MODEL_ONLY_VIEW() { return !!told()?.modelOnly; },
    ready,
    /** @type {AskedStudy<object>["play"]} */
    play(from, actions, first) {
      let as = 0;
      return asks("gt.play", () => {
        const model = models().give(from.model), expected = models().expect();
        as = expected.as;
        return { from: { model, skipped: [...from.skipped], dead: from.dead }, actions: bare(actions), first, ...expected };
      }, (/** @type {{ states: { n: number, change: unknown, skipped: [number, string][], dead: number }[], final: boolean | null }} */ { states, final }) => {
        /** @type {[number, ReplayState<object>][]} */
        const made = [];
        let was = from.model;
        try {
          let last = first;
          for (const { n, change, skipped, dead } of states) {
            if (n < last || n > first + actions.length) throw refused(WHY.MALFORMED);
            last = n; was = modelOf(was, change); made.push([n, { model: was, skipped: new Map(skipped), dead }]);
          }
          if (!made.length || last !== first + actions.length) throw refused(WHY.MALFORMED);
        } catch (e) { models().got(as, null); throw e; }
        models().got(as, was);
        if (was && final !== null) finals.set(was, final);
        // the last is the state all of them came to, kept or not
        return { state: made[made.length - 1][1], kept: made.filter(([n]) => n > first && isKept(actions[n - first - 1], n)) };
      });
    },
    /** @type {AskedStudy<object>["tried"]} */
    tried(model, action) {
      let as = 0;
      return asks("gt.tried", () => {
        const named = models().give(model), expected = models().expect();
        as = expected.as;
        return { model: named, action, ...expected };
      }, (/** @type {{ skip: string } | { action: Record<string, unknown>, change: unknown, final: boolean | null }} */ r) => {
        if ("skip" in r) { models().got(as, null); return { skip: r.skip }; }
        try {
          const said = actionOf(r.action), made = modelOf(model, r.change);
          if (!made) throw refused(WHY.MALFORMED);
          models().got(as, made);
          if (r.final !== null) finals.set(made, r.final);
          return { action: said, model: made };
        } catch (e) { models().got(as, null); throw e; }
      });
    },
    /** @param {object} model @returns {Promise<ModelDoc>} */
    document: async (model) => /** @type {ModelDoc} */ (await read(model, "document")),
    /** @param {Record<string, unknown>} doc @returns {Promise<object>} */
    async load(doc) {
      const { state } = await this.play({ model: null, skipped: new Map(), dead: -1 }, [{ type: "base", at: "", model: doc }], 0);
      return /** @type {object} */ (state.model);
    },
    get work() { return has("work") ? (/** @type {object} */ model) => read(model, "work") : undefined; },
    // whether a model is final, false for a study that says it of none
    /** @param {object} model @returns {boolean | Promise<boolean>} */
    final(model) { return finals.get(model) ?? (told() && !has("final") ? false : read(model, "final").then((v) => v === true)); },
    // the ids a run's hints may name, null for a study that names none
    /** @param {unknown} model @returns {Promise<string[] | null>} */
    idsOf: async (model) => { await ready(); return has("ids") ? asks("gt.ids", () => ({ model }), (/** @type {{ ids: string[] }} */ { ids }) => ids) : null; },
    // each action in the study's words, those it has none for by their kind
    /** @param {readonly { action: GtAction, count: number }[]} of @param {object | null} model @returns {Promise<string[]>} */
    words: (of, model) => asks("gt.words", () => ({ model: models().give(model), of: of.map(({ action, count }) => ({ action: bare([action])[0], count })) }),
      (/** @type {{ words: string[] }} */ { words }) => of.map(({ action }, k) => words[k] || action.type)),
    // where on the image an action is, null where it is nowhere
    /** @param {GtAction} action @param {object} model @returns {Promise<Box | null>} */
    where: (action, model) => asks("gt.where", () => ({ model: models().give(model), action: bare([action])[0] }), (/** @type {{ box: Box | null }} */ { box }) => box),
  };
}
