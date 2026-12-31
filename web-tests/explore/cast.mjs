// Who walks the page this time (nor-finder's exploring-the-ui skill): one pool, every character of personas.json, each in
// a world. A user comes for one of the world's goals; a QA tester, a designer and a security tester wander. A seed, the
// week's number say, moves everyone on to other places, so that in time each character meets each world, and each user
// each goal. Each session's folder is given its brief filled in, and the command that starts the session is printed;
// DIR/cast.json lists them all, which account.mjs holds the run to.
//   node web-tests/explore/cast.mjs --seed 53 [--users N] [--qa N] [--designers N] [--security N] [--steps 25] [--worlds owner,annotator] [--out DIR]
//       a count left out is every character of that kind, and two security testers, who go in turn
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRIEFS = path.join(HERE, "..", "..", ".claudinite", "local", "packs", "nor-finder", "skills", "exploring-the-ui");
// how many actions on the page a walk has: each costs more than the last, everything before it being read again
const STEPS = 25;
// a security tester reads code between actions, which costs twice another's walk
const COUNTS = { security: 2 };

export const personas = () => JSON.parse(fs.readFileSync(path.join(HERE, "personas.json"), "utf8"));
export const worlds = () => Object.fromEntries(fs.readdirSync(path.join(HERE, "worlds")).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(HERE, "worlds", f), "utf8"))]));

// someone with an account who does not run the study: who does has nothing left to take
const mayAttack = (w) => !!w.user && !(w.drive.writers || []).includes(w.user.email);

export function cast({ seed, counts = {}, only = null }) {
  const all = Object.entries(worlds()).filter(([name, w]) => (!only || only.includes(name)) && w.goals), people = personas();
  // each world's first goal, then each one's second: neighbours in the list are different people
  const most = Math.max(0, ...all.map(([, w]) => w.goals.goals.length));
  const errands = Array.from({ length: most }, (_, k) => all.filter(([, w]) => w.goals.goals[k])
    .map(([world, w]) => ({ world, person: w.goals.person, goal: w.goals.goals[k], goalId: `${world}-${k + 1}` }))).flat();
  const at = (list) => list.map(([world, w]) => ({ world, person: w.goals.person }));
  const places = { user: errands, qa: at(all), designer: at(all), security: at(all.filter(([, w]) => mayAttack(w))) };
  return Object.entries(places).flatMap(([persona, where]) => {
    const who = people[persona], n = Math.min(counts[persona] ?? COUNTS[persona] ?? who.length, who.length, persona === "user" ? where.length : Infinity);
    if (!where.length || !n) return [];
    // each character goes on one place a week, the characters of one week spread over the places
    const apart = Math.max(1, Math.floor(where.length / who.length));
    return Array.from({ length: n }, (_, i) => {
      const c = (seed * n + i) % who.length, k = seed + (who.length > where.length ? i : c * apart);
      // start: how far down what the page offers a wanderer begins, in percent, another place each time
      return { persona, character: who[c].id, ...where[k % where.length], start: (c * 37 + seed * 11) % 100,
        // a user's hand slips now and then, at other presses each week: what a wanderer or an attacker looks for is not that
        ...(persona === "user" ? { slips: seed * who.length + c } : {}) };
    });
  });
}

const quoted = (s) => `'${s.replace(/'/g, "'\\''")}'`;
// what a file of the skill's says below its line
const part = (name) => fs.readFileSync(path.join(BRIEFS, `${name}.md`), "utf8").split(/^---$/m).slice(1).join("---").trim();
export function brief(session, page, steps = STEPS) {
  const who = personas()[session.persona].find((p) => p.id === session.character);
  const character = `${who.about} You care most about ${who.interest}. What annoys you: ${who.peeve}. Your way: ${who.habit}.`;
  const filled = { PERSON: session.person, GOAL: session.goal, CHARACTER: character, PAGE: page, MEANT: `node ${path.join(HERE, "meant.mjs")}`, STEPS: steps, START: session.start };
  return part(`${session.persona}-brief`).replace("{{COMMANDS}}", () => part("page-commands")).replace("{{WANDER}}", () => part("wander"))
    .replace(/\{\{(\w+)\}\}/g, (_, k) => filled[k]) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = Object.fromEntries(process.argv.slice(2).join("\n").split(/^--/m).filter(Boolean).map((a) => a.trim().split("\n")));
  if (!/^\d+$/.test(args.seed || "")) { console.error("say which turn it is: --seed N"); process.exit(2); }
  const only = args.worlds?.split(",") ?? null, unknown = only?.filter((w) => !worlds()[w]) ?? [];
  if (unknown.length) { console.error(`no such world: ${unknown.join(", ")}`); process.exit(2); }
  const out = path.resolve(args.out || path.join(os.tmpdir(), "explore", `cast-${args.seed}`));
  const counts = Object.fromEntries([["user", args.users], ["qa", args.qa], ["designer", args.designers], ["security", args.security]].filter(([, v]) => v !== undefined).map(([k, v]) => [k, Number(v)]));
  const steps = Number(args.steps ?? STEPS);
  if (!(Number.isInteger(steps) && steps > 0)) { console.error("--steps takes how many actions each walk may have."); process.exit(2); }
  const walks = cast({ seed: Number(args.seed), counts, only }).map((s) => ({ ...s, walk: `${s.persona}-${s.character}-${s.world}` }));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "cast.json"), JSON.stringify(walks, null, 1) + "\n");
  for (const s of walks) {
    const dir = path.join(out, s.walk);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "brief.md"), brief(s, path.join(dir, "page"), steps));
    console.log(`${s.persona}, ${s.character}, in ${s.world}${s.goalId ? `, for goal ${s.goalId}` : ", wandering"}: hand a fresh subagent ${path.join(dir, "brief.md")} once this has started its page:`);
    console.log(`node web-tests/explore/session.mjs start --world ${s.world} --persona ${s.persona} --character ${s.character} --person ${quoted(s.person)} ${s.goal ? `--goal ${quoted(s.goal)} ` : ""}${s.slips === undefined ? "" : `--slips ${s.slips} `}--steps ${steps} --out ${dir}\n`);
  }
}
