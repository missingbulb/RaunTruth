// What an answer does through the page, for the parts of the study in the sandbox: the model shown, a GT action asked for,
// and the walk, written and read back at once by the part that wrote it (walk.js).
import { fresh, readKey } from './walk.js';
/** @import { VascularState, Tiles, VascularSnapshot } from "../vascular_shell.js" */
/** @import { Io, On, Reads, Walk } from "./walk.js" */

const NOWHERE = fresh();
// the walk a snapshot holds, where it began before there is one
/** @param {VascularSnapshot} s */
export const walkOf = (s) => s.study.walk ?? NOWHERE;

// the model on show: a curated document's while one is viewed, else the log's
/** @param {Pick<VascularSnapshot, 'read' | 'model'>} s */
export const modelIn = (s) => s.read ?? s.model;

/** @param {Pick<VascularState, 'watched' | 'gt'>} shell @returns {Io} */
export function ioOf({ watched: w, gt }) {
  /** @type {Walk | null} the walk written here and not yet come back */
  let written = null;
  const walk = () => { const now = walkOf(w.get()); if (written && now.moves >= written.moves) written = null; return written ?? now; };
  return {
    model: () => modelIn(w.get()), act: gt.act, walk,
    set(next) { written = Object.freeze({ ...next, moves: walk().moves + 1 }); w.set({ walk: written }); },
  };
}

// what the walk is laid over: n tiles each way, slices zUm apart, and the widths the stack shows
/** @param {Tiles} tiles @param {number | null} n @param {number} zUm @param {Reads | null} read @returns {On} */
export const onIn = (tiles, n, zUm, read) => ({ zum: zUm, read,
  areas: { count: () => n ?? 1, areaAt: (x, y) => tiles.areaAt(x, y, n ?? 1), box: (a, W, H) => tiles.box(a, n ?? 1, W, H) } });
// the widths a snapshot holds, read by the study's logic
/** @param {VascularSnapshot['study']['reads']} reads @returns {Reads | null} */
export const readsIn = (reads) => (reads ? (m, v, id) => reads[readKey(m, v, id)] : null);
