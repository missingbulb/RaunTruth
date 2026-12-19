// The page's code that comes from the package host, jsDelivr, at pinned versions (req/checks/host-matrix): each place
// that loads it names itself, so that the host matrix's census finds it, and loads just as it would bare.
"use strict";

/**
 * @template T
 * @param {string} site
 * @param {() => T} load
 * @returns {T}
 */
export const hostLoad = (site, load) => { void site; return load(); };

// The address a module is imported from on its tries-th try: an engine may keep an import that failed for the page's
// whole life (the HTML module map), so a try after a failure asks under an address of its own, which the host serves alike
/**
 * @param {string} url
 * @param {number} tries
 * @returns {string}
 */
export const tryAgain = (url, tries) => (tries ? `${url}${url.includes("?") ? "&" : "?"}try=${tries}` : url);
