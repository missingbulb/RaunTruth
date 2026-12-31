// Times each finder on the deployed page in headless Chromium, the way a user runs it: the study's Python, in its
// worker in the page's sandbox, opens the reference slide and finds its NoRs.
//   node bench_live.mjs URL [FINDER ...]      (needs Playwright; the slide in data/raw)
// Each finder gets a fresh browser, so the peak memory it reports is that finder's own: the largest
// Chromium process's resident set, sampled from /proc (Linux) every 100 ms. The page's shell.js is
// blocked so only the measured Python runs. Remote requests are fetched by curl and handed to the
// browser, so they go through the environment's proxy and its trusted CA (Chromium does not read it).
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require(path.join(execSync("npm root -g").toString().trim(), "playwright")); }

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
if (!args[0] || !args[0].startsWith("http")) { console.error("usage: node bench_live.mjs URL [FINDER ...]   (URL = the page, deployed or a local preview)"); process.exit(2); }
const url = args.shift();
const finders = args.length ? args : ["tl", "rf", "fill", "walk", "blobs"];
const tif = path.join(repo, "data", "raw", "images", "1NRObE-kEsINGTvFkI-uh3dFjiZgcWMUp__Slide5_4AP_NoR.sld - Slice1_up_left2.tif");

function treeRssMb(root) {
  // resident set of every process under root, largest single one and the sum
  const kids = new Map();
  for (const d of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const st = fs.readFileSync(`/proc/${d}/stat`, "utf8");
      const ppid = +st.slice(st.lastIndexOf(")") + 2).split(" ")[1];
      (kids.get(ppid) || kids.set(ppid, []).get(ppid)).push(+d);
    } catch {}
  }
  let max = 0, sum = 0; const todo = [root];
  while (todo.length) {
    const p = todo.pop(); todo.push(...(kids.get(p) || []));
    try {
      if (!/chrom|headless/i.test(fs.readFileSync(`/proc/${p}/comm`, "utf8"))) continue;
      const kb = +fs.readFileSync(`/proc/${p}/status`, "utf8").match(/VmRSS:\s+(\d+)/)[1];
      max = Math.max(max, kb / 1024); sum += kb / 1024;
    } catch {}
  }
  return { max, sum };
}

for (const finder of finders) {
  const browser = await pw.chromium.launch();
  const pid = process.pid;   // every Chromium process descends from this one
  let peak = { max: 0, sum: 0 };
  const poll = setInterval(() => {
    const r = treeRssMb(pid); peak = { max: Math.max(peak.max, r.max), sum: Math.max(peak.sum, r.sum) };
  }, 100);
  const ctx = await browser.newContext();
  await ctx.route(/^https:/, (r) => {
    const u = r.request().url();
    try {
      const tmp = path.join(os.tmpdir(), "bench_live_fetch");
      const type = execSync(`curl -sSfL --max-time 120 -o ${tmp} -w '%{content_type}' ${JSON.stringify(u)}`, { stdio: ["ignore", "pipe", "ignore"] }).toString() || "application/octet-stream";
      const body = fs.readFileSync(tmp);
      return r.fulfill({ body, contentType: type, headers: { "access-control-allow-origin": "*" } });
    } catch { return r.fulfill({ status: 404, body: "" }); }
  });
  const page = await ctx.newPage();
  await page.route("**/shell.js", (r) => r.abort());
  await page.route("**/__bench.tif", (r) => r.fulfill({ body: fs.readFileSync(tif), contentType: "image/tiff" }));
  await page.goto(url);
  const r = await page.evaluate(async (finder) => {
    const { studyPython } = await import(new URL("study/study_python.js", document.baseURI).href);
    const { complete } = await import(new URL("storage/study_layout.js", document.baseURI).href);
    const study = complete(await (await fetch(new URL("../studies/nor/study.json", document.baseURI))).json(), "nor");
    let heard; const next = (kind) => new Promise((ok, bad) => { heard = (m) => { if (m.type === kind) ok(m); else if (m.type === "error" || m.type === "stopped") bad(new Error(m.text ?? m.type)); }; });
    const t0 = performance.now(), ready = next("ready"), its = studyPython(study, (m) => heard(m));
    await ready; const boot = (performance.now() - t0) / 1000;
    const bytes = await (await fetch("__bench.tif")).arrayBuffer();
    let t = performance.now(); const held = next("held"); its.open("slide.tif", bytes); await held;
    const open = (performance.now() - t) / 1000;
    t = performance.now(); const found = next("result"); its.call("run", { algorithm: finder }); const d = await found;
    const detect = (performance.now() - t) / 1000;
    const { cands } = d.meta;
    return { boot, open, detect, cands: cands.length, passes: cands.filter((c) => c.fail === null).length };
  }, finder);
  clearInterval(poll);
  await browser.close();
  console.log(`${finder.padEnd(6)} boot ${r.boot.toFixed(1)}s  open ${r.open.toFixed(1)}s  detect ${r.detect.toFixed(1)}s`
    + ` | peak RSS largest process ${peak.max.toFixed(0)} MB, all Chromium ${peak.sum.toFixed(0)} MB | ${r.passes}/${r.cands} pass`);
}
