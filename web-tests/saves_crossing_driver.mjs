// Has several devices save one study at the same time under Node, on an in-memory store answering each request at a moment a seed
// picks, and prints what was lost as one JSON object for test_saves_crossing.py to judge.
//   node web-tests/saves_crossing_driver.mjs keeps|refuses SEED...
// keeps: the store writes over whatever a file holds, and keeps what it held; refuses: it keeps nothing, and refuses a write made from
// an older revision than the file is at, a file's sum its own kind and no version given.
// Four devices, the last two of them tabs of one browser, each make saves with no regard for the others: every change names a thing of
// its own, so all must be in the files at the end. A description and the study's name are saved only over what the device showed, so the
// ones that went in must follow from one another, none written over unseen. In half the runs one tab is closed at any moment, and
// opened again. The store gives each change of a file a version and keeps its revisions; at times a file's sharing changes, which moves
// its version alone. And at times a page of before, or another program, changes the settings file as it stands, keeping all it does not know.
// How it works: no browser, and nothing of Drive's own: each device is a copy of the storage layer's modules (device_copies.mjs), so
// that none sees what another holds. localStorage and navigator.locks are stand-ins told apart by browser.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { refuse, reapply } from "../web/formats/save_policy.js";
import { addTag } from "../web/formats/tags.js";
import { withTag, describedAs, retagged, ownTags } from "../web/formats/tag_edits.js";
import { answering } from "./answers.mjs";
import "./device_copies.mjs";

const ONE = reapply("the case changes one thing"), BY = "ada@acme.example", AT = new Date("2026-12-30T10:00:00Z");
const DEVICES = 4, SAVES = 6;

// which browser and tab the code running now belongs to
const inTab = new AsyncLocalStorage();
const kept = new Map(), locks = new Map();
globalThis.localStorage = {
  getItem: (k) => kept.get(inTab.getStore()?.browser + k) ?? null, setItem: (k, v) => { kept.set(inTab.getStore()?.browser + k, String(v)); },
  removeItem: (k) => { kept.delete(inTab.getStore()?.browser + k); },
};
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { async request(name, o, run) {
  if (typeof o === "function") { run = o; o = {}; }
  const mine = inTab.getStore(), holder = locks.get(name);
  if (holder && !holder.closed) { if (o.ifAvailable) return run(null); throw new Error("two tabs asked for one save's lock"); }
  locks.set(name, mine);
  try { return await run({ name }); } finally { if (locks.get(name) === mine) locks.delete(name); }
} } } });
// worked out at once, so that a seed always plays the same
Object.defineProperty(globalThis.crypto.subtle, "digest", { value: async (_, bytes) => new Uint8Array(createHash("sha256").update(bytes).digest()).buffer });
console.info = () => {};

const seeded = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sha = (t) => createHash("sha256").update(t).digest("hex");

// a file's sum as a store that gives no SHA-256 of it says it
const blocks = (t) => "blocks:" + createHash("sha256").update(createHash("sha256").update(t).digest()).digest("hex");
const [mode, ...seeds] = process.argv.slice(2), refuses = mode === "refuses";
let runs = 0, copiesMade = 0;
async function run(seed) {
  const roll = seeded(seed), its = `~${runs++}`, pick = (list) => list[Math.floor(roll() * list.length)];
  // every request waits its turn before it is done and again before its answer comes, the next to go on picked at random
  const turns = [];
  const turn = () => { const tab = inTab.getStore(); return new Promise((ok) => { turns.push({ tab, ok }); }); };
  let n = 0, clashes = 0, jumps = 0, refused = 0;
  const files = [], held = {};
  const add = (f) => { const g = { id: `id${n++}${its}`, version: 1, by: inTab.getStore(), revisions: [{ id: "r1", body: f.body }], ...f }; files.push(g); return g; };
  const of = (id) => files.find((f) => f.id === id), head = (f) => f.revisions.at(-1);
  const said = (f) => ({ ...(refuses ? { sha: null, check: blocks(head(f).body), version: null } : { sha: sha(head(f).body), version: f.version }), head: head(f).id });
  const item = (f) => ({ id: f.id, name: f.name, folder: false, modified: String(f.version).padStart(6, "0"), ...said(f) });
  const asked = (f) => async (...a) => { await turn(); const v = f(...a); await turn(); return v; };
  const reader = {
    all: asked((folder) => files.filter((f) => f.parent === folder).map(item)), named: asked((folder, names) => files.filter((f) => f.parent === folder && names.includes(f.name)).map(item)),
    text: asked((id) => head(of(id)).body), exists: asked((id) => !!of(id)),
    revisions: asked((id) => { jumps++; return (refuses ? of(id).revisions.slice(-1) : of(id).revisions).map((r) => r.id); }), revision: asked((id, rev) => { clashes++; return of(id).revisions.find((r) => r.id === rev).body; }),
  };
  const answer = (f) => ({ id: f.id, name: f.name, parents: [f.parent], ...said(f) });
  const writer = answering({
    create: async (parent, name, blob) => { const body = await blob.text(); return asked(() => answer(add({ parent, name, body })))(); },
    replace: async (id, blob, { over } = {}) => { const body = await blob.text(); return asked(() => { const f = of(id);
      if (refuses && over && over !== head(f).id && body !== head(f).body) { refused++; throw Object.assign(new Error("the file has moved on"), { movedOn: true }); }
      f.version++; f.revisions.push({ id: `r${f.revisions.length + 1}`, body, by: inTab.getStore() }); return { ...answer(f), ...(refuses && over ? { over: true } : {}) }; })(); },
    share: async (id) => asked(() => { of(id).version++; })(), ours: async () => true,
  });
  const root = `ROOT${its}`, F = `F${its}`, image = (id, k) => ({ id, name: `${id}.tif`, folder: F, path: ["Data"], size: 1, sha: id, modified: null, n: k, tags: [] });
  // in some runs the study has no index file yet, which each device then thinks its own to make
  const withIndex = roll() < 0.8;
  if (withIndex) held.index = add({ parent: root, name: "RaunTruth-images.json", body: JSON.stringify({ format: "rauntruth-images/1", folders: [{ id: F, name: "Data" }], next: 3, images: [image("A", 1), image("B", 2)], tags: { images: { A: { description: "old" } }, folders: {} } }) });
  held.study = add({ parent: root, name: "rauntruth-study.json", body: JSON.stringify({ format: "rauntruth-study/3", stage: "Develop", title: "old", folders: [F], ...(withIndex ? { index_file: held.index.id } : {}) }) });
  add({ parent: F, name: "A_areas.json", body: JSON.stringify({ format: "rauntruth-areas/1", damaged: [], interest: [] }) });
  const place = { reader, writer, root }, where = { reader, writer, folder: F, image: { name: "A.tif" }, names: ["A.tif", "B.tif"] };

  // a tab of a browser, its modules its own
  const opened = async (browser) => {
    const copy = ++copiesMade, sr = await import(`../web/storage/study_root.js?device=${copy}`), ia = await import(`../web/storage/image_areas.js?device=${copy}`);
    const d = { sr, ia, tab: { browser: `${its}${browser}`, closed: false }, seen: null };
    d.in = (f) => inTab.run(d.tab, f);
    d.read = () => d.in(async () => { d.seen = await sr.read(reader, root, { fresh: true }).orThrow(); await ia.readAreas(where); });
    return d;
  };
  const index = (now, look, was) => ({ folders: was.index?.folders ?? [], images: retagged(was.index?.images ?? [], was.tags, now, () => []), hide: look.hide });
  const tags = (d, edit, onEdited = ONE) => d.sr.writeStudyData({ ...place, by: BY, at: AT, onEdited, tags: edit, index });
  // each change by a name no other has: what makes it, and where it is then to be found
  const study = () => JSON.parse(head(held.study).body), indexed = () => { const id = study().index_file; return id ? JSON.parse(head(of(id)).body) : { tags: { images: {}, folders: {} }, images: [] }; };
  const areas = () => JSON.parse(head(files.find((f) => f.name === "A_areas.json")).body);
  const has = (id, t) => indexed().tags.images[id]?.tags?.includes(t);
  const ADDS = {
    tag: { does: (d, t) => tags(d, withTag([{ kind: "image", id: "A" }], t)), there: (t) => has("A", t) },
    own: { does: (d, t) => d.sr.writeImage({ ...place, onEdited: ONE, id: "B", ...ownTags((l) => addTag(l, t)) }), there: (t) => has("B", t) },
    folder: { does: (d, t) => d.sr.setFolders({ ...place, onEdited: ONE, add: [t] }), there: (t) => study().folders.includes(t) },
    lock: { does: (d, t) => d.sr.writeMarks({ ...place, onEdited: ONE, changes: [{ sha: t, kind: "locked", mark: { file: t, by: BY } }] }), there: (t) => !!study().marks?.[t] },
    area: { does: (d, t) => d.ia.saveAreas({ ...where, onEdited: ONE, change: d.ia.withArea("damaged", [[1, 1], [9, 1], [Number(t.slice(1)), 8]], t, "t") }), there: (t) => areas().damaged.filter((a) => a.by === t).length === 1 },
  };
  const told = [], kinds = Object.keys(ADDS), acts = [], says = { description: [], title: [] };
  let token = 0;
  const saves = async (d, count) => {
    for (let k = 0; k < count; k++) {
      const what = roll() < 0.3 ? pick(["description", "title"]) : pick(kinds), t = `t${100 + token++}`;
      if (roll() < 0.2) await d.read();
      if (what in says) {
        const saw = (what === "title" ? d.seen.title : d.seen.tags.images.A?.description) ?? "";
        const act = { from: saw, to: t, kind: null }; says[what].push(act);
        const o = (await (what === "title" ? d.sr.setStudy({ ...place, changes: { title: t }, onEdited: refuse({ title: saw }, { writeFirst: true }) }) : tags(d, describedAs("A", t), refuse({ A: { description: saw } }))).answer()).peek();
        act.kind = o.kind; if (o.kind === "unknown") told.push(`${what}: ${o.message}`);
        await d.read();
      } else {
        const act = { what, t, kind: null }; acts.push(act);
        const go = ADDS[what].does(d, t).answer();
        // some are asked for before the one before them is in
        const done = go.then((a) => { act.kind = a.peek().kind; if (act.kind !== "ok") told.push(`${what} ${t}: ${a.peek().message}`); });
        if (roll() < 0.7) await done; else waiting.push({ d, done });
      }
    }
  };
  // told at once and written over nothing unseen, so the file must be one whose last save is not about to be made again
  const stranger = () => {
    const past = held.study.revisions, last = past.reduce((l, r) => { const on = r.stranger ? undefined : JSON.parse(r.body).made_from?.on; return on === undefined || on === l.id ? r : l; });
    if (last !== past.at(-1)) return;
    const t = `t${100 + token++}`, doc = study();
    acts.push({ what: "folder", t, kind: "ok" });
    held.study.version++; past.push({ id: `r${past.length + 1}`, body: JSON.stringify({ ...doc, folders: [...doc.folders, t] }), stranger: true }); strangers++;
  };
  let strangers = 0;
  const waiting = [];
  // the turns given one at a time, once nothing else is left to run, until all is done
  const settle = async (work) => {
    let over = false, failed = null; work.then(() => { over = true; }, (e) => { over = true; failed = e; });
    for (let idle = 0; !over;) {
      for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));
      for (let k = turns.length; k--;) if (turns[k].tab?.closed) turns.splice(k, 1);
      if (!turns.length) { if (++idle > 200) throw new Error("the devices wait on nothing"); continue; }
      idle = 0;
      if (roll() < 0.03) held.study.version++;
      if (roll() < 0.02) stranger();
      turns.splice(Math.floor(roll() * turns.length), 1)[0].ok();
      onTurn?.();
    }
    if (failed) throw failed;
  };
  let onTurn = null;
  const tabs = [];
  for (const b of [0, 1, 2, 2].slice(0, DEVICES)) tabs.push(await opened(b));
  await settle(Promise.all(tabs.map((d) => d.read())));
  // closed: a tab gone with whatever it was asking, never answered
  const closing = seed % 2 ? tabs[3] : null, after = Math.floor(roll() * 120);
  let turnsGiven = 0, closed = () => {};
  const gone = new Promise((ok) => { closed = ok; });
  if (closing) onTurn = () => { if (++turnsGiven >= after) { closing.tab.closed = true; closed(); } };
  await settle(Promise.all(tabs.map((d) => { const all = d.in(() => saves(d, SAVES)); return d === closing ? Promise.race([all, gone]) : all; })));
  onTurn = null;
  await settle(Promise.all(waiting.filter((w) => !w.d.tab.closed).map((w) => w.done)));
  if (closing?.tab.closed) { const d = await opened(2); await settle(d.in(() => d.sr.finishCutShort(reader, writer))); }

  // what became of it all
  const wrong = told.map((t) => `failed: ${t}`), ofStudy = (f) => f.id === study().index_file || held.study.revisions.some((r) => r.by === f.by && JSON.parse(r.body).index_file === f.id);
  // what the study ever held: an index file whose tab closed before it named it in the settings file is no save yet
  const texts = files.filter((f) => f.name !== "RaunTruth-images.json" || ofStudy(f)).flatMap((f) => f.revisions.map((r) => r.body));
  for (const { what, t, kind } of acts) {
    // one whose tab closed on it is in where the store ever held it
    const due = kind === "ok" || (kind === null && texts.some((x) => x.includes(t)));
    if (due && !ADDS[what].there(t)) wrong.push(`${what} ${t} is lost${kind ? "" : ", its tab closed"}`);
  }
  const now = { title: study().title, description: indexed().tags.images.A?.description ?? "" };
  for (const what of ["title", "description"]) {
    // each that went in was made over the one before it; one whose tab closed may have gone in or not
    let at = what === "title" || withIndex ? "old" : "", steps = 0;
    for (let next; (next = says[what].filter((a) => a.from === at && a.kind === "ok")[0] ?? says[what].find((a) => a.from === at && a.kind === null && !a.used)); steps++) { next.used = true; if (next.kind === null && at === now[what]) break; at = next.to; }
    if (says[what].some((a) => a.kind === "ok" && !a.used)) wrong.push(`a ${what} was written over unseen: ${JSON.stringify(says[what])}`);
    if (at !== now[what]) wrong.push(`the ${what} is ${now[what]} and not ${at}: ${JSON.stringify(says[what])}`);
  }
  const numbers = (indexed().images ?? []).map((i) => i.n);
  if (new Set(numbers).size !== numbers.length) wrong.push(`two images have one number: ${numbers}`);
  return { wrong: wrong.map((w) => `seed ${seed}: ${w}`), strangers, clashes, jumps, refused, saves: acts.length + says.title.length + says.description.length, closed: !!closing?.tab.closed, left: [...kept].filter(([k]) => k.startsWith(its)).length };
}

const all = { runs: 0, saves: 0, clashes: 0, jumps: 0, refused: 0, strangers: 0, closed: 0, left: 0, wrong: [] };
for (const seed of seeds.map(Number)) {
  const got = await run(seed).catch((e) => ({ wrong: [`seed ${seed}: ${e?.stack ?? e}`], clashes: 0, jumps: 0, refused: 0, strangers: 0, saves: 0, closed: false, left: 0 }));
  all.runs++; all.wrong.push(...got.wrong);
  for (const k of ["saves", "clashes", "jumps", "refused", "strangers", "left"]) all[k] += got[k];
  all.closed += got.closed ? 1 : 0;
}
console.log(JSON.stringify(all));
