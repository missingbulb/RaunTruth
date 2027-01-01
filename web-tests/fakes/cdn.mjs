// jsDelivr, as the page tests' fake of it: a package's file from web-tests/node_modules, where page_libraries.py
// installs each library the page loads at the version it pins, and Pyodide's from the Pyodide installed there, its heavy files empty unless a case keeps Python. A
// file of any other version, or one not installed, is not found, as a mistyped path on jsDelivr is. A CommonJS file
// asked for as /+esm comes as jsDelivr makes it, a module whose default export is what the file exports.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CDN = "https://cdn.jsdelivr.net/";
const MODULES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "node_modules");
const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".txt": "text/plain", ".whl": "application/zip", ".zip": "application/zip" };
const cors = { "access-control-allow-origin": "*" };

const version = (name) => { try { return JSON.parse(fs.readFileSync(path.join(MODULES, name, "package.json"))).version; } catch { return null; } };

// the installed file a jsDelivr address names, or null
export function local(href) {
  const u = href.slice(CDN.length).replace(/[?#].*$/, "");
  const npm = u.match(/^npm\/((?:@[^/]+\/)?[^@/]+)@([^/]+)\/(.*)$/);
  if (npm) return version(npm[1]) === npm[2] ? path.join(MODULES, npm[1], npm[3].replace(/\/\+esm$/, "")) : null;
  const py = u.match(/^pyodide\/v([^/]+)\/full\/(.+)$/);
  if (py) return version("pyodide") === py[1] ? path.join(MODULES, "pyodide", py[2]) : null;
  return null;
}

// a file a test hands the fake under a jsDelivr address, for what no installed package holds (a word list, a model)
const extra = new WeakMap();
export const cdnFile = (ctx, href, body, contentType) => { (extra.get(ctx) || extra.set(ctx, new Map()).get(ctx)).set(href, { body, contentType }); };

// what a test holds back: hold(href) gives a promise the answer waits on, or nothing for one answered at once
const holds = new WeakMap();
export const cdnHolds = (ctx, hold) => { holds.set(ctx, hold); };

// Python's heavy files, answered empty unless a test's case keeps or runs Python: a page whose worker is a stand-in
// only stores them, and whole they are hundreds of megabytes a test
const HEAVY = /\/pyodide\/v[^/]+\/full\/(?:pyodide\.asm\.wasm|python_stdlib\.zip|[^/?#]+\.whl)(?:[?#]|$)/;
const EMPTY = createHash("sha256").digest("hex");
const whole = new WeakSet();
export const cdnServesPython = (ctx) => { whole.add(ctx); };

// the host's reach, as a test sets it (web-tests/host_matrix.json's changes): "offline", each request cut as the network
// going cuts one, for a request a test held while the network went; "down", a server error to every request; "blocked",
// each refused with no answer, as a firewall refuses the host; "slow", each answered once the test sets another reach;
// null, answered as ever. A request held meets the reach as it is once let go. Each request the host gets is recorded,
// {href, reach}, in cdnCalls(ctx).
const reaches = new WeakMap(), asked = new WeakMap();
export const cdnReach = (ctx, how) => {
  const was = reaches.get(ctx);
  let lifted = null;
  const late = how === "slow" ? new Promise((ok) => { lifted = ok; }) : null;
  reaches.set(ctx, how ? { how, late, lifted } : null);
  was?.lifted?.();
};
export const cdnCalls = (ctx) => asked.get(ctx) ?? asked.set(ctx, []).get(ctx);

export async function fakeCdn(ctx, world, outside) {
  outside.route(CDN + "**", async (route) => {
    const href = route.request().url(), made = extra.get(ctx)?.get(href);
    await holds.get(ctx)?.(href);
    const reach = reaches.get(ctx);
    cdnCalls(ctx).push({ href, reach: reach?.how ?? null });
    if (reach?.how === "offline") return route.abort("internetdisconnected");
    if (reach?.how === "down") return route.fulfill({ status: 503, headers: cors, body: "" });
    if (reach?.how === "blocked") return route.abort("connectionrefused");
    if (reach?.how === "slow") await reach.late;
    if (made) return route.fulfill({ status: 200, headers: cors, contentType: made.contentType, body: made.body });
    if (HEAVY.test(href) && !whole.has(ctx)) return route.fulfill({ status: 200, headers: cors, contentType: "application/octet-stream", body: "" });
    const f = local(href);
    if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404, headers: cors, body: "" });
    // the lock names each package by the hash of what is answered for it
    if (href.endsWith("/pyodide-lock.json") && !whole.has(ctx)) {
      const lock = JSON.parse(fs.readFileSync(f, "utf8"));
      for (const p of Object.values(lock.packages)) p.sha256 = EMPTY;
      return route.fulfill({ status: 200, headers: cors, contentType: TYPES[".json"], body: JSON.stringify(lock) });
    }
    const body = fs.readFileSync(f), esm = /\/\+esm(\?|$)/.test(href);
    if (esm && !/^\s*export\b/m.test(body.toString())) {
      return route.fulfill({ status: 200, headers: cors, contentType: "text/javascript",
        body: `var module = { exports: {} }, exports = module.exports;\n${body}\nexport default module.exports;\n` });
    }
    return route.fulfill({ status: 200, headers: cors, contentType: esm ? "text/javascript" : TYPES[path.extname(f)] || "application/octet-stream", body });
  });
}
