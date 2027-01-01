// Which storage system a study, an image or a link is of, and that system's storage layer (req/shell/drive/systems). A study's is
// the one its root's link belongs to, an image's the one its source names: nothing on the page holds "the store" for them all.
"use strict";
import { layer } from "./storage.js";
import { SYSTEMS } from "./systems/list.js";
/** @import { StoreSystem, StoreLink } from "./store_contract.js" */
/** @import { Store } from "./storage.js" */

/** @param {readonly StoreSystem[]} all */
export function registry(all) {
  /** @type {Map<string, Store>} */
  const layers = new Map();
  /** @param {string | null | undefined} kind */
  const ofKind = (kind) => all.find((s) => s.kind === kind) ?? null;
  /** @param {string | null | undefined} text @returns {{ system: StoreSystem, link: StoreLink } | null} */
  function ofLink(text) {
    for (const system of text ? all : []) { const link = system.parse(/** @type {string} */ (text)); if (link) return { system, link }; }
    return null;
  }
  /** @param {StoreSystem} system @returns {Store} */
  function store(system) {
    if (!layers.has(system.kind)) layers.set(system.kind, layer(system));
    return /** @type {Store} */ (layers.get(system.kind));
  }
  return {
    all, ofKind, ofLink,
    // the listed studies whose root a system holds, system by system, each with its root's id in the link's place
    /** @template {{ root?: string | null }} S @param {readonly S[]} listed @returns {{ store: Store, studies: (S & { root: string })[] }[]} */
    byStore(listed) {
      /** @type {Map<StoreSystem, (S & { root: string })[]>} */
      const found = new Map();
      for (const s of listed) {
        const at = ofLink(s.root);
        if (at) found.set(at.system, [...(found.get(at.system) ?? []), { ...s, root: at.link.id }]);
      }
      return [...found].map(([system, studies]) => ({ store: store(system), studies }));
    },
    /** @param {{ root?: string } | null | undefined} manifest */
    ofStudy: (manifest) => ofLink(manifest?.root)?.system ?? null,
    /** @param {{ kind?: string } | null | undefined} source */
    ofSource: (source) => ofKind(source?.kind),
    // what a device kept before entries said their system is of the first, the only one there was
    /** @param {{ kind?: string }} entry */
    ofKept: (entry) => (entry.kind === undefined ? all[0] : ofKind(entry.kind)),
    /** @param {string | undefined} kind the first system's where there is none */
    orFirst: (kind) => ofKind(kind) ?? all[0],
    // a system's storage layer, the same one whoever asks
    store,
    // the names of the systems this site has, joined, where one line is about them all
    /** @param {"label" | "short"} as */
    names: (as) => all.filter((s, k) => !k || s.ready).map((s) => s[as]).join(" or "),
  };
}

export const systems = registry(SYSTEMS);
