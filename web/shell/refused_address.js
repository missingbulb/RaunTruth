// An address refused to someone not signed in with its study's store, tried again once they are (req/shell/study/key-and-address),
// for both pages. It is kept with the tab's own history entry of the page shown in its place: so it lasts a load of that page, as a
// storage system other than the page's takes, and is left behind by going on to another study or image.
"use strict";
/** @import { Account } from "./account.js" */
/** @import { registry } from "../storage/systems.js" */

/** @param {{ systems: ReturnType<typeof registry>, signIn: Account }} deps */
export function refusedAddress({ systems, signIn }) {
  const signedIn = (/** @type {string} */ kind) => signIn.of(kind).signedIn();
  return {
    // the store that does not know who opens a study, by its root's link; null where it does, or the study has none
    /** @param {string | null | undefined} root */
    unknownTo: (root) => { const kind = systems.ofLink(root)?.system.kind; return kind && !signedIn(kind) ? kind : null; },
    signedIn,
    // the address now, refused for want of a sign-in with a store, replaced by another
    /** @param {string} kind @param {string} instead */
    keep(kind, instead) { history.replaceState({ refused: { kind, address: location.pathname + location.search + location.hash } }, "", instead); },
    // the address kept here put back, once its store knows who asks; whether there was one. It is kept no more, so it is tried once
    back() {
      const was = /** @type {{ refused?: { kind: string, address: string } } | null} */ (history.state)?.refused;
      if (!was || !signedIn(was.kind)) return false;
      history.replaceState(null, "", was.address);
      return true;
    },
  };
}
