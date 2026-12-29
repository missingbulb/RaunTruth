// How the users' goals went, a line for each try in goals_tried.json (nor-finder's ui-walk task writes it): a goal of
// a world, by its number there, the character who came for it, and one of
//   done       they got it done, and knew it
//   unknowing  they got it done, and did not know it
//   fooled     they thought they had, and had not
//   gave-up    they did not, and knew it
//   node web-tests/explore/goals.mjs                                      each goal tried, those reached least first
//   node web-tests/explore/goals.mjs 2027-01-03 annotator-2 hurried fooled   a try recorded
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { personas, worlds } from "./cast.mjs";

const HOW = ["done", "unknowing", "fooled", "gave-up"];
const argv = process.argv.slice(2), at = argv.indexOf("--file");
const file = at < 0 ? path.join(path.dirname(fileURLToPath(import.meta.url)), "goals_tried.json") : argv.splice(at, 2)[1];
const quit = (m) => { console.error(m); process.exit(2); };
const goals = Object.fromEntries(Object.entries(worlds()).flatMap(([w, { goals }]) => (goals?.goals ?? []).map((g, i) => [`${w}-${i + 1}`, g])));
const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};

if (argv.length) {
  const [day, goal, who, how] = argv;
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) quit("usage: goals.mjs [YYYY-MM-DD WORLD-N CHARACTER " + HOW.join("|") + "]");
  if (!goals[goal]) quit(`no such goal: ${goal}`);
  if (!personas().user.some((p) => p.id === who)) quit(`no such user: ${who}`);
  if (!HOW.includes(how)) quit(`it went one of: ${HOW.join(", ")}`);
  all[`${goal} ${day} ${who}`] = how;
  fs.writeFileSync(file, `{\n${Object.keys(all).sort().map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(all[k])}`).join(",\n")}\n}\n`);
}

const tries = {};
for (const [k, how] of Object.entries(all)) { const [goal, , who] = k.split(" "); (tries[goal] ||= []).push({ who, how }); }
const reached = (t) => t.filter((x) => ["done", "unknowing"].includes(x.how)).length;
for (const [goal, t] of Object.entries(tries).sort(([a, s], [b, t]) => reached(s) / s.length - reached(t) / t.length || t.length - s.length || a.localeCompare(b)))
  console.log(`${goal}: ${reached(t)} of ${t.length} got it done (${t.map((x) => `${x.who} ${x.how}`).join(", ")}): ${goals[goal] ?? "a goal since dropped"}`);
