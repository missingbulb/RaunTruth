// Whether the default branch up to commit SHA holds anything the site release would ship, asked of the release task's
// own precondition, over this checkout's history: "yes: …" or "no: …", with the release's own reason. Run in the
// repo's checkout, its history fetched.
//   node .claudinite/local/packs/nor-finder/release/ships.mjs SHA
import { execFileSync } from "node:child_process";
import { terms } from "../../../../shared/packs/cloudflare-site/tasks/site-release/preconditions.mjs";

const [sha] = process.argv.slice(2);
// newest first, as the release's commits signal lists them: each commit's sha, the task that wrote it, its files
const log = execFileSync("git", ["log", "-n", "200", "--format=%x1e%H%x1f%(trailers:key=Claudinite-Task,valueonly,separator=)", "--name-only", sha], { encoding: "utf8" });
const list = log.split("\x1e").filter(Boolean).map((entry) => {
  const [head, ...files] = entry.split("\n").filter(Boolean);
  const [hash, task] = head.split("\x1f");
  return { sha: hash, task: task?.trim() || null, files };
});
const said = terms["unreleased-commits"].holds({ commits: { list } });
console.log(`${said.holds ? "yes" : "no"}: ${said.reason}`);
