// The presses a person gets wrong (nor-finder's exploring-the-ui skill): now and then, someone set on pressing one thing
// presses another they took for it, and goes on as if the first had been pressed. What is learned is whether the page
// shows them what they did, and lets them put it back.
"use strict";
import { seeded } from "./actions.mjs";

// how many presses go right before the first slip, and between two: at least, and how many more at most
const FIRST = [2, 4], BETWEEN = [5, 5];
// how far from what was meant a hand lands, in CSS px between their edges
const NEAR = 60;
// the shortest word two controls are confused by
const WORD = 4;

const apart = (a, b) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));
const words = (d) => new Set(`${d.text} ${d.name}`.toLowerCase().match(/\p{L}+/gu)?.filter((w) => w.length >= WORD) ?? []);

// what is pressed alike, so that one could be meant and another pressed
const LIKE = [["button", "link", "fold", "tab"], ["checkbox", "choice"], ["row"]];
const alike = (a, b) => a === b || LIKE.some((l) => l.includes(a) && l.includes(b));
// what could be taken for a control among those on show: one pressed as it is that is near it or shares a word with it
export function mistakable(meant, shown) {
  const said = words(meant);
  return shown.filter((d) => d.key !== meant.key && alike(d.kind, meant.kind) && !d.state.includes("selected")
    && (apart(d, meant) <= NEAR || [...words(d)].some((w) => said.has(w)))).sort((a, b) => apart(a, meant) - apart(b, meant)).slice(0, 3);
}

// a person's slips, the same ones each time a seed walks the same way. instead: what is taken in place of what was meant,
// of what could be, or null where this press goes right
export function slips(seed) {
  const rnd = seeded(seed), draw = (n) => Math.floor(rnd() * n), after = ([least, more]) => least + draw(more + 1);
  let right = after(FIRST);
  return {
    instead(could) {
      if (right > 0) { right--; return null; }
      if (!could.length) return null;
      right = after(BETWEEN);
      return could[draw(could.length)];
    },
  };
}
