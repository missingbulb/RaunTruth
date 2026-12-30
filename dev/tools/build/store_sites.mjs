// req/checks/store-matrix: every place the page's code settles a store answer, found from the code itself with
// TypeScript's own reading of it: each .settle("<site>", { kind: (o) => ... }) on a Pending or an Answer of the storage
// layer's, with the operation that made the answer, the outcomes it handles, what it holds, and where each handler's
// text is; and every call outside the layer's own modules that reaches an answer some other way.
//   node dev/tools/build/store_sites.mjs [--root DIR]     prints {sites: [...], escapes: [...], policies: [...]}
//   node dev/tools/build/store_sites.mjs --keep           keeps it for the test drivers, printing nothing
// a site: {site, literal, file, line, op, chain, kinds, inline, holds, handlers: {kind: [start, end]}, readsWhy: {kind: bool}, policies: [name]}
//   op: the store method nearest the settle that made the answer, or what a `// op:` line above the statement names, or null;
//   holds: what a `// holds:` line above it names, or null; handlers: each inline arrow function's offsets in its file;
//   keptAway: each `// kept away: <outcome>: <why>` line above it, {cell, why}
//   policies: what its save does with a file edited elsewhere, the calls written in its onEdited (web/formats/save_policy.js)
// a policy, wherever the page's code gives one: {file, policy, why}, why its reason as written there, null for refuse, which gives none
// an escape: {file, line, call}, call one of orThrow, peek, answer
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, "..", "..", "..");
// TypeScript, the tests' own copy, loaded only by a listing
const typescript = async () => (await import(pathToFileURL(path.join(REPO, "web-tests", "node_modules", "typescript", "lib", "typescript.js")).href)).default;

// where the outcome classes are declared, and the layer's own modules, which hand an outcome on as they see fit
const OUTCOMES = "web/storage/outcomes.js";
export const inLayer = (file) => file.startsWith("web/storage/") || file === "web/models/truth_folders.js";
const ESCAPES = new Set(["orThrow", "peek", "answer"]);
const POLICIES = new Set(["refuse", "reapply", "rebuild", "override"]);
const PAGE = /^(web\/|studies\/[^/]+\/web\/).*\.js$/;

// the page's files under root: git's where root is a checkout (tracked, and new ones not ignored), else every one there
function pageFiles(root) {
  let all;
  try {
    all = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "web", "studies"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
    if (!fs.existsSync(path.join(root, ".git"))) throw new Error("not a checkout's root");
  } catch {
    all = ["web", "studies"].filter((d) => fs.existsSync(path.join(root, d)))
      .flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true }).map((f) => path.join(d, String(f)).split(path.sep).join("/")));
  }
  return all.filter((f) => PAGE.test(f) && !/(^|\/)(vendor|node_modules)\//.test(f) && fs.existsSync(path.join(root, f))).sort();
}

export async function storeSites(root = REPO) {
  const ts = await typescript(), files = pageFiles(root);
  const program = ts.createProgram(files.map((f) => path.join(root, f)), { allowJs: true, checkJs: false, noEmit: true, strict: true, target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"], types: [], skipLibCheck: true });
  const checker = program.getTypeChecker();
  const rel = (sf) => path.relative(root, sf.fileName).split(path.sep).join("/");

  // whether the type is a Pending or an Answer of the storage layer's, a union of them too
  const isOutcome = (type) => {
    if (!type) return false;
    if (type.isUnion?.()) return type.types.length > 0 && type.types.every(isOutcome);
    const symbol = type.getSymbol?.();
    return !!symbol && (symbol.name === "Pending" || symbol.name === "Answer")
      && (symbol.declarations ?? []).some((d) => d.getSourceFile().fileName.split(path.sep).join("/").endsWith(OUTCOMES));
  };
  const bare = (node) => { while (ts.isParenthesizedExpression(node) || ts.isAwaitExpression(node) || ts.isNonNullExpression(node)) node = node.expression; return node; };
  // the methods called on the way to an answer, the nearest first, each one whose own answer is the layer's: store.all(id).map(f)
  // is [map, all]; a name is followed to what it was made from, once
  const chainOf = (node, seen = new Set()) => {
    node = bare(node);
    if (ts.isCallExpression(node)) {
      const callee = bare(node.expression), name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : null;
      const from = ts.isPropertyAccessExpression(callee) ? callee.expression : null;
      // the answer itself asked for, on the way: pending.answer()
      if (name === "answer" && from && isOutcome(checker.getTypeAtLocation(from))) return chainOf(from, seen);
      if (name && isOutcome(checker.getTypeAtLocation(node))) return [name, ...(from ? chainOf(from, seen) : [])];
    }
    if (ts.isIdentifier(node)) {
      const d = checker.getSymbolAtLocation(node)?.valueDeclaration;
      if (d && !seen.has(d) && ts.isVariableDeclaration(d) && d.initializer) { seen.add(d); return chainOf(d.initializer, seen); }
      // what a promise's then hands its function: promise.then((a) => a.settle(...))
      const then = d && ts.isParameter(d) && ts.isArrowFunction(d.parent) && ts.isCallExpression(d.parent.parent) && d.parent.parent.arguments[0] === d.parent ? d.parent.parent.expression : null;
      if (then && !seen.has(d) && ts.isPropertyAccessExpression(then) && then.name.text === "then") { seen.add(d); return chainOf(then.expression, seen); }
    }
    if (ts.isConditionalExpression(node)) return chainOf(node.whenTrue, seen);
    return [];
  };
  // the `// key: a, b` lines directly above a line, each key's list
  const said = (lines, line) => {
    const out = {};
    for (let k = line - 1; k >= 0 && /^\s*\/\//.test(lines[k]); k--) {
      const m = /^\s*\/\/\s*(holds|op):\s*(.*?)\s*$/.exec(lines[k]);
      if (m && !(m[1] in out)) out[m[1]] = m[2].split(",").map((s) => s.trim()).filter(Boolean);
      const kept = /^\s*\/\/\s*kept away:\s*([a-z-]+(?:\([a-z-]+\))?)\s*:\s*(.*?)\s*$/.exec(lines[k]);
      if (kept) (out.kept ??= []).push({ cell: kept[1], why: kept[2] });
    }
    return out;
  };
  const statementOf = (node) => { while (node.parent && !ts.isStatement(node)) node = node.parent; return node; };
  const readsWhy = (fn) => {
    let found = false;
    const visit = (n) => {
      if ((ts.isPropertyAccessExpression(n) && n.name.text === "why") || (ts.isBindingElement(n) && (n.propertyName ?? n.name).getText() === "why")
        || (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) && n.argumentExpression.text === "why")) found = true;
      if (!found) ts.forEachChild(n, visit);
    };
    visit(fn);
    return found;
  };

  // the policy calls written in the code at node, [{policy, why}]
  const policyCalls = (node) => {
    const found = [];
    const visit = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && POLICIES.has(n.expression.text)) {
        const [why] = n.arguments, policy = n.expression.text;
        found.push({ policy, why: policy !== "refuse" && why && ts.isStringLiteralLike(why) ? why.text : null });
      }
      ts.forEachChild(n, visit);
    };
    visit(node);
    return found;
  };
  // those the save that made an answer is given, in its onEdited
  const policiesOf = (node) => {
    const found = [];
    const visit = (n) => { if (ts.isPropertyAssignment(n) && n.name.getText() === "onEdited") found.push(...policyCalls(n.initializer)); else ts.forEachChild(n, visit); };
    visit(node);
    return [...new Set(found.map((p) => p.policy))];
  };

  const sites = [], escapes = [], policies = [];
  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    const file = rel(sf);
    if (!PAGE.test(file) || file === OUTCOMES) continue;
    const lines = sf.text.split("\n"), lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const name = node.expression.name.text, receiver = node.expression.expression;
        if ((name === "settle" || ESCAPES.has(name)) && isOutcome(checker.getTypeAtLocation(receiver))) {
          const line = sf.getLineAndCharacterOfPosition(node.expression.name.getStart(sf)).line;
          if (name !== "settle") { if (!inLayer(file)) escapes.push({ file, line: line + 1, call: name }); }
          else {
            const [first, on] = node.arguments, literal = !!first && ts.isStringLiteralLike(first);
            const near = said(lines, line), at = lineOf(statementOf(node)), far = at === line ? {} : said(lines, at);
            const above = { ...near, ...far, kept: [...(near.kept ?? []), ...(far.kept ?? [])] };
            const chain = chainOf(receiver), handlers = {}, why = {};
            let inline = !!on && ts.isObjectLiteralExpression(on);
            for (const p of inline ? on.properties : []) {
              const key = ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name)) ? p.name.text : null;
              if (key === null || !ts.isArrowFunction(p.initializer)) { inline = false; if (key !== null) handlers[key] = null; continue; }
              handlers[key] = [p.initializer.getStart(sf), p.initializer.getEnd()];
              why[key] = readsWhy(p.initializer);
            }
            sites.push({ site: literal ? first.text : first ? first.getText(sf) : null, literal, file, line: line + 1,
              op: above.op?.[0] ?? chain.find((m) => m !== "map") ?? null, chain, kinds: Object.keys(handlers), inline, holds: above.holds ?? null, handlers, readsWhy: why, policies: policiesOf(receiver), keptAway: above.kept ?? [] });
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
    if (/^import .*\/save_policy\.js";/m.test(sf.text)) policies.push(...policyCalls(sf).map((p) => ({ file, ...p })));
  }
  return { sites, escapes, policies };
}

// the same listing, kept under the root's .pytest_cache while no page file changed: a test's driver asks for it at its start
export async function keptStoreSites(root = REPO) {
  const stamp = crypto.createHash("sha1").update(JSON.stringify([fs.statSync(fileURLToPath(import.meta.url)).mtimeMs,
    ...pageFiles(root).map((f) => { const s = fs.statSync(path.join(root, f)); return [f, s.mtimeMs, s.size]; })])).digest("hex");
  const kept = path.join(root, ".pytest_cache", "store_sites.json");
  try { const had = JSON.parse(fs.readFileSync(kept, "utf8")); if (had.stamp === stamp) return had.listing; } catch { /* none kept, or one half written: listed anew */ }
  const listing = await storeSites(root);
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(`${kept}.${process.pid}`, JSON.stringify({ stamp, listing }));
  fs.renameSync(`${kept}.${process.pid}`, kept);
  return listing;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf("--root");
  if (process.argv.includes("--keep")) await keptStoreSites();
  else console.log(JSON.stringify(await storeSites(at > 0 ? path.resolve(process.argv[at + 1]) : REPO), null, 1));
}
