// Who walks the page this time (nor-finder's exploring-the-ui skill): the sessions of a user, a designer and a security
// persona, each in a world as one of the characters of personas.json, whose interests, peeves and habits differ. A seed,
// the week's number say, picks them in turn, so that weeks one after another go through every character and every goal.
// Each session's folder is given its brief filled in, and the command that starts the session is printed.
//   node web-tests/explore/cast.mjs --seed 53 [--users 3] [--designers 1] [--security 2] [--worlds owner,annotator] [--out DIR]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRIEFS = path.join(HERE, "..", "..", ".claudinite", "local", "packs", "nor-finder", "skills", "exploring-the-ui");
const COUNTS = { user: 3, designer: 1, security: 2 };

export const personas = () => JSON.parse(fs.readFileSync(path.join(HERE, "personas.json"), "utf8"));
export const worlds = () => Object.fromEntries(fs.readdirSync(path.join(HERE, "worlds")).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(HERE, "worlds", f), "utf8"))]));

// the page supports no phone, whose layout is the seeded walk's to look at
const atADesk = (w) => !w.viewport || w.viewport.width >= 600;
// someone with an account who does not run the study: who does has nothing left to take
const mayAttack = (w) => !!w.user && !(w.drive.writers || []).includes(w.user.email);

export function cast({ seed, counts = {}, only = null }) {
  const all = Object.entries(worlds()).filter(([name, w]) => (!only || only.includes(name)) && w.goals && atADesk(w)), people = personas();
  const n = { ...COUNTS, ...counts };
  // each world's first goal, then each one's second: neighbours in the list are different people
  const most = Math.max(0, ...all.map(([, w]) => w.goals.goals.length));
  const errands = Array.from({ length: most }, (_, k) => all.filter(([, w]) => w.goals.goals[k]).map(([world, w]) => ({ world, person: w.goals.person, goal: w.goals.goals[k] }))).flat();
  const flows = all.map(([world, w]) => ({ world, person: w.goals.person, goal: w.goals.goals.map((g) => `- ${g}`).join("\n") }));
  const targets = all.filter(([, w]) => mayAttack(w)).map(([world, w]) => ({ world, person: w.goals.person }));
  const turn = (persona, places) => Array.from({ length: places.length ? Math.min(n[persona], persona === "user" ? places.length : n[persona], people[persona].length) : 0 }, (_, i) => {
    const k = seed * n[persona] + i, who = people[persona][k % people[persona].length];
    return { persona, character: who.id, ...places[k % places.length], ...(who.goal ? { goal: who.goal } : {}) };
  });
  return [...turn("user", errands), ...turn("designer", flows), ...turn("security", targets)];
}

const quoted = (s) => `'${s.replace(/'/g, "'\\''")}'`;
// a brief's part for the subagent, below its line, with everything it names filled in
export function brief(session, page) {
  const who = personas()[session.persona].find((p) => p.id === session.character);
  const character = `${who.about} You care most about ${who.interest}. What annoys you: ${who.peeve}. Your way: ${who.habit}.`;
  const filled = { PERSON: session.person, GOAL: session.goal, FLOWS: session.goal, CHARACTER: character, PAGE: page };
  return fs.readFileSync(path.join(BRIEFS, `${session.persona}-brief.md`), "utf8").split(/^---$/m).slice(1).join("---").trim()
    .replace(/\{\{(\w+)\}\}/g, (_, k) => filled[k]) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = Object.fromEntries(process.argv.slice(2).join("\n").split(/^--/m).filter(Boolean).map((a) => a.trim().split("\n")));
  if (!/^\d+$/.test(args.seed || "")) { console.error("say which turn it is: --seed N"); process.exit(2); }
  const only = args.worlds?.split(",") ?? null, unknown = only?.filter((w) => !worlds()[w]) ?? [];
  if (unknown.length) { console.error(`no such world: ${unknown.join(", ")}`); process.exit(2); }
  const out = path.resolve(args.out || path.join(os.tmpdir(), "explore", `cast-${args.seed}`));
  const counts = Object.fromEntries([["user", args.users], ["designer", args.designers], ["security", args.security]].filter(([, v]) => v !== undefined).map(([k, v]) => [k, Number(v)]));
  for (const s of cast({ seed: Number(args.seed), counts, only })) {
    const dir = path.join(out, `${s.persona}-${s.character}-${s.world}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "brief.md"), brief(s, path.join(dir, "page")));
    console.log(`${s.persona}, ${s.character}, in ${s.world}: hand a fresh subagent ${path.join(dir, "brief.md")} once this has started its page:`);
    console.log(`node web-tests/explore/session.mjs start --world ${s.world} --persona ${s.persona} --character ${s.character} --person ${quoted(s.person)} --goal ${quoted(s.goal.replace(/\n/g, " "))} --out ${dir}\n`);
  }
}
