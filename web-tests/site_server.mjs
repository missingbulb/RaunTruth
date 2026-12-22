// A page test's server for the site, on a free port of this machine: each address the test answers itself, else the
// site's own file at that address. An address ending in "/" answers every address under it, the longest such one
// first. The site's files are the repo's as the site serves them (repo_file.mjs), or, built: a release's folder as
// the host serves it.
//   const { origin, server } = await serveSite({
//     "/web/worker.js": "",                          a body
//     "/web/config.js": (q, u) => body,              made as the request comes: a body, { type, headers, status,
//                                                    body }, { file }, AS_SERVED for the site's own file, CUT for
//                                                    a connection cut, nothing for a 404, or a promise of one
//     "/web/answers.json": { file: answers },        a file of the test's
//     "/web/answers/": { dir: answers },             each address under it, from the test's folder
//   }, { built: SITE });
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { repoFile, testStudyFile, TEST_STUDIES, studyDirs } from "./repo_file.mjs";
import { siteHeaders } from "./site_headers.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".wasm": "application/wasm",
  ".zip": "application/zip", ".whl": "application/zip", ".webmanifest": "application/manifest+json",
};
const typeOf = (f) => TYPES[path.extname(f)] || "application/octet-stream";
export const AS_SERVED = Symbol("the site's own file"), CUT = Symbol("the connection cut");

// As the host serves a release: /<name> is <name>.html, a folder its index.html, a folder's address with no slash
// redirected to it with one and a file's with one to it without, the headers _headers names added; and a study's
// address in the app the app's page, as repo_file.mjs serves the repo's, the tests' own studies beside the release's.
// The release's offline list, with the files of the tests' own studies it serves beside the release's, as the build
// lists a study's: each by its path from the app, with its SHA-256.
export function releasedList(site) {
  const list = JSON.parse(fs.readFileSync(path.join(site, "app", "offline.json"), "utf8"));
  const tests = path.join(REPO, TEST_STUDIES);
  const own = studyDirs(REPO).filter((s) => s.dir.startsWith(tests + path.sep)).flatMap(({ id, dir }) =>
    fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((file) => fs.statSync(file).isFile())
      .map((file) => ({ path: `../studies/${id}/${path.relative(dir, file).split(path.sep).join("/")}`, sha256: crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex") })));
  list.files = [...list.files, ...own];
  list.files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return list;
}

function released(site) {
  const headers = siteHeaders(site);
  return (u, search) => {
    const own = testStudyFile(REPO, u);
    if (own) return { file: !fs.existsSync(own) && fs.existsSync(own + ".html") ? own + ".html" : own, headers: headers[u] || {} };
    if (u === "/app/offline.json") return { body: JSON.stringify(releasedList(site), null, 1), headers: headers[u] || {} };
    const at = path.join(site, u), folder = fs.existsSync(at) && fs.statSync(at).isDirectory();
    if (folder !== u.endsWith("/") && (folder || fs.existsSync(at.replace(/\/$/, "") + ".html") || /^\/app\/[\w-]+\/$/.test(u)))
      return { status: 307, headers: { location: (folder ? u + "/" : u.replace(/\/$/, "")) + search } };
    let f = at;
    if (u.endsWith("/")) f = path.join(f, "index.html");
    else if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f += ".html";
    else if (/^\/app\/[\w-]+$/.test(u) && [path.join(site, "studies"), path.join(REPO, TEST_STUDIES)].some((d) => fs.existsSync(path.join(d, u.slice(5), "study.json")))) f = path.join(site, "app", "index.html");
    return { file: f, headers: headers[u] || {} };
  };
}

// The site's servers of this process by origin, each one's handler, which the fakes' proxy answers with in-process
export const siteHandlers = new Map();

// the site's own files, read once a process: no test changes one while its pages are open
const read = new Map();
const kept = (f) => {
  if (!read.has(f)) read.set(f, fs.existsSync(f) && !fs.statSync(f).isDirectory() ? fs.readFileSync(f) : null);
  return read.get(f);
};

export async function serveSite(answers = {}, { built } = {}) {
  const under = Object.keys(answers).filter((a) => a.endsWith("/")).sort((a, b) => b.length - a.length);
  const resolve = built ? released(built) : (u) => ({ file: repoFile(REPO, u), headers: {} });
  const resolved = new Map();
  const own = (u, search) => {
    const k = u + search;
    if (!resolved.has(k)) resolved.set(k, resolve(u, search));
    return resolved.get(k);
  };
  const handler = async (q, r) => {
    const url = new URL(q.url, "http://x"), u = decodeURIComponent(url.pathname);
    const at = u in answers ? u : under.find((a) => u.startsWith(a)), a = at === undefined ? undefined : answers[at];
    // with a body, as the host sends one: Firefox ends no navigation to a 404 that has none
    const none = () => { r.writeHead(404, { "content-type": "text/plain" }); r.end("Not found"); };
    const file = (f, headers = {}) => {
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return none();
      r.writeHead(200, { "content-type": typeOf(f), "content-length": fs.statSync(f).size, ...headers });
      if (q.method === "HEAD") return r.end();
      fs.createReadStream(f).pipe(r);
    };
    const site = () => {
      const s = own(u, url.search);
      if (s.status) { r.writeHead(s.status, s.headers); return r.end(); }
      if (s.body !== undefined) { r.writeHead(200, { "content-type": typeOf(u), ...s.headers }); return r.end(q.method === "HEAD" ? undefined : s.body); }
      const b = kept(s.file);
      if (!b) return none();
      r.writeHead(200, { "content-type": typeOf(s.file), "content-length": b.length, ...s.headers });
      r.end(q.method === "HEAD" ? undefined : b);
    };
    if (a === undefined) return site();
    if (a.file) return file(a.file);
    if (a.dir) return file(path.join(a.dir, u.slice(at.length)));
    const got = await (typeof a === "function" ? a(q, u) : a);
    if (got === AS_SERVED) return site();
    if (got === CUT) return void q.socket.destroy();
    if (got == null) return none();
    if (got.file) return file(got.file, got.headers);
    const { type = typeOf(u), headers = {}, status = 200, body } = typeof got === "string" || Buffer.isBuffer(got) ? { body: got } : got;
    r.writeHead(status, { "content-type": type, ...headers }); r.end(body);
  };
  const server = http.createServer(handler);
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${server.address().port}`;
  siteHandlers.set(origin, handler);
  server.on("close", () => siteHandlers.delete(origin));
  return { origin, server };
}
