// The image of a study the live check opens (req/checks/live-site): any of the listed ones, each as likely, or the one
// already drawn, which a second attempt opens again: another one drawn would hide a broken image

/** @param {string[]} ids @param {string | null} [was] @param {() => number} [chance] */
export function drawnImage(ids, was = null, chance = Math.random) {
  return was ?? ids[Math.floor(chance() * ids.length)];
}
