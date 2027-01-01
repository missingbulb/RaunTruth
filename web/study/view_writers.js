// Who writes each of the shell's view-state keys (req/shell/study/watched): the parts of a study named by their place in
// the sandbox. A key with no writers named is any part's, one with none is the shell's alone, and a key a study declares is
// any part of that study's.
/** @import { Role } from "../sandbox/protocol.js" */

/** @type {readonly Role[]} */
const SHELL_ALONE = [];
/** @type {{ readonly [key: string]: { readonly first: unknown, readonly by?: readonly Role[] } }} first: its value as the study comes in */
const KEYS = Object.freeze({
  selected: { first: null },
  hover: { first: null, by: ["runtime"] },
  task: { first: null, by: ["runtime", "tasks"] },
  area: { first: null, by: ["runtime", "tasks"] },
  preview: { first: null, by: ["runtime"] },
  tagging: { first: false, by: SHELL_ALONE },
  areas: { first: null, by: SHELL_ALONE },
  mask: { first: 0, by: SHELL_ALONE },
  zoom: { first: 1, by: SHELL_ALONE },
});
/** @param {string} key */
export const isShells = (key) => Object.hasOwn(KEYS, key);
/** @param {string} key */
export const isShellsAlone = (key) => isShells(key) && KEYS[key].by === SHELL_ALONE;
export const firstView = () => Object.fromEntries(Object.entries(KEYS).map(([key, { first }]) => [key, first]));
/** @param {Role} role @param {string} key */
export const mayWrite = (role, key) => !isShells(key) || !KEYS[key].by || KEYS[key].by.includes(role);
