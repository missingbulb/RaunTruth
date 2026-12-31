// The pill on the status bar's log button (req/shell/status-bar/log): how many messages the status line said since the
// pill appeared, on show for a few seconds after the last of them, red while an error is
// among them.
"use strict";
import { after } from "../base/pacing.js";
/** @import { Query } from "./page.js" */

const SHOWN_FOR = 4000;

// whether text only moves on the work was told of: the same words with an ellipsis, their numbers aside
/** @param {string} was @param {string} text */
export function movesOn(was, text) {
  const words = (/** @type {string} */ t) => t.replace(/\d+(\.\d+)?/g, "#");
  return text.includes("…") && words(was) === words(text);
}

/** @param {{ $: Query }} deps @returns {(text: string, err: boolean) => void} what the page tells of each message it says */
export function logPill({ $ }) {
  const pill = $("#sb-log .pill");
  let n = 0, last = "", stay = () => {};
  return (text, err) => {
    const more = movesOn(last, text);
    last = text;
    if (more) return;
    pill.textContent = String(++n);
    if (n === 1 || err) pill.classList.toggle("err", err);
    pill.classList.add("on");
    stay();
    // the number and its colour stay while the pill fades
    stay = after(SHOWN_FOR, () => { n = 0; pill.classList.remove("on"); });
  };
}
