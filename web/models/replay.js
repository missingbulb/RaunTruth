// GT actions replayed by a study's pure functions (start, run, load): what a history makes of a model, and what one more
// action would. No page and no clock, so the same replay runs beside the log (truth_actions.js) or where the study's own
// code does, in a sandbox away from it.
/** @import { TruthStudy, ReplayState, GtAction, NewAction, Skip } from "./truth_actions.js" */

// how many actions apart the states kept for an undo are
export const EVERY = 25;

/**
 * @template {object} M
 * @param {M | Skip} r
 * @returns {r is Skip}
 */
export const isSkip = (r) => r && typeof r === "object" && Object.hasOwn(r, "skip");
/** @returns {ReplayState<never>} */
export const initial = () => ({ model: null, skipped: new Map(), dead: -1 });
/**
 * @template {object} M
 * @param {ReplayState<M>} s
 * @returns {ReplayState<M>}
 */
const copy = (s) => ({ ...s, skipped: new Map(s.skipped) });

/**
 * @template {object} M
 * @param {TruthStudy<M>} study
 * @param {ReplayState<M>} s
 * @param {GtAction} a
 * @param {number} i
 */
function step(study, s, a, i) {
  if (a.type === "open") return;
  if (a.type === "base") {
    s.model = study.load(/** @type {Record<string, unknown>} */ (a.model));
    s.skipped = new Map(); s.dead = i;
  } else if (a.type === "run") {
    // a run's model is its output alone (req/shell/ground-truth/run-first): nothing done before it is carried onto it
    s.model = study.start(a.output);
  } else if (s.model === null) {
    s.skipped.set(i, "no run yet");
  } else {
    const r = study.run(s.model, a);
    if (isSkip(r)) s.skipped.set(i, r.skip); else s.model = r;
  }
}

// a state is kept every EVERY actions, and after each run or base, which an undo starts from: what it then replays
// shares every item those actions did not touch
/** @param {GtAction} a the last action @param {number} n how many there are with it */
export const isKept = (a, n) => n % EVERY === 0 || a.type === "run" || a.type === "base";

/** @type {(actions: readonly GtAction[], upto: number) => number} */
export const lastBase = (actions, upto) => { for (let i = upto - 1; i >= 0; i--) if (actions[i].type === "base") return i; return 0; };

/**
 * What a replay comes to: its state, and those kept on the way, each by how many actions it is after
 * @template {object} M
 * @typedef {{ state: ReplayState<M>, kept: [number, ReplayState<M>][] }} Played
 */
// these actions on this state, the first of them the history's action of place first
/**
 * @template {object} M
 * @param {TruthStudy<M>} study
 * @param {ReplayState<M>} from
 * @param {readonly GtAction[]} actions
 * @param {number} first
 * @returns {Played<M>}
 */
export function play(study, from, actions, first) {
  const state = copy(from), /** @type {[number, ReplayState<M>][]} */ kept = [];
  actions.forEach((a, k) => {
    step(study, state, a, first + k);
    if (isKept(a, first + k + 1)) kept.push([first + k + 1, copy(state)]);
  });
  return { state, kept };
}

// one new action on a model: the action as the study keeps it (`recorded`: in the file's own units, its values rounded
// where they are made) and the model it makes, or why it does nothing
/**
 * @template {object} M
 * @param {TruthStudy<M>} study
 * @param {M} model
 * @param {NewAction} action
 * @returns {Skip | { action: NewAction, model: M }}
 */
export function tried(study, model, action) {
  const said = study.recorded ? { ...study.recorded(model, action), ...(action.at === undefined ? {} : { at: action.at }) } : action;
  const r = study.run(model, said);
  return isSkip(r) ? { skip: r.skip } : { action: said, model: r };
}
