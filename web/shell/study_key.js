// A study's key (req/shell/study/key-and-address): the id of a study the site lists, or <store kind>:<root id> for
// any other root, and the addresses a key is opened at.
"use strict";
/** @import { StoreSystem } from "../storage/store_contract.js" */

/** @typedef {ReturnType<typeof import("../storage/systems.js").registry>} Registry */

// the pages in the app's own folder, whose names there are no study's
const PAGES = ["", "index", "setup"];

// whether a key is the id of a study the site lists, by its form alone: an id holds no ":"
/** @param {string} key */
export const isListed = (key) => /^[\w-]+$/.test(key);

/** @param {Pick<StoreSystem, "kind">} system @param {string} rootId */
export const keyOf = (system, rootId) => `${system.kind}:${rootId}`;

// the root a key names, or a folder's link given in a key's place, with the link that opens it; null where it is no
// root the page can open
/**
 * @param {string} key
 * @param {Registry} registry
 * @returns {{ system: StoreSystem, id: string, link: string } | null}
 */
export function rootOf(key, registry) {
  const colon = key.indexOf(":"), system = registry.ofKind(key.slice(0, Math.max(colon, 0)));
  if (!system) {
    const pasted = registry.ofLink(key);
    return pasted?.link.kind === "folder" ? rootOf(keyOf(pasted.system, pasted.link.id), registry) : null;
  }
  const id = key.slice(colon + 1), link = system.sharing.link("folder", id), opens = system.parse(link);
  return opens?.kind === "folder" && opens.id === id ? { system, id, link } : null;
}

// ":" and "/" are legal in a query, and a root reads better with them
/** @param {string} key */
const asked = (key) => "?study=" + encodeURIComponent(key).replaceAll("%3A", ":").replaceAll("%2F", "/");

// what an address of either page gives as its study, a key or a folder's link; null where it names none
/**
 * @param {Pick<Location, "pathname" | "search">} location
 * @param {string} home the app's own folder
 */
export function studyAt(location, home) {
  const path = location.pathname.startsWith(home) ? location.pathname.slice(home.length) : "";
  const name = decodeURIComponent(path).replace(/\.html$/, "");
  return (PAGES.includes(name) ? new URLSearchParams(location.search).get("study") : name) || null;
}

/** @param {string} home @param {string} key */
export const addressOf = (home, key) => home + (isListed(key) ? key : asked(key));

/** @param {string} home @param {string} key */
export const setupAddressOf = (home, key) => `${home}setup${asked(key)}`;
