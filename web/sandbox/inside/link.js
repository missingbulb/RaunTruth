// A sandboxed frame's modules, linked from their texts: the frame has no address a relative import could be read
// against. They come in as one script for each entry or, where a module says what that cannot, each at an address of its
// own, leaf first, each import given the address of the module it names. Static imports and exports only, each at the
// start of its line, as the page's modules write them.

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

// what an export says of its line: a function, a class or a constant by its name, constants taken out of an object, or a
// list of names
const EXPORT = /^[ \t]*export\s+(?:((?:async\s+)?function\b\s*\*?\s*|class\s+|const\s+)([\w$]+)|(const\s*[{[])|\{([^}]*)\}[ \t]*;?)/gm;
// where the constants of one export end: at the next line that begins something else
const NEXT = /^(?:export|import|const|let|var|function|async|class|if|for|\/[/*])/gm;
// a constant after another's comma
const FURTHER = /,(?:\s|\/\/.*\n|\/\*(?:[^*]|\*(?!\/))*\*\/)*([\w$]+)\s*=(?![=>])/g;
const LEFT = /import\.meta|(?:^|[;}])[ \t]*(?:export\b|import\b(?!\s*\())/m;

// the names of a list in braces, each as [what it is there, what it is here]
/** @param {string} list @returns {[string, string][]} */
const pairs = (list) => list.replace(/\/\*[^]*?\*\/|\/\/.*/g, "").split(",").map((one) => one.trim()).filter(Boolean)
  .map((one) => { const [there, here = there] = one.split(/\s+as\s+/); return [there, here]; });

/**
 * A module taken apart
 * @typedef {object} Apart
 * @property {string} body  it with no import or export, a line for each of its lines
 * @property {{ path: string, all: string | null, names: [string, string][], again: boolean }[]} uses  what it names of others; again: it says it on
 * @property {Map<string, string>} said  what it exports, by its name outside
 * @property {Set<string>} perhaps       names that are its exports where they are anything
 * @property {boolean} unnamed           it exports what only asking for it names
 */
// null where it says what a function's scope cannot: a default, all of another module, a variable, its own address
/** @param {string} path @param {string} text @returns {Apart | null} */
function apart(path, text) {
  /** @type {Apart} */
  const m = { body: "", uses: [], said: new Map(), perhaps: new Set(), unnamed: false };
  let whole = true;
  const lines = (/** @type {string} */ of) => "\n".repeat(of.split("\n").length - 1);
  const bare = text.replace(NAMES, (/** @type {string} */ of, /** @type {string} */ before, /** @type {string} */ _quote, /** @type {string} */ name) => {
    const to = meant(path, name), clause = /^\s*(import|export)\s*(?:\*\s*as\s+([\w$]+)\s+from|\{([^}]*)\}\s*from)?\s*$/.exec(before);
    if (to === null || !clause || (clause[1] === "export" && clause[3] === undefined)) { whole = false; return of; }
    const names = pairs(clause[3] ?? "");
    if (names.some((pair) => pair.includes("default"))) whole = false;
    m.uses.push({ path: to, all: clause[2] ?? null, names, again: clause[1] === "export" });
    return lines(of);
  });
  m.body = bare.replace(EXPORT, (/** @type {string} */ of, /** @type {string | undefined} */ kind, /** @type {string} */ name, /** @type {string | undefined} */ taken, /** @type {string | undefined} */ list, /** @type {number} */ at) => {
    if (list !== undefined) { for (const [there, here] of pairs(list)) m.said.set(here, there); return lines(of); }
    // (a name is what comes last of its place in the braces; with a value for want of one, or in braces of its own, it is not read)
    const flat = taken && /^const\s*\{([^{}[\]=]*)\}\s*=/.exec(bare.slice(at + of.length - taken.length));
    if (flat) for (const one of pairs(flat[1])) { const own = /** @type {string} */ (one[0].split(":").at(-1)).trim(); m.said.set(own, own); }
    else if (taken) m.unnamed = true; else if (name) m.said.set(name, name);
    if (kind?.startsWith("const")) {
      NEXT.lastIndex = at + of.length;
      for (const [, further] of bare.slice(at + of.length, NEXT.exec(bare)?.index).matchAll(FURTHER)) m.perhaps.add(further);
    }
    return of.replace(/export\s+/, "");
  });
  return whole && !m.said.has("default") && !LEFT.test(m.body) ? m : null;
}

// The entries' modules as one script for each entry, each module a function's scope, leaf first: a browser asks for each
// script apart, which costs a frame more than running it. Every script exports its modules by path; one after the first
// is made with the address of the one before, whose modules it uses and says on. null where a module is not there, or
// says what a function's scope cannot.
/**
 * @param {Readonly<Record<string, string>>} files
 * @param {readonly string[]} entries
 * @returns {((before: string) => string)[] | null}
 */
export function joined(files, entries) {
  /** @type {Map<string, Apart>} in the order they run */
  const all = new Map();
  /** @type {Set<string>} */
  const under = new Set();
  /** @param {string} path @returns {boolean} */
  const reach = (path) => {
    if (all.has(path)) return true;
    const m = !under.has(path) && Object.hasOwn(files, path) ? apart(path, files[path]) : null;
    under.add(path);
    if (!m || !m.uses.every((use) => reach(use.path))) return false;
    all.set(path, m);
    return true;
  };
  /** @type {number[]} how many are in by the end of each script */
  const upTo = [];
  for (const entry of entries) { if (!reach(entry)) return null; upTo.push(all.size); }
  // what is asked of a module by name is its export, however it said it
  const whole = new Set(entries);
  for (const { uses } of all.values()) for (const { path, all: as, names } of uses) {
    if (as) whole.add(path);
    const { said } = /** @type {Apart} */ (all.get(path));
    for (const [name] of names) if (!said.has(name)) said.set(name, name);
  }
  for (const path of whole) if (all.get(path)?.unnamed) return null;
  const paths = [...all.keys()], nth = new Map(paths.map((path, n) => [path, `$$${n}`])), at = (/** @type {string} */ path) => /** @type {string} */ (nth.get(path));
  const one = (/** @type {string} */ path) => {
    const { body, uses, said, perhaps } = /** @type {Apart} */ (all.get(path)), gives = new Map(said);
    let takes = "";
    for (const { path: of, all: as, names, again } of uses) {
      if (again) for (const [there, here] of names) gives.set(here, `${at(of)}.${there}`);
      else if (as) takes += `const ${as}=${at(of)};`;
      else if (names.length) takes += `const{${names.map(([there, here]) => `${there}:${here}`).join()}}=${at(of)};`;
    }
    const may = [...perhaps].filter((name) => !gives.has(name)).map((name) => `...(typeof ${name}==="undefined"||${name}===globalThis.${name}?{}:{${name}})`);
    return `const ${at(path)}=await(async()=>{${takes}${body}\nreturn Object.freeze({${[...[...gives].map(([name, value]) => `${name}:${value}`), ...may].join()}});})();\n`;
  };
  return upTo.map((n, k) => (before) => {
    const had = k ? upTo[k - 1] : 0;
    return (k ? `import{modules as $$}from${JSON.stringify(before)};${paths.slice(0, had).map((path) => `const ${at(path)}=$$[${JSON.stringify(path)}];`).join("")}\n` : "")
      + paths.slice(had, n).map(one).join("")
      + `export const modules={${paths.slice(0, n).map((path) => `${JSON.stringify(path)}:${at(path)}`).join()}};\n`;
  });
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
    const scripts = joined(files, study ? [entry, study] : [entry]), at = linker(files, address);
    const first = scripts && address(scripts[0](""));
    const load = async (/** @type {string} */ path, /** @type {string} */ script) => (await import(script)).modules[path];
    // the study's own runs only once the entry asks for it
    const bring = !study ? () => null : scripts && first ? () => load(study, address(scripts[1](first))) : () => import(at(study));
    await (await (first ? load(entry, first) : import(at(entry)))).start(port, start, bring);
  } catch (err) {
    const { name, message, stack } = /** @type {Error} */ (err);
    port.postMessage({ v: 1, t: "fault", p: { name: `${name}`.slice(0, 200), message: `${message}`.slice(0, 2000), stack: `${stack ?? ""}`.slice(0, 20000) } });
  }
}
