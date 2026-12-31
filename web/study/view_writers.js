// Who writes each of the shell's view-state keys (req/shell/study/watched), one table for the study's code on the page
// and for its parts in the sandbox: "page" the study's own logic, else the slot of one of its parts. A key with no
// writers named is any part's, one with none is the shell's alone, and a key a study declares is any part of that study's.
/** @import { PartName } from "./study_contract.js" */
/** @import { Role } from "../sandbox/protocol.js" */
/** @typedef {PartName | "page"} Writer */

/** @type {readonly Writer[]} */
const SHELL_ALONE = [];
/** @type {{ readonly [key: string]: { readonly first: unknown, readonly by?: readonly Writer[] } }} first: its value as the study comes in */
const KEYS = Object.freeze({
  selected: { first: null },
  hover: { first: null, by: ["model-view-layer", "model-edit-layer"] },
  task: { first: null, by: ["ground-truth-tasks", "context-menu", "page"] },
  area: { first: null, by: ["ground-truth-tasks", "context-menu", "page"] },
  preview: { first: null, by: ["model-edit-layer", "page"] },
  tagging: { first: false, by: SHELL_ALONE },
  areas: { first: null, by: SHELL_ALONE },
  mask: { first: 0, by: SHELL_ALONE },
  zoom: { first: 1, by: SHELL_ALONE },
});
// the parts of a study each of its places in the sandbox stands for
/** @type {{ readonly [role in Role]: readonly Writer[] }} */
const PARTS_OF = Object.freeze({
  runtime: ["page", "model-view-layer", "model-edit-layer", "context-menu"],
  tasks: ["ground-truth-tasks"],
  summary: ["summary-box"],
  browser: [],
  // the algorithm, which writes nothing of it
  python: [],
});

/** @param {string} key */
export const isShells = (key) => Object.hasOwn(KEYS, key);
/** @param {string} key */
export const isShellsAlone = (key) => isShells(key) && KEYS[key].by === SHELL_ALONE;
export const firstView = () => Object.fromEntries(Object.entries(KEYS).map(([key, { first }]) => [key, first]));
/** @param {Writer} who @param {string} key */
export const mayWrite = (who, key) => !isShells(key) || !KEYS[key].by || KEYS[key].by.includes(who);
/** @param {Role} role @param {string} key */
export const roleMayWrite = (role, key) => PARTS_OF[role].some((who) => mayWrite(who, key));
