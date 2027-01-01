// Has two devices save one study, each change the page reapplies against each other one, under Node on an in-memory store, and prints
// what went wrong as one JSON object for test_saves_meeting.py to judge.
//   node web-tests/saves_meeting_driver.mjs [SEED...]
// A device is its own copy of the storage layer's modules, holding the study as it last read it. The second to save read it before
// the first did, so its copy is out of date; what the files then hold is compared with the same two saves by a device that read the
// study afresh in between. The store gives a file a version and keeps its past ones, by which a save made at once from the stale copy is
// found out and made again. Whatever a stale copy leaks into the file is a difference, with no list of what to look for. Each change
// also says when it has been done, asked of the file at the end, which finds a loss the two ways share.
// SEED: a run of three devices making twenty changes, each at random reading the study afresh or not first.
import { refuse, reapply } from "../web/formats/save_policy.js";
import { addTag, removeTag, renameTag, setKind, HIDDEN_TAGS } from "../web/formats/tags.js";
import { withTag, withoutTag, describedAs, hid, retagged, ownTags } from "../web/formats/tag_edits.js";
import { createHash } from "node:crypto";
import { answering } from "./answers.mjs";
import "./device_copies.mjs";

const ONE = reapply("the case changes one thing"), BY = "ada@acme.example", AT = new Date("2026-12-17T10:00:00Z");
const SQ = [[4, 4], [20, 4], [20, 20]], TRI = [[1, 1], [9, 1], [5, 8]], BIG = [[2, 2], [60, 2], [60, 60]];

// each study's ids end in its own number, so that no device meets one study's files in another; compared without it
let studies = 0;
/** The store: its files and the calls the devices share; refusing, it refuses a write made over another version than the file's last */
function store(refusing) {
  const its = `~${studies++}`;
  let n = 0, clock = AT.getTime();
  const files = [], add = (f) => { const g = { id: `id${n++}${its}`, modified: new Date(clock += 1000).toISOString(), past: [], ...f }; files.push(g); return g; };
  const of = (id) => files.find((f) => f.id === id), item = (f) => ({ id: f.id, name: f.name, folder: false, modified: f.modified, ...told(f) });
  const told = (f) => ({ sha: createHash("sha256").update(f.body).digest("hex"), version: f.past.length + 1, head: `r${f.past.length + 1}` });
  const wrote = (f) => { const { sha, ...seen } = told(f); return { id: f.id, name: f.name, parents: [f.parent], sha, ...seen }; };
  const reads = [];
  const reader = {
    ...(refusing ? { refusesStale: () => true } : {}),
    all: async (folder) => files.filter((f) => f.parent === folder).map(item),
    named: async (folder, names) => files.filter((f) => f.parent === folder && names.includes(f.name)).map(item),
    text: async (id) => { reads.push(of(id).name); return of(id).body; }, exists: async (id) => !!of(id),
    revisions: async (id) => [...of(id).past, null].map((_, k) => `r${k + 1}`), revision: async (id, r) => [...of(id).past, of(id).body][Number(r.slice(1)) - 1],
  };
  const writer = answering({
    create: async (parent, name, blob) => wrote(add({ parent, name, body: await blob.text() })),
    replace: async (id, blob, { over }) => {
      const f = of(id), body = await blob.text();
      if (refusing && over !== told(f).head) throw Object.assign(new Error("the file has moved on"), { movedOn: true });
      reads.length = 0; f.past.push(f.body); f.body = body;
      return { ...wrote(f), ...(refusing ? { over: true } : {}) };
    },
    share: async () => {}, ours: async () => true,
  });
  return { files, add, reader, writer, reads, root: `ROOT${its}`, folder: `F${its}` };
}
// a file as it is, less where it was made from; no marks said by an empty list are no marks
const parsed = (st, name) => { const { made_from, ...doc } = JSON.parse(st.files.find((f) => f.name === name)?.body ?? "null"); if (doc.marks && !Object.keys(doc.marks).length) delete doc.marks; return doc; };
console.info = () => {};

// the copies of the storage layer's modules, one a device
const COPIES = await Promise.all([1, 2, 3, 4].map(async (n) => ({ sr: await import(`../web/storage/study_root.js?device=${n}`), ia: await import(`../web/storage/image_areas.js?device=${n}`) })));
/** The device of that number on the store, having read the study */
async function device(st, n) {
  const { sr, ia } = COPIES[n], place = { reader: st.reader, writer: st.writer, root: st.root };
  const where = { reader: st.reader, writer: st.writer, folder: st.folder, image: { name: "a.tif" }, names: ["a.tif", "b.tif"] };
  const d = { sr, ia, place, where, folder: st.folder, seen: null, tags: null, areas: null,
    async read() { d.seen = await sr.read(st.reader, st.root, { fresh: true }).orThrow(); d.tags = await sr.readTags(st.reader, st.root).orThrow(); d.areas = (await ia.readAreas(where)).doc; } };
  await d.read();
  return d;
}

/** A study of two images in one folder, each kind of thing a change names already there once */
function study(refusing) {
  const st = store(refusing), F = st.folder, image = (id, name, n, more) => ({ id, name, folder: F, path: ["Data"], size: 1, sha: id, modified: null, n, tags: ["cell", "from-folder"], ...more });
  const index = st.add({ parent: st.root, name: "RaunTruth-images.json", body: JSON.stringify({ format: "rauntruth-images/1", folders: [{ id: F, name: "Data" }], next: 3,
    images: [image("A", "a.tif", 1, { description: "old", requested: true }), image("B", "b.tif", 2)],
    tags: { images: { A: { tags: ["cell"], description: "old" }, B: { tags: ["cell"], hidden_tags: ["secret"] } }, folders: { [F]: { tags: ["from-folder"] } } } }) });
  st.add({ parent: st.root, name: "rauntruth-study.json", body: JSON.stringify({ format: "rauntruth-study/3", stage: "Develop", title: "Kept", folders: [F, "G"], index_file: index.id, marks: { B: { locked: { file: "MB", by: BY } } } }) });
  st.add({ parent: F, name: "a_areas.json", body: JSON.stringify({ format: "rauntruth-areas/1", damaged: [{ outline: SQ, by: BY, at: "t0" }], interest: [] }) });
  return st;
}

// Study Setup's tag save: the tags, and the index made of what the save finds
const tags = (edit, seen) => (d) => d.sr.writeStudyData({ ...d.place, by: BY, at: AT, onEdited: seen ? refuse(seen(d)) : ONE, tags: edit,
  index: (now, look, held) => ({ folders: held.index.folders, images: retagged(held.index.images, held.tags, now, (_, t) => [t.folders[d.folder]?.tags || []]), hide: look.hide }) });
const own = (id, edit) => (d) => d.sr.writeImage({ ...d.place, onEdited: ONE, id, ...ownTags(edit) });
const areas = (change) => (d) => d.ia.saveAreas({ ...d.where, onEdited: ONE, change: change(d) });
const saw = (d) => ({ A: { description: d.tags.images.A?.description ?? "" } });
const on = (id) => [{ kind: "image", id }];
const of = (s, id, kind = "tags") => s.index.tags.images[id]?.[kind] ?? [], entry = (s, id) => s.index.images.find((i) => i.id === id);

// Every change the page makes to a file as the save finds it, and the ones it refuses over another's: does, and done(files) once it
// has been; undoneBy: the changes that, made after it, take back what it did;
// refusedAfter: those it is refused after, on a device that has not seen them; bySight: those whose being seen changes what it does
const CHANGES = {
  "tag an image": { does: tags(withTag(on("A"), "new")), done: (s) => of(s, "A").includes("new") && entry(s, "A").tags.includes("new") },
  "tag an image, in the study": { does: own("A", (t) => addTag(t, "mine")), done: (s) => of(s, "A").includes("mine") && entry(s, "A").tags.includes("mine") },
  "untag an image, in the study": { does: own("A", (t) => t.filter((x) => x !== "cell")), done: (s) => !of(s, "A").includes("cell") && !entry(s, "A").tags.includes("cell"), undoneBy: ["tag both images"] },
  "untag an image": { does: tags(withoutTag(on("B"), "cell", "tags")), done: (s) => !of(s, "B").includes("cell"), undoneBy: ["tag both images"] },
  "tag both images": { does: tags(withTag([...on("A"), ...on("B")], "cell")), done: (s) => [...of(s, "A"), ...of(s, "A", HIDDEN_TAGS)].includes("cell") && [...of(s, "B"), ...of(s, "B", HIDDEN_TAGS)].includes("cell"),
    undoneBy: ["untag an image", "untag an image, in the study", "rename a tag", "take a tag off every image", "make a tag a hidden tag"] },
  "tag a folder": { does: (d) => tags(withTag([{ kind: "folder", id: d.folder }], "batch-2"))(d), done: (s) => s.index.tags.folders.F.tags.includes("batch-2") && entry(s, "B").tags.includes("batch-2") },
  "rename a tag": { does: tags((t) => renameTag(t, "cell", "nucleus")), done: (s) => ![...of(s, "A"), ...of(s, "B")].includes("cell"), undoneBy: ["tag both images"] },
  "take a tag off every image": { does: tags((t) => removeTag(t, "cell")), done: (s) => ![...of(s, "A"), ...of(s, "B"), ...of(s, "B", HIDDEN_TAGS)].includes("cell"), undoneBy: ["tag both images"] },
  "make a tag a hidden tag": { does: tags((t) => setKind(t, "cell", HIDDEN_TAGS)), done: (s) => !of(s, "B").includes("cell") && !entry(s, "B").tags.includes("cell"), undoneBy: ["tag both images"] },
  "hide an image": { does: tags(hid(["B"], true)), done: (s) => s.index.tags.images.B?.hidden === true && entry(s, "B").hidden === true },
  "describe an image": { does: tags(describedAs("A", "mine"), saw), done: (s) => of(s, "A", "description") === "mine", refusedAfter: ["describe it otherwise"] },
  "describe it otherwise": { does: tags(describedAs("A", "theirs"), saw), done: (s) => of(s, "A", "description") === "theirs", refusedAfter: ["describe an image"] },
  "ask for a model": { does: (d) => d.sr.writeRequested({ ...d.place, onEdited: ONE, ids: ["B"] }), done: (s) => entry(s, "B").requested === true },
  "take a request back": { does: (d) => d.sr.writeRequested({ ...d.place, onEdited: ONE, ids: ["A"], on: false }), done: (s) => !("requested" in entry(s, "A")) },
  "add a folder": { does: (d) => d.sr.setFolders({ ...d.place, onEdited: ONE, add: ["H"] }), done: (s) => s.study.folders.includes("H") },
  "take a folder out": { does: (d) => d.sr.setFolders({ ...d.place, onEdited: ONE, drop: ["G"] }), done: (s) => !s.study.folders.includes("G") },
  "lock a model": { does: (d) => d.sr.writeMarks({ ...d.place, onEdited: ONE, changes: [{ sha: "A", kind: "locked", mark: { file: "MA", by: BY } }] }), done: (s) => s.study.marks.A?.locked.file === "MA" },
  "unlock a model": { does: (d) => d.sr.writeMarks({ ...d.place, onEdited: ONE, changes: [{ sha: "B", kind: "locked", mark: null }] }), done: (s) => !s.study.marks?.B?.locked },
  "move the stage": { does: (d) => d.sr.setStudy({ ...d.place, changes: { stage: "Review" }, onEdited: refuse({ stage: d.seen.stage }) }), done: (s) => s.study.stage === "Review", refusedAfter: ["move the stage elsewhere"] },
  "move the stage elsewhere": { does: (d) => d.sr.setStudy({ ...d.place, changes: { stage: "Analyze" }, onEdited: refuse({ stage: d.seen.stage }) }), done: (s) => s.study.stage === "Analyze", refusedAfter: ["move the stage"] },
  "name the study": { does: (d) => d.sr.setStudy({ ...d.place, changes: { title: "Mine" }, onEdited: refuse({ title: d.seen.title }, { writeFirst: true }) }), done: (s) => s.study.title === "Mine", refusedAfter: ["name it otherwise"] },
  "name it otherwise": { does: (d) => d.sr.setStudy({ ...d.place, changes: { title: "Theirs" }, onEdited: refuse({ title: d.seen.title }, { writeFirst: true }) }), done: (s) => s.study.title === "Theirs", refusedAfter: ["name the study"] },
  "mark an area": { does: areas(() => ia0.withArea("damaged", TRI, BY, "t1")), done: (s) => outlines(s, "damaged").includes(JSON.stringify(TRI)) },
  "mark another area": { does: areas(() => ia0.withArea("interest", BIG, BY, "t2")), done: (s) => outlines(s, "interest").includes(JSON.stringify(BIG)) },
  // what is taken off is what the person saw, so a device that saw more takes more off
  "clear the areas seen": { does: areas((d) => ia0.without("damaged", d.areas.damaged.map((a) => a.outline))), done: (s) => !outlines(s, "damaged").includes(JSON.stringify(SQ)), bySight: ["mark an area"] },
};
const ia0 = await import("../web/storage/image_areas.js");
const outlines = (s, kind) => s.areas[kind].map((a) => JSON.stringify(a.outline));
const files = (st) => JSON.parse(JSON.stringify({ study: parsed(st, "rauntruth-study.json"), index: parsed(st, "RaunTruth-images.json"), areas: parsed(st, "a_areas.json") }).replace(/~\d+/g, ""));
const kindOf = async (p) => (await p.answer()).peek().kind;

// the files after first, then second by a device that read the study before first was saved, or after it
async function met(first, second, stale, refusing) {
  const st = study(refusing), one = await device(st, 0), two = await device(st, 1);
  const kinds = [await kindOf(CHANGES[first].does(one))];
  if (!stale) await two.read();
  kinds.push(await kindOf(CHANGES[second].does(two)));
  return { kinds, files: files(st) };
}

// the files the page read before its first write of a change, on a device whose copies are the files' last
async function readFirst(name, refusing) {
  const st = study(refusing), d = await device(st, 0);
  st.reads.length = 0;
  let first = null;
  const replace = st.writer.replace;
  st.writer.replace = (...a) => { first ??= [...st.reads]; return replace(...a); };
  await kindOf(CHANGES[name].does(d));
  return first;
}

const wrong = [], names = Object.keys(CHANGES);
// a store that refuses a stale write is written to at once, whatever the change: the store judges the copy (req/shell/drive/save-policy)
const JUDGED = ["move the stage", "describe an image"];
for (const name of JUDGED) {
  const [plain, judged] = [await readFirst(name, false), await readFirst(name, true)];
  if (!plain?.length) wrong.push(`${name}: on a store that writes over anything, written with nothing read first`);
  if (judged?.length !== 0) wrong.push(`${name}: on a store that refuses a stale write, read first: ${judged}`);
}
let pairs = 0;
for (const refusing of [false, true]) for (const first of names) for (const second of names) {
  pairs++;
  const [stale, fresh] = [await met(first, second, true, refusing), await met(first, second, false, refusing)], said = `${refusing ? "refusing a stale write: " : ""}${first}, then ${second}`;
  if (fresh.kinds.some((k) => k !== "ok")) wrong.push(`${said}: refused with nothing out of date: ${fresh.kinds}`);
  const refused = CHANGES[second].refusedAfter?.includes(first);
  if (String(stale.kinds) !== (refused ? "ok,changed" : "ok,ok")) wrong.push(`${said}: ${stale.kinds}`);
  if (refused) { if (!CHANGES[first].done(stale.files)) wrong.push(`${said}: refused, and the first is lost all the same`); continue; }
  if (!CHANGES[second].bySight?.includes(first) && JSON.stringify(stale.files) !== JSON.stringify(fresh.files)) wrong.push(`${said}: the device's old copy shows in the file: ${JSON.stringify(stale.files)} and not ${JSON.stringify(fresh.files)}`);
  if (!CHANGES[second].done(stale.files)) wrong.push(`${said}: the second is not in the file`);
  if (!CHANGES[first].undoneBy?.includes(second) && !CHANGES[first].done(stale.files)) wrong.push(`${said}: the first is lost`);
}

// three devices, each change made by one of them in turn: after each, the files are those a device that always reads afresh would leave
const seeded = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let steps = 0;
for (const seed of process.argv.slice(2).map(Number)) {
  const roll = seeded(seed), pick = (list) => list[Math.floor(roll() * list.length)], st = study(), ref = study(), three = await Promise.all([0, 1, 2].map((n) => device(st, n))), sure = await device(ref, 3), told = [];
  for (let k = 0; k < 20; k++) {
    const who = Math.floor(roll() * 3), name = pick(names), again = roll() < 0.3;
    told.push(`${who + 1}${again ? " reads," : ""} ${name}`); steps++;
    if (again || CHANGES[name].bySight) await three[who].read();
    const kind = await kindOf(CHANGES[name].does(three[who]));
    if (kind === "changed") { await three[who].read(); continue; }
    await sure.read(); await kindOf(CHANGES[name].does(sure));
    if (kind !== "ok" || JSON.stringify(files(st)) !== JSON.stringify(files(ref))) { wrong.push(`seed ${seed}, ${kind}: ${told.join("; ")}: ${JSON.stringify(files(st))} and not ${JSON.stringify(files(ref))}`); break; }
  }
}
console.log(JSON.stringify({ pairs, changes: names.length, steps, wrong }));
