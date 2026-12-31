// What the live check leaves to chance.
//
// The image of a study the live check opens (req/checks/live-site): any of the listed ones, each as likely, or the one
// already drawn, which a second attempt opens again: another one drawn would hide a broken image

/** @param {string[]} ids @param {string | null} [was] @param {() => number} [chance] */
export function drawnImage(ids, was = null, chance = Math.random) {
  return was ?? ids[Math.floor(chance() * ids.length)];
}

// the studies in an order drawn for the run, each order as likely: the last ones meet what the first ones used up of
// Google's patience, which should not be the same study every night
/** @template T @param {T[]} list @param {() => number} [chance] @returns {T[]} */
export function shuffled(list, chance = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(chance() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
