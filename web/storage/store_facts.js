// What the page asks of a storage system's facts of itself (store_contract.d.ts)
"use strict";
/** @import { StoreFacts } from "./store_contract.js" */

// whether it answers someone not signed in with it, where a study is open by link
/** @param {{ facts: Pick<StoreFacts, "anonymous"> }} store */
export const answersAnyone = ({ facts: { anonymous: f } }) => ("is" in f ? f.is : f.assume).list;
