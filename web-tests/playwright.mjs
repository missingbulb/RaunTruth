// Playwright, installed beside the tests or globally: a run without it cannot start, and says so (exit 2). The global
// folder is looked for beside the Node running this before npm is asked for it: asking starts a process, in every test
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import path from "node:path";

export const pw = (() => {
  const require = createRequire(import.meta.url);
  const places = [
    () => "playwright",
    () => path.resolve(process.execPath, "../../lib/node_modules/playwright"),
    () => path.join(execSync("npm root -g").toString().trim(), "playwright"),
  ];
  for (const place of places) try { return require(place()); } catch { /* not there: the next place */ }
  console.error("no playwright: npm i -g playwright");
  process.exit(2);
})();
