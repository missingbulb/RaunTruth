// three.js, which draws a study's 3D drawing: the site's own file, loaded once a drawing first needs it
// (req/shell/study/sandbox/drawings/gltf)
import { tryAgain } from "../../formats/package_host.js";
/** @typedef {typeof import("./three_types.d.ts")} Three */

const ADDRESS = new URL("../../vendor/three-0.185.0/three.module.min.js", import.meta.url).href;
let /** @type {Promise<Three> | null} */ loading = null, failed = 0;
/** @returns {Promise<Three>} */
export const threeLibrary = () => (loading ||= import(tryAgain(ADDRESS, failed)).catch((e) => { loading = null; failed++; throw e; }));
