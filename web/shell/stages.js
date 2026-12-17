// The five stages (req/shell/study/stage): what each opens and closes of the page's actions, in one table the shell, Study Setup and
// Data Management read through stageAllows. The table is the map's (dev/requirements/study-stages-map.md, The stages) in the rows the
// page has a control for, held to it by web-tests/test_stage_table.py through web-tests/stage_table.json.
"use strict";

/** @typedef {"Setup" | "Develop" | "Analyze" | "Review" | "Public"} Stage */
// includes(value) tells of any value whether it is a stage
export const STAGES = /** @type {{ includes(value: unknown): value is Stage } & Stage[]} */ (["Setup", "Develop", "Analyze", "Review", "Public"]);
// the name a person reads of each stage; the keys above are what the study file and the code keep
/** @type {Record<Stage, string>} */
export const NAME = { Setup: "Initialize", Develop: "Tag & Optimize", Analyze: "Finalize & Analyze", Review: "Submitted", Public: "Published" };

// per action, open (1) or closed (0) in each stage, in the order of STAGES. view and own-images are open in every stage: who may use them
// is the store's sharing (members, anyone with the address, everyone), not the stage
const TABLE = {
  "setup-data": [1, 1, 1, 0, 0],
  view: [1, 1, 1, 1, 1],
  "own-images": [1, 1, 1, 1, 1],
  annotate: [1, 1, 1, 0, 0],
  mark: [0, 1, 1, 0, 0],
  batch: [1, 1, 1, 0, 0],
  numbers: [0, 1, 1, 1, 1],
};
/** @typedef {keyof typeof TABLE} Action */
export const ACTIONS = /** @type {Action[]} */ (Object.keys(TABLE));
// what a study outside the model, one with no stage (the Image Viewer), has
const OUTSIDE = ["view", "own-images"];

// Whether the stage opens the action; a study with no stage is outside the model: nothing is annotated, marked, run in batch or kept in it
/**
 * @param {string | null | undefined} stage
 * @param {Action} action
 */
export function stageAllows(stage, action) {
  const k = STAGES.indexOf(/** @type {Stage} */ (stage));
  if (!(action in TABLE)) throw new Error(`no action "${action}" in the stage table`);
  return k < 0 ? OUTSIDE.includes(action) : !!TABLE[action][k];
}

// The stage of a study: its study file's when that is one of the five, else the study.json's own, else Develop
/**
 * @param {{ stage?: unknown } | null | undefined} file
 * @param {{ stage?: unknown } | null | undefined} own
 * @returns {Stage}
 */
export const stageOf = (file, own) => [file?.stage, own?.stage].find((s) => STAGES.includes(s)) || "Develop";
// whether a stage is one the study's data is frozen in
/** @param {string | null | undefined} stage */
export const frozen = (stage) => !stageAllows(stage, "setup-data");

// the traffic light of a stage in the switcher, what it means, and what moves a study on from it
/** @type {Record<Stage, string>} */
export const LIGHT = { Setup: "red", Develop: "yellow", Analyze: "green", Review: "blue", Public: "all" };
/** @type {Record<Stage, string>} */
export const WHAT = {
  Setup: "The study's inputs are being marked and its first algorithm and analysis tool built. Analysing is open for trial: nothing counts.",
  Develop: "Locked models score the algorithm: each version's precision and recall is recorded.",
  Analyze: "Models and results are finalized: locked models replace the algorithm's answer in the study's numbers.",
  Review: "The results are frozen: the locked models are committed and the scores published. Locking and data are closed.",
  Public: "The study is published and listed for everyone, its results as they were frozen.",
};
/** @type {Record<Stage, string>} */
export const NEXT = {
  Setup: `To move on to ${NAME.Develop}: the inputs are marked and an analysis tool works.`,
  Develop: `To move on to ${NAME.Analyze}: the owner judges the analysis valid.`,
  Analyze: `To move on to ${NAME.Review}: the owner calls the results final.`,
  Review: `To move on to ${NAME.Public}: the article is accepted.`,
  Public: "This is the last stage.",
};
// what an owner calls each action a stage change can open or close; the ones open in every stage need no word
const SAYS = {
  "setup-data": "changing the study's folders, tags and areas",
  annotate: "analysing its images and uploading the analyses",
  mark: "locking an image's model",
  numbers: "the study's numbers",
};
// What moving a study from one stage to another opens and closes, as the phrases of SAYS: {opens, closes}
/**
 * @param {string | null | undefined} from
 * @param {string | null | undefined} to
 * @returns {{ opens: string[], closes: string[] }}
 */
export function changes(from, to) {
  const /** @type {string[]} */ opens = [], /** @type {string[]} */ closes = [];
  for (const a of /** @type {(keyof typeof SAYS)[]} */ (Object.keys(SAYS))) {
    const was = stageAllows(from, a), is = stageAllows(to, a);
    if (is && !was) opens.push(SAYS[a]); else if (was && !is) closes.push(SAYS[a]);
  }
  return { opens, closes };
}
// The sentences a stage change is confirmed with: what the stage is, then what the change opens and closes
/**
 * @param {Stage} from
 * @param {Stage} to
 * @returns {[string, string]}
 */
export function confirming(from, to) {
  const { opens, closes } = changes(from, to), list = (/** @type {string[]} */ l) => l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0];
  const moves = [opens.length ? `opens ${list(opens)}` : "", closes.length ? `closes ${list(closes)}` : ""].filter(Boolean).join(", and ");
  return [`${NAME[to]}: ${WHAT[to]}`, moves ? `Moving from ${NAME[from]} ${moves}.` : `Moving from ${NAME[from]} changes nothing people may do.`];
}
/**
 * @param {Stage} stage
 * @returns {Stage | null}
 */
export const next = (stage) => STAGES[STAGES.indexOf(stage) + 1] || null;
/**
 * @param {Stage} stage
 * @returns {Stage | null}
 */
export const before = (stage) => STAGES[STAGES.indexOf(stage) - 1] || null;

// What the page measures of a stage's gate, as lines for the stage popup. facts: {images, locked}, how many images the study's index
// lists, and how many of them have a locked model; null where the page could not read them
/** @typedef {{ images: number, locked: number }} GateFacts */
/**
 * @param {string} stage
 * @param {GateFacts | null} facts
 * @returns {string[]}
 */
export function gates(stage, facts) {
  if (!facts) return [];
  const { images, locked } = facts, many = (/** @type {number} */ n) => `${n} image${n === 1 ? "" : "s"}`, gate = [`${locked} of ${many(images)} ${locked === 1 ? "has" : "have"} a locked model.`];
  if (stage === "Setup") return [`${many(images)} in the study's index.`];
  if (stage === "Develop" || stage === "Analyze" || stage === "Review") return gate;
  return [];
}

// The popup's line for each action open to this user. may: {save, manage}, what the store lets them do; facts as above
/**
 * @param {string} stage
 * @param {{ save?: boolean, manage?: boolean }} may
 * @param {GateFacts | null} facts
 */
export function lines(stage, may, facts) {
  /** @type {[Action | "stage", string][]} */
  const out = [];
  if (stageAllows(stage, "view")) out.push(["view", "View the study's images and run its algorithm on them."]);
  if (stageAllows(stage, "own-images")) out.push(["own-images", "Run the algorithm on your own images, in this browser: nothing leaves the device."]);
  if (may.save && stageAllows(stage, "annotate")) {
    const need = facts ? facts.images - facts.locked : null;
    out.push(["annotate", need == null ? "Analyse: open"
      : need === 0 ? "Analyse: every image has a locked model" : `Analyse: ${need} image${need === 1 ? "" : "s"} still need${need === 1 ? "s" : ""} it`]);
  }
  if (may.manage) {
    if (stageAllows(stage, "setup-data")) out.push(["setup-data", "Study Setup: change the study's folders, tags and areas."]);
    out.push(["stage", "Study Setup: promote the study or move it back."]);
  }
  return out;
}
