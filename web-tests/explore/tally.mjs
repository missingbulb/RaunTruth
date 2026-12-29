// How many of the explorer's findings were real, a line for each run in tally.json by the run's day (nor-finder's
// ui-walk task writes it, triaging-issues moves what the owner decided):
//   changed      led to a change of the page, its words included
//   accepted     the owner's to accept as they are, now written in the requirement concerned
//   mistakes     the explorer's own, never filed
//   unconfirmed  not found again when it was recorded, never filed
//   waiting      filed, and not decided yet
//   node web-tests/explore/tally.mjs                                       each run and its share, and the share of all
//   node web-tests/explore/tally.mjs 2027-01-03 waiting=4 mistakes=2       a run's counts set
//   node web-tests/explore/tally.mjs 2027-01-03 waiting-1 changed+1        and moved
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KINDS = ["changed", "accepted", "mistakes", "unconfirmed", "waiting"];
const argv = process.argv.slice(2), at = argv.indexOf("--file");
const file = at < 0 ? path.join(path.dirname(fileURLToPath(import.meta.url)), "tally.json") : argv.splice(at, 2)[1];
const quit = (m) => { console.error(m); process.exit(2); };
const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};

const [day, ...changes] = argv;
if (day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !changes.length) quit("usage: tally.mjs [YYYY-MM-DD KIND=N | KIND+N | KIND-N ...], a kind one of " + KINDS.join(", "));
  const run = { ...Object.fromEntries(KINDS.map((k) => [k, 0])), ...all[day] };
  for (const c of changes) {
    const [, kind, how, n] = c.match(/^(\w+)([=+-])(\d+)$/) || [];
    if (!KINDS.includes(kind)) quit(`no such count: ${c}; a kind is one of ${KINDS.join(", ")}`);
    run[kind] = how === "=" ? Number(n) : run[kind] + (how === "+" ? 1 : -1) * Number(n);
    if (run[kind] < 0) quit(`${day} has no ${n} ${kind} to take away`);
  }
  all[day] = run;
  const lines = Object.keys(all).sort().map((d) => ` ${JSON.stringify(d)}: ${JSON.stringify(all[d])}`);
  fs.writeFileSync(file, `{\n${lines.join(",\n")}\n}\n`);
}

// of what is decided, how much changed the page; with the owner still to decide anything, no share, never a share of none
const share = (r) => {
  const decided = r.changed + r.accepted + r.mistakes + r.unconfirmed;
  return r.changed + r.accepted || !r.waiting ? `${r.changed} of ${decided} real (${decided ? Math.round((100 * r.changed) / decided) : 0}%)` : "share not known yet";
};
const told = (r) => `${share(r)}; ${KINDS.map((k) => `${k} ${r[k]}`).join(", ")}`;
for (const d of Object.keys(all).sort()) console.log(`${d} ${told(all[d])}`);
const sum = Object.fromEntries(KINDS.map((k) => [k, Object.values(all).reduce((n, r) => n + r[k], 0)]));
if (Object.keys(all).length > 1) console.log(`all runs ${told(sum)}`);
