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
