// What a study's Python downloads: Python itself, from Pyodide's CDN, and the packages its study.json names, from
// Pyodide's own set and the wheels the build vendors. The page downloads them for its worker; making a study available
// offline keeps them.
import layout from "../storage/study_layout.json" with { type: "json" };
export const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.7/full/";
// what the page says when a study's Python is needed and not all on this device with no network to fetch it
// (req/shell/offline/default)
export const NOT_HERE = "This study's Python is not on this device, and the internet cannot be reached. Open the study once online, or use Make Available Offline in Manage storage.";
// ...and online, the server it comes from not answering (down, or refused on this network)
export const NOT_ANSWERED = "This study's Python is not on this device, and the server it comes from did not answer. Try again in a while, or on another network.";
// each as the status line says it (req/shell/status-bar/short)
/** @type {Record<string, string>} */
export const SHORT = { [NOT_HERE]: "The algorithm is not on this device: go online once", [NOT_ANSWERED]: "The algorithm did not load: its server did not answer" };
// whether the files of the folder at this address are a study's Python: Python itself, its packages or its own modules
/** @param {string} folder */
export const ofPython = (folder) => folder === PYODIDE || /\/vendor\/$/.test(folder) || layout.python.paths.some((p) => folder.endsWith("/" + p));
// Python itself: what loadPyodide fetches before any package
/** @type {string[]} */
export const CORE = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"].map((f) => PYODIDE + f);

/**
 * @typedef {{ readonly packages: readonly string[], readonly wheels: readonly string[] }} PythonNeeds
 * @typedef {{ packages: { [name: string]: { file_name: string, sha256: string } } }} PyodideLock
 * @typedef {{ url: string, sha256?: string }} PackageFile
 * @typedef {{ files: { path: string, sha256: string }[] }} OfflineListing
 */
// [{url, sha256}] a study's packages (sha256 only for Pyodide's own): python, its study.json's python; lock,
// Pyodide's pyodide-lock.json; vendored, the build's vendor/wheels.json, whose files are under vendorBase
/**
 * @param {PythonNeeds} python
 * @param {PyodideLock} lock
 * @param {readonly string[]} vendored
 * @param {string} vendorBase
 * @returns {PackageFile[]}
 */
export function packagesOf(python, lock, vendored, vendorBase) {
  // the build vendors every study's wheels; this study's are the ones its study.json pins, by name and version
  const wheel = (/** @type {string} */ pin) => pin.replace("==", "-").replace(/-/g, "_").toLowerCase();
  const own = vendored.filter((w) => python.wheels.some((pin) => w.toLowerCase().replace(/-/g, "_").startsWith(wheel(pin) + "_")));
  return python.packages
    .map((n) => /** @type {PackageFile} */ ({ url: PYODIDE + lock.packages[n].file_name, sha256: lock.packages[n].sha256 }))
    .concat(own.map((w) => ({ url: new URL(w, vendorBase).href })));
}

// The SHA-256 of a study's Python as the release's list names it: each module of its folders (studyModules) with the SHA-256
// the list gives it, in name order; null without a module, never a guess. A run records it as the code that made it.
/**
 * @param {OfflineListing} listing
 * @param {readonly string[]} bases
 * @param {string} app
 * @returns {Promise<string | null>}
 */
export async function codeHash(listing, bases, app) {
  const found = studyModules(listing, bases, app), names = Object.keys(found).sort();
  if (!names.length) return null;
  const sums = new Map(listing.files.map((f) => [new URL(f.path, app).href, f.sha256]));
  const text = names.map((n) => `${n}.py ${sums.get(found[n])}\n`).join("");
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// {name: address} the modules directly in a study's folders, its Python's bases in the order the importer tries them,
// as the release's offline list names them (listing: its offline.json; app: the address its paths are from)
/**
 * @param {OfflineListing} listing
 * @param {readonly string[]} bases
 * @param {string} app
 * @returns {{ [name: string]: string }}
 */
export function studyModules(listing, bases, app) {
  const found = /** @type {{ [name: string]: string }} */ ({}), urls = new Set(listing.files.map((f) => new URL(f.path, app).href));
  for (const base of bases) {
    for (const url of urls) {
      if (!url.startsWith(base)) continue;
      const name = url.slice(base.length);
      if (/^\w+\.py$/.test(name) && !(name.slice(0, -3) in found)) found[name.slice(0, -3)] = url;
    }
  }
  return found;
}

// a study's own Python as its worker is handed it: each module's name and text, in name order, and their hash
/**
 * @param {OfflineListing} listing
 * @param {readonly string[]} bases
 * @param {string} app
 * @param {(url: string) => Promise<string>} read
 * @returns {Promise<{ modules: [name: string, text: string][], code: string | null }>}
 */
export async function studyPythonFiles(listing, bases, app, read) {
  const found = studyModules(listing, bases, app), names = Object.keys(found).sort();
  const [code, ...modules] = await Promise.all([codeHash(listing, bases, app), ...names.map(async (n) => /** @type {[string, string]} */ ([n, await read(found[n])]))]);
  return { modules, code };
}
