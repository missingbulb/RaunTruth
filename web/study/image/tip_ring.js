// A part of the page a tip points at (req/shell/image/tips): brought into view and rung for a few seconds, nothing darkened.
"use strict";
import { after } from "../../base/pacing.js";

const RING_MS = 4000;
let unring = () => {};

/** @param {HTMLElement} target */
export function ring(target) {
  document.querySelector(".tip-ringed")?.classList.remove("tip-ringed");
  target.classList.add("tip-ringed"); target.scrollIntoView({ block: "nearest" });
  unring(); unring = after(RING_MS, () => target.classList.remove("tip-ringed"));
}
