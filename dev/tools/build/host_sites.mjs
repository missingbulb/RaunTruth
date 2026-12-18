// req/checks/host-matrix: every place the shell's code loads from the package host, found from the code itself with
// TypeScript's own parse of it: each hostLoad("<site>", () => ...) call, with any `// kept away: <held> x <change>: <why>`
// line above its statement; and every load that reaches the host outside one, an escape: an import(), fetch(),
// loadPyodide() or importScripts() whose argument names the host, by its address or by a constant made from it.
//   node dev/tools/build/host_sites.mjs [--root DIR]     prints {sites: [...], escapes: [...]}
// a site: {site, literal, file, line, keptAway: [{cell, why}]}; an escape: {file, line, call}
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, "..", "..", "..");
const typescript = async () => (await import(pathToFileURL(path.join(REPO, "web-tests", "node_modules", "typescript", "lib", "typescript.js")).href)).default;
export const HOST = "cdn.jsdelivr.net";
// the service worker keeps what the page loads; it loads nothing of its own
const SHELL = /^web\/(?!vendor\/|sw\.js$).*\.js$/;
const LOADS = new Set(["fetch", "loadPyodide", "importScripts"]);

function shellFiles(root) {
  let all;
  try {
    all = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "web"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
    if (!fs.existsSync(path.join(root, ".git"))) throw new Error("not a checkout's root");
  } catch {
    all = fs.existsSync(path.join(root, "web")) ? fs.readdirSync(path.join(root, "web"), { recursive: true }).map((f) => path.join("web", String(f)).split(path.sep).join("/")) : [];
  }
  return all.filter((f) => SHELL.test(f) && fs.existsSync(path.join(root, f))).sort();
}

export async function hostSites(root = REPO) {
  const ts = await typescript();
  const files = shellFiles(root);
  const program = ts.createProgram(files.map((f) => path.join(root, f)), { allowJs: true, checkJs: false, noEmit: true, target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.webworker.importscripts.d.ts"], types: [], skipLibCheck: true });
  const checker = program.getTypeChecker(), rel = (sf) => path.relative(root, sf.fileName).split(path.sep).join("/");
  const parsed = program.getSourceFiles().filter((sf) => !sf.isDeclarationFile && SHELL.test(rel(sf))).map((sf) => ({ file: rel(sf), sf }));
  const walk = (node, f) => { f(node); ts.forEachChild(node, (n) => walk(n, f)); };
  // the declarations of the constants made from the host's address: an address, or one made from another, wherever it is
  // named, imported under another name included
  const hosts = new Set(), decls = [];
  for (const { sf } of parsed) walk(sf, (n) => { if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) decls.push(n); });
  const declOf = (id) => {
    let sym = checker.getSymbolAtLocation(id);
    if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
    return sym?.valueDeclaration;
  };
  const namesHost = (node) => {
    let found = false;
    walk(node, (n) => { if ((ts.isStringLiteralLike(n) && n.text.includes(HOST)) || (ts.isIdentifier(n) && hosts.has(declOf(n)))) found = true; });
    return found;
  };
  for (let grew = true; grew; ) {
    grew = false;
    for (const d of decls) if (!hosts.has(d) && namesHost(d.initializer)) { hosts.add(d); grew = true; }
  }
  const isHostLoad = (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "hostLoad";
  const sites = [], escapes = [];
  for (const { file, sf } of parsed) {
    const lines = sf.text.split("\n"), lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line;
    const statementOf = (n) => { while (n.parent && !ts.isStatement(n)) n = n.parent; return n; };
    walk(sf, (n) => {
      if (isHostLoad(n)) {
        const [first] = n.arguments, literal = !!first && ts.isStringLiteralLike(first), keptAway = [];
        for (let k = lineOf(statementOf(n)) - 1; k >= 0 && /^\s*\/\//.test(lines[k]); k--) {
          const m = /^\s*\/\/\s*kept away:\s*([a-z-]+ x [a-z-]+)\s*:\s*(.*?)\s*$/.exec(lines[k]);
          if (m) keptAway.push({ cell: m[1], why: m[2] });
        }
        sites.push({ site: literal ? first.text : first ? first.getText(sf) : null, literal, file, line: lineOf(n) + 1, keptAway });
        return;
      }
      if (!ts.isCallExpression(n)) return;
      const call = n.expression.kind === ts.SyntaxKind.ImportKeyword ? "import" : ts.isIdentifier(n.expression) && LOADS.has(n.expression.text) ? n.expression.text : null;
      if (!call || !n.arguments.some(namesHost)) return;
      for (let p = n.parent; p; p = p.parent) if (isHostLoad(p)) return;
      escapes.push({ file, line: lineOf(n) + 1, call });
    });
  }
  const order = (a, b) => a.file.localeCompare(b.file) || a.line - b.line;
  return { sites: sites.sort(order), escapes: escapes.sort(order) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf("--root");
  console.log(JSON.stringify(await hostSites(at > 0 ? path.resolve(process.argv[at + 1]) : REPO), null, 1));
}
