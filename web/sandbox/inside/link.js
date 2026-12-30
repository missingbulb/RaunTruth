// A sandboxed frame's modules, linked from their texts: the frame has no address a relative import could be read
// against, so each module, leaf first, gets an address of its own and each import the address of the module it names.
// Static imports only, each at the start of its line, as the page's modules write them.

// an import or a re-export at the start of a line, up to the name it takes from
const NAMES = /^([ \t]*(?:import|export)\b(?:[\w$\s{},*]*?\bfrom)?\s*)(["'])([^"'\n]+)\2/gm;

// the path a module at `from` means by `name`; null where the name is not a relative one
/** @param {string} from @param {string} name */
function meant(from, name) {
  if (!/^\.{1,2}\//.test(name)) return null;
  const at = from.split("/").slice(0, -1);
  for (const part of name.split("/")) if (part === "..") at.pop(); else if (part !== ".") at.push(part);
  return at.join("/");
}

// the paths of the modules a text at `from` names, each once; one that names no module of the site's is an error
/** @param {string} from @param {string} text @returns {string[]} */
export const named = (from, text) => [...new Set([...text.matchAll(NAMES)].map(([, , , name]) => {
  const to = meant(from, name);
  if (to === null) throw new Error(`"${name}" is no module of the site's, imported by ${from}`);
  return to;
}))];

// files: each module's text by its path from the site's root; address(text) makes one for a module's text. Returns what
// gives an entry's address: two entries reaching one module reach the same one.
/**
 * @param {Readonly<Record<string, string>>} files
 * @param {(text: string) => string} address
 * @returns {(entry: string) => string}
 */
export function linker(files, address) {
  /** @type {Map<string, string | null>} each module's address, null while its own imports are being linked */
  const made = new Map();
  /** @param {string} path @param {string} by @returns {string} */
  const link = (path, by) => {
    const had = made.get(path);
    if (had) return had;
    if (had === null) throw new Error(`the imports run in a circle: ${path}, imported by ${by}`);
    if (!Object.hasOwn(files, path)) throw new Error(`no module ${path} was handed over, imported by ${by}`);
    made.set(path, null);
    const text = files[path].replace(NAMES, (/** @type {string} */ _, /** @type {string} */ before, /** @type {string} */ quote, /** @type {string} */ name) => {
      const to = meant(path, name);
      if (to === null) throw new Error(`"${name}" is no module of the site's, imported by ${path}`);
      return before + quote + link(to, path) + quote;
    });
    const at = address(text);
    made.set(path, at);
    return at;
  };
  return (entry) => link(entry, "the frame");
}

/**
 * What the shell hands a frame
 * @typedef {object} Handed
 * @property {Record<string, string>} files  its modules' texts, by path
 * @property {string} entry    the one to begin with
 * @property {string} [study]  the study's own, for the entry to bring in
 * @property {unknown} start   what the entry is begun with
 */
// the entry begun with the port, and with what brings the study in; what fails is said on the port
/** @param {MessagePort} port @param {Handed} handed @param {(text: string) => string} address */
export async function bringIn(port, { files, entry, study, start }, address) {
  try {
    const at = linker(files, address);
    await (await import(at(entry))).start(port, start, () => (study ? import(at(study)) : null));
  } catch (err) {
    const { name, message, stack } = /** @type {Error} */ (err);
    port.postMessage({ v: 1, t: "fault", p: { name: `${name}`.slice(0, 200), message: `${message}`.slice(0, 2000), stack: `${stack ?? ""}`.slice(0, 20000) } });
  }
}
