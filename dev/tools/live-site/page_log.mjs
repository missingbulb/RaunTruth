// One attempt's whole log (req/checks/live-site): all the page said in its console, each error nothing caught, and each
// request it made, with its answer's status, headers and size, or why it failed; an answer refusing one, its text too. A line
// each, by the seconds since the attempt began, written as it comes, so a run cut short keeps what came before.
import fs from "node:fs";

// text less any Google key or token in it: the log is kept where anyone may read it
/** @param {string} text */
export const keyless = (text) => text.replace(/([?&]key=)[^&\s"]+/g, "$1…").replace(/\bAIza[\w-]+/g, "…").replace(/\bya29\.[\w.-]+/g, "…").replace(/(Bearer\s+)[^\s",]+/gi, "$1…");

const REFUSAL_TEXT = 2000;

/** @param {import("playwright").Page} page @param {string} file */
export function pageLog(page, file) {
  const began = Date.now();
  fs.writeFileSync(file, "");
  /** @param {string} line */
  const say = (line) => fs.appendFileSync(file, `${((Date.now() - began) / 1000).toFixed(1)} ${keyless(line)}\n`);
  page.on("console", (m) => say(`console ${m.type()}: ${m.text()} ${m.location()?.url || ""}`));
  page.on("pageerror", (e) => say(`uncaught: ${e.stack || e.message}`));
  page.on("request", (q) => say(`ask ${q.method()} ${q.url()}`));
  page.on("requestfailed", (q) => say(`failed ${q.failure()?.errorText} ${q.method()} ${q.url()}`));
  page.on("response", async (r) => {
    const h = r.headers(), size = h["content-length"] ? ` ${h["content-length"]} bytes` : "";
    say(`answer ${r.status()}${size} ${r.request().method()} ${r.url()}${r.status() >= 300 ? " " + JSON.stringify(h) : ""}`);
    if (r.status() < 400) return;
    // a refusal the browser hides from the page has no text to give
    const text = await r.text().catch((e) => `(not readable: ${String(e.message).split("\n")[0]})`);
    say(`refusal of ${r.url()}: ${text.slice(0, REFUSAL_TEXT)}`);
  });
  return { say };
}
