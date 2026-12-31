// The released site as a visitor meets it (req/checks/live-site): every study with a Drive root, opened on SITE by a
// visitor not signed in, its Drive dialog listing the study's folder, an image drawn at random from it opened and the
// study's Run step run to a result, with nothing said in the console. The real Google, CDNs and worker, which no fake stands for.
// Read-only: a write to Google is refused and counted, and the site's visit counting is never loaded.
// A study whose attempt fails is tried once more, on the same image, and fails only when both do. An attempt that met Google refusing for
// load, or a CDN failing, is inconclusive, never a failure; one whose folder anonymous visitors cannot see, unchecked.
// Exits 1 when a study fails or the site cannot be read.
// The studies are checked in an order drawn each run. OUTDIR gets each attempt's whole log (page_log.mjs) and its last
// screenshot, whatever came of it. The image drawn is said by name and id; STUDY=ID opens that one again.
//   node dev/tools/live-site/check_site.mjs SITE OUTDIR [STUDY[=ID] ...]
import fs from "node:fs";
import path from "node:path";
import { pw } from "../../../web-tests/playwright.mjs";
import { check, mustHold } from "../../../web-tests/checks.mjs";
import { orMissed } from "../../../web-tests/page_until.mjs";
import { drawnImage, shuffled } from "./drawn.mjs";
import { writesToGoogle } from "./google_writes.mjs";
import { keyless, pageLog } from "./page_log.mjs";

const [site, out, ...asked] = process.argv.slice(2);
const only = asked.map((a) => a.split("=")[0]), images = new Map(asked.map((a) => a.split("=")).filter(([, id]) => id));
fs.mkdirSync(out, { recursive: true });
const app = new URL("/app/", site).href;
const said = (line) => { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); };

const served = await fetch(app + "studies.json").then((r) => r.ok ? r.json() : { status: r.status }, (e) => ({ error: e.message }));
mustHold(Array.isArray(served), "the site's studies are read", served);
const studies = shuffled(served.filter((s) => s.root && (!only.length || only.includes(s.id))));
mustHold(studies.length, "the site lists a study with a Drive root", served.map((s) => s.id));

const LOAD = /^https:\/\/([a-z0-9-]+\.)?(googleapis\.com|cdn\.jsdelivr\.net)\//;
const browser = await pw.chromium.launch();

async function attempt(study, n) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  const log = pageLog(page, path.join(out, `${study.id}-${n}.log`));
  const a = { said: [], writes: 0, load: [] };
  await ctx.route(/static\.cloudflareinsights\.com/, (r) => r.abort());
  await ctx.route(/googleapis\.com/, (r) => writesToGoogle(r.request().method(), r.request().url(), r.request().postData()) ? (a.writes++, r.abort()) : r.continue());
  page.on("console", (m) => {
    // the visit counting refused above says so, naming only where it was to load from
    if (["error", "warning"].includes(m.type()) && !/GL Driver Message/.test(m.text()) && !/cloudflareinsights/.test(m.location()?.url || ""))
      a.said.push(keyless(`${m.type()}: ${m.text()} ${m.location()?.url || ""}`).slice(0, 300));
  });
  page.on("pageerror", (e) => a.said.push("uncaught: " + String(e.message).slice(0, 300)));
  page.on("response", (r) => { if (LOAD.test(r.url()) && (r.status() === 429 || r.status() >= 500)) a.load.push(`${r.status()} ${keyless(r.url()).slice(0, 120)}`); });
  page.on("requestfailed", (q) => { if (LOAD.test(q.url())) a.load.push(`${q.failure()?.errorText} ${keyless(q.url()).slice(0, 120)}`); });
  const status = () => page.textContent("#status").catch(() => "");
  const steps = [
    ["open the study", async () => {
      await page.goto(app + study.id, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForFunction(() => window.$ && document.querySelector("#title")?.textContent.trim().length > 0, null, { timeout: 60000 });
    }],
    ["continue not signed in", async () => {
      const b = await orMissed(page.waitForSelector("#welcome-anonymous", { state: "visible", timeout: 20000 }));
      if (b && b !== true) await b.click();
    }],
    ["the Drive dialog lists the study's folder", async () => {
      await page.evaluate(() => document.querySelector("#load-remote").click());
      await page.waitForSelector("#remote-list .item[data-id]", { timeout: 60000 });
    }],
    ["an image opens", async () => {
      const listed = await page.$$eval("#remote-list .item[data-id]", (rows) => rows.map((e) => ({ id: e.dataset.id, name: e.querySelector(".name")?.textContent })));
      const id = drawnImage(listed.map((f) => f.id), images.get(study.id));
      images.set(study.id, id);
      a.image = `${listed.find((f) => f.id === id)?.name} (${id}), of ${listed.length}`;
      await page.locator(`#remote-list .item[data-id="${id}"]`).dblclick({ timeout: 60000 });
      await page.waitForFunction(() => !!window.shellForTests?.page.get("image") && /(Image|Stack) loaded/.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 180000 });
    }],
    ["the Run step reaches a result", async () => {
      await page.waitForFunction(() => !!document.querySelector("#annotate-scratch")?.checkVisibility() && document.querySelector("#busy").hidden, null, { timeout: 60000 });
      await page.click("#annotate-scratch");
      await page.waitForFunction(() => !!document.querySelector("#run")?.checkVisibility() && !document.querySelector("#run").disabled, null, { timeout: 300000 });
      await page.click("#run", { noWaitAfter: true });
      await page.waitForFunction(() => document.querySelector("#busy").hidden && window.shellForTests?.steps?.[1]?.done, null, { timeout: 400000 });
    }],
  ];
  const started = Date.now();
  for (const [name, go] of steps) {
    log.say(`step: ${name}`);
    try { await go(); } catch (e) { a.failed = { step: name, why: String(e.message).split("\n")[0], status: await status() }; break; }
  }
  log.say(a.failed ? `gave up: ${JSON.stringify(a.failed)}` : "a result reached");
  a.seconds = Math.round((Date.now() - started) / 1000);
  a.hidden = /cannot see/.test(await status());
  await page.screenshot({ path: path.join(out, `${study.id}-${n}.png`) }).catch(() => {});
  await ctx.close();
  return a;
}

const verdicts = [];
for (const study of studies) {
  const tries = [];
  let verdict;
  for (let n = 1; n <= 2 && verdict === undefined; n++) {
    const a = await attempt(study, n);
    tries.push(a);
    if (a.hidden) verdict = "unchecked: its folder is not public";
    else if (!a.failed && !a.said.length && !a.writes) verdict = "passed";
    else if (a.load.length) verdict = "inconclusive: Google or a CDN failed under it";
    else if (n === 2) verdict = "fails";
  }
  verdicts.push(verdict);
  const last = tries.at(-1);
  const what = { image: last.image, failed: last.failed, said: last.said.slice(0, 5), writes: last.writes, load: last.load.slice(0, 5) };
  check(verdict !== "fails", `${study.id} ${verdict}, on ${last.image || "no image"}, in ${tries.map((t) => t.seconds + " s").join(" then ")}`, what);
  said(`- ${study.id}: ${verdict}, on ${last.image || "no image"}` + (verdict === "passed" ? "" : " " + JSON.stringify(what)));
}
fs.writeFileSync(path.join(out, "verdicts.json"), JSON.stringify(Object.fromEntries(studies.map((s, i) => [s.id, verdicts[i]])), null, 1));
await browser.close();
