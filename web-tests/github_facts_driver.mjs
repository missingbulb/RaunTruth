// Drives req/setup/github-facts and req/shell/status-bar/calls on Study Setup's page, against the GitHub fake: the study's model schema,
// which the site does not publish, is read once per study in a visit (the scorer is a link, never read), shown as a call to GitHub in the status bar while they are in flight,
// counted as the page's work, and a GitHub that does not answer is said so. The page's own call helper is handed to the read, as the
// pages hand theirs.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/github_facts_driver.mjs [SHOTS]
// How it works: the page's GitHub reader (web/storage/github.js) is imported into Study Setup's page and called there
// directly, with a status bar of network calls made for it, since no page asks GitHub for these facts on a person's
// act; GitHub's fake counts the requests, holds an answer, or fails, and the test reads the chip and the page's work.
import { testWorld, check, expecting, held, idle, until, shot } from "./world.mjs";

const [shots] = process.argv.slice(2);
const w = await testWorld();
w.site.withGoogle();

const SCHEMA = { title: "Alpha model", description: "The things on one image, version 3 of the format (a file's `study` says `alpha/3`)." };
for (const s of ["alpha", "beta", "gamma", "delta"]) w.github.serves(s, { schema: SCHEMA });
const repo = w.github;
const page = await w.device().opensSetup("teststudy", { until: "title" });
await page.evaluate(async () => {
  const gh = await import(location.origin + "/web/storage/github.js");
  const { networkCalls } = await import(location.origin + "/web/shell/network_calls.js");
  const { html, fragment } = await import(location.origin + "/web/base/dom.js");
  document.querySelector("#logos").prepend(fragment(gh.logo.symbol, "svg"));
  const calls = networkCalls({ bar: document.querySelector("#sb-calls"), servers: { github: { name: gh.label, logo: html`<svg viewBox="0 0 16 16"><use href="#${gh.logo.id}"/></svg>` } } });
  window.gh = gh; window.githubCalls = calls;
});
const read = (study) => page.evaluate((s) => gh.facts(s, { calls: githubCalls }).then((f) => ({ f }), (e) => ({ error: e.message })), study);
const chip = () => page.evaluate(() => { const c = document.querySelector('#sb-calls .net-call[data-server="github"]'); return c && { on: c.classList.contains("on"), failed: c.classList.contains("failed"), text: c.textContent.trim() }; });

try {
  // the two files read: what the model's format is, and the scorer's own words
  const got = await read("alpha");
  check(got.f?.format?.title === "Alpha model" && got.f.format.version === 3 && /studies\/alpha\/model\.schema\.json$/.test(got.f.format.link),
    "the model's format is the schema's title and version, with its link: " + JSON.stringify(got));
  check(!("scorer" in (got.f ?? {})), "the scorer is no fact read from GitHub: it is a link the page draws, never fetched: " + JSON.stringify(got));
  check(repo.calls.length === 1 && repo.calls[0].file === "model.schema.json", "the read is one request, for the model schema alone: " + JSON.stringify(repo.calls));

  // a second read in the visit asks for nothing
  const before = repo.calls.length;
  await read("alpha");
  check(before === 1 && repo.calls.length === 1, `a second read of the study in the visit makes no request: ${before} then ${repo.calls.length}`);

  // no read without the chip that shows it: facts() asks for the page's network calls and, without them, asks GitHub nothing
  const unshown = repo.calls.length;
  const bare = await page.evaluate(() => { try { gh.facts("gamma"); return null; } catch (e) { return e.message; } });
  check(/calls/.test(bare ?? "") && repo.calls.length === unshown, `a read with no network calls to show it is refused, and asks GitHub nothing: ${bare}`);

  // while GitHub is held, its logo turns in the status bar; released, it goes
  const hold = held();
  repo.holds(() => hold.hold());
  const asked = hold.asked;
  await page.evaluate(() => { window.reading = gh.facts("beta", { calls: githubCalls }); });
  await asked;
  await until(page, () => !!document.querySelector('#sb-calls .net-call.on[data-server="github"]'));
  const on = await chip();
  check(on?.on && /^Loading from GitHub/.test(on.text), "while GitHub is read, its chip turns in the status bar: " + JSON.stringify(on));
  await shot(page, shots, "github-reading");
  const working = await page.evaluate(() => shellForTests.work.doing);
  check(working.some((d) => /github/i.test(d)), "the read is counted as the page's work: " + JSON.stringify(working));
  hold.release();
  await idle(page);
  repo.holds(() => null);
  check(!(await chip()), "released, the chip goes: " + JSON.stringify(await chip()));

  // GitHub not answering: the read fails and the chip says so
  repo.down();
  await expecting(/503|GitHub|Failed to load/, async () => {
    const failed = await read("gamma");
    check(failed.error, "with GitHub down the read fails: " + JSON.stringify(failed));
    await until(page, () => !!document.querySelector('#sb-calls .net-call.failed[data-server="github"]'));
    const c = await chip();
    check(/^GitHub did not answer/.test(c?.text), "and the chip says GitHub did not answer: " + JSON.stringify(c));
    await shot(page, shots, "github-down");
  });
  repo.down(false);
  await idle(page);
} finally {
  await w.end();
}
