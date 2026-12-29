// Whether every walk of a cast (cast.mjs) came to something, before anything is filed (nor-finder's ui-walk task): a
// person who could not do what they came for is easily the one nobody passed on. Reads DIR/cast.json, each walk's
// session.json, and the judges' answers and what was set aside, as headings in DIR/judged/*.md:
//   ## WALK goal: done|unknowing|fooled|gave-up        a user's walk, always
//   ## WALK finding N: bug|gap|misunderstanding|call|security|mistake|accepted      each finding a tester reported
//   Pictures opened: PATH, PATH                        under each of those, pictures of that walk
//   ## WALK finding N: known #ISSUE                    one an issue holds already, set aside unjudged
//   ## WALK not walked: WHY                            a walk that could not be had, which the issue then says
//   node web-tests/explore/account.mjs DIR             a line a walk that is lost, and exit 1; or the count, to file with
import fs from "node:fs";
import path from "node:path";

const GOAL = /^(done|unknowing|fooled|gave-up)\b/, NAMED = /^(bug|gap|misunderstanding|call|security|mistake|accepted)\b/, KNOWN = /^known #\d+/;
const dir = process.argv[2] && path.resolve(process.argv[2]);
if (!dir || !fs.existsSync(path.join(dir, "cast.json"))) { console.error("usage: account.mjs DIR, the folder cast.mjs was given"); process.exit(2); }

const judged = path.join(dir, "judged"), said = new Map();
for (const f of fs.existsSync(judged) ? fs.readdirSync(judged).filter((f) => f.endsWith(".md")).sort() : []) {
  for (const section of fs.readFileSync(path.join(judged, f), "utf8").split(/^## /m).slice(1)) {
    const [, about, name] = section.match(/^(\S+ (?:goal|finding \d+|not walked)): *(.*)$/m) || [];
    if (about) said.set(about, { name: name.trim(), body: section });
  }
}
// what is wrong with the answer about one thing a walk brought, or null
const lacks = (walk, about, names) => {
  const answer = said.get(`${walk} ${about}`);
  if (!answer) return "no one judged it";
  if (about !== "goal" && KNOWN.test(answer.name)) return null;
  if (!names.test(answer.name)) return `judged "${answer.name}", which is none of the names`;
  const pictures = (answer.body.match(/^Pictures opened: *(.*)$/m)?.[1] || "").split(",").map((p) => p.trim()).filter(Boolean);
  const own = path.join(dir, walk) + path.sep;
  return pictures.some((p) => path.resolve(p).startsWith(own) && fs.existsSync(p)) ? null : "judged with none of the walk's pictures opened";
};

const lost = [], absent = [], cast = JSON.parse(fs.readFileSync(path.join(dir, "cast.json"), "utf8"));
for (const { walk, persona } of cast) {
  const why = said.get(`${walk} not walked`)?.name, file = path.join(dir, walk, "session.json");
  if (why) { absent.push(`${walk}: ${why}`); continue; }
  if (!fs.existsSync(file)) { lost.push(`${walk}: it never ended its walk; walk it again, or say why not`); continue; }
  const { reported } = JSON.parse(fs.readFileSync(file, "utf8"));
  if (persona === "user") {
    const wrong = lacks(walk, "goal", GOAL);
    if (wrong) lost.push(`${walk}: its goal: ${wrong}`);
  } else if (!Number.isInteger(reported)) lost.push(`${walk}: it closed without saying how many findings it reports`);
  for (let n = 1; persona !== "user" && n <= (reported ?? 0); n++) {
    const wrong = lacks(walk, `finding ${n}`, NAMED);
    if (wrong) lost.push(`${walk}: finding ${n}: ${wrong}`);
  }
}
if (lost.length) { console.error(`Not to be filed yet, ${lost.length} thing(s) lost:\n${lost.join("\n")}`); process.exit(1); }
console.log(`${cast.length} walks: ${cast.length - absent.length} walked, ${absent.length} not${absent.length ? `:\n${absent.join("\n")}` : ""}`);
