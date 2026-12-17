// How many of the store's requests a read keeps in flight at once (req/shell/study/reads, req/setup/folder-walk).
"use strict";

// a study's reads past its settings file, and a folder walk's listings
export const AT_ONCE = 6;

// at most `most` of the runs given under way at once, each next one starting, in the order given, as one ends
/** @param {number} most @returns {<T>(run: () => Promise<T>) => Promise<T>} */
export function limiter(most) {
  let running = 0;
  /** @type {(() => void)[]} */
  const waiting = [];
  const next = () => { if (running < most) waiting.shift()?.(); };
  return (run) => new Promise((ok, fail) => {
    waiting.push(() => { running++; run().then(ok, fail).finally(() => { running--; next(); }); });
    next();
  });
}
