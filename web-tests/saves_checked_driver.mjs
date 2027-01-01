// What each kind of save asks of Google Drive, and what it does where someone else saved the file at the same moment, through the page's
// own storage layer under Node on the Drive fake; one JSON object for test_saves_checked.py to judge.
//   node web-tests/saves_checked_driver.mjs
// How it works: no browser. The Drive fake under Node takes Node's fetch before the page's storage layer is imported. Another device's save
// is a file rewritten behind the layer: before the save, or, where the save reads first, just before the write goes out.
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { foldersOn } from "./world.mjs";
import { refuse, reapply, rebuild } from "../web/formats/save_policy.js";
import { fromFile } from "../web/models/model_file.js";
import { withTag, describedAs, retagged } from "../web/formats/tag_edits.js";

const OWNER = "owner@acme.example", ONE = reapply("the case changes one thing"), AT = new Date("2026-12-30T10:00:00Z");
const { drive, signIn } = driveUnderNode({ apiKey: "stand-in-key" });
const { systems } = await import("../web/storage/systems.js"), store = systems.store(systems.all[0]), sr = await import("../web/storage/study_root.js"), ia = await import("../web/storage/image_areas.js"), tf = await import("../web/models/truth_folders.js");
const token = signIn.signedIn({ email: OWNER }).token;
const account = { signedIn: () => true, email: () => OWNER, writes: () => true, token: () => token, refused() {}, forRead: async () => token };
store.use(account);
store.device({ offline: () => false, keeps: () => false });
const on = foldersOn(drive), writer = store.writer(account);
console.info = () => {};

// a write held until behind() has been done: another device's save landing between a save's own read and its write
let behind = null;
const send = globalThis.fetch;
globalThis.fetch = async (url, o) => { if (behind && String(url?.url ?? url).includes("/upload/")) { const f = behind; behind = null; f(); } return send(url, o); };

// a model file with these acts in its edit history, told apart by a word of its own; the edit history is the app's, inside the model, apart from Drive's past versions of the file
const modelOf = (by, acts = []) => ({ format: "rauntruth-model/2", study: "acme/1", image: { name: "a.tif" }, model: { by }, history: acts, snapshots: {} });
let n = 0;
/** A study of one folder with one image, as Study Setup leaves it, read by this visit */
async function studied() {
  const F = on.folder(`Data ${++n}`, { bySite: true }).public().writableBy(OWNER), top = on.folder(`Root ${n}`, { bySite: true }).public().writableBy(OWNER);
  const holds = (at, name, doc) => at.holds({ name, mimeType: "application/json", bytes: Buffer.from(JSON.stringify(doc)) }, { bySite: true });
  const index = holds(top, "RaunTruth-images.json", { format: "rauntruth-images/1", folders: [{ id: F.id, name: "Data" }], next: 2, images: [{ id: "A", name: "a.tif", folder: F.id, path: ["Data"], size: 1, sha: "A", modified: null, n: 1, tags: [] }], tags: { images: {}, folders: {} } });
  const settings = holds(top, "rauntruth-study.json", { format: "rauntruth-study/3", stage: "Develop", title: "old", folders: [F.id], index_file: index.id });
  const areas = holds(F, "a_areas.json", { format: "rauntruth-areas/1", damaged: [], interest: [] });
  const model = holds(F, "a_model.json", modelOf("first"));
  const reader = sr.studyPlace(store, () => ({ root: `https://drive.google.com/drive/folders/${top.id}` })).reader, place = { reader, writer, root: top.id };
  const seen = await sr.read(reader, top.id, { fresh: true }).orThrow();
  const where = { reader, writer, folder: F.id, image: { name: "a.tif" }, names: ["a.tif"] };
  await ia.readAreas(where);
  const tag = (edit, onEdited = ONE) => sr.writeStudyData({ ...place, by: OWNER, at: AT, onEdited, tags: edit, index: (now, look, was) => ({ folders: was.index.folders, images: retagged(was.index.images, was.tags, now, () => []), hide: look.hide }) });
  const holdsNow = (f) => { const { made_from, ...doc } = JSON.parse(f.bytes); return doc; };
  // the file as another device leaves it, its own change made to what it held
  const theirs = (f, change) => { const doc = holdsNow(f); change(doc); on.rewriteFile(f, JSON.stringify(doc)); };
  return { F, top, index, settings, areas, model, reader, place, where, seen, tag, holdsNow, theirs };
}
// a batch request is told as one, and the calls it carried after it
const said = (c) => c.kind === "batch" ? "batch" : `${c.method === "GET" || !c.method ? "read" : "write"} ${/\/revisions\//.test(c.url) ? "revision" : /\/revisions/.test(c.url) ? "revisions" : c.kind}`;
/** What a save asked of Drive, and its outcome */
const asked = async (p) => { const from = drive.calls.length, o = (await p().answer()).peek(); return { kind: o.kind, calls: drive.calls.slice(from).map(said) }; };
const out = {};

// ---------- write first ----------
{
  const s = await studied();
  await asked(() => s.tag(withTag([{ kind: "image", id: "A" }], "one"))); // the visit's first save also asks who made the files
  out.tag = await asked(() => s.tag(withTag([{ kind: "image", id: "A" }], "two")));
  out.lock = await asked(() => sr.writeMarks({ ...s.place, onEdited: ONE, changes: [{ sha: "A", kind: "locked", mark: { file: "M", by: OWNER } }] }));
  out.area = await asked(() => ia.saveAreas({ ...s.where, onEdited: ONE, change: ia.withArea("damaged", [[1, 1], [9, 1], [5, 8]], OWNER, "t") }));
  // its details changed elsewhere: the version moved, and nothing was saved
  s.index.props.moved = "yes";
  out.falseAlarm = await asked(() => s.tag(withTag([{ kind: "image", id: "A" }], "three")));
  s.theirs(s.index, (d) => { d.tags.folders[s.F.id] = { tags: ["theirs"] }; });
  out.clash = { ...await asked(() => s.tag(withTag([{ kind: "image", id: "A" }], "four"))), image: s.holdsNow(s.index).tags.images.A.tags, folder: s.holdsNow(s.index).tags.folders[s.F.id]?.tags };
}
// ---------- read first, checked after ----------
{
  const s = await studied(), describe = (to) => s.tag(describedAs("A", to), refuse({ A: { description: "" } }));
  behind = () => s.theirs(s.index, (d) => { d.tags.images.A = { description: "theirs" }; });
  out.described = { ...await asked(() => describe("mine")), now: s.holdsNow(s.index).tags.images.A.description };
}
{
  const s = await studied();
  behind = () => s.theirs(s.settings, (d) => { d.stage = "Analyze"; });
  out.staged = { ...await asked(() => sr.setStudy({ ...s.place, changes: { stage: "Review" }, onEdited: refuse({ stage: "Develop" }) })), now: s.holdsNow(s.settings).stage };
}
// ---------- one of the study's settings: written first, over what the person saw alone ----------
{
  const set = (s, changes, seen) => () => sr.setStudy({ ...s.place, changes, onEdited: refuse(seen, { writeFirst: true }) }), now = (s) => s.holdsNow(s.settings);
  const settled = async () => { const s = await studied(); await asked(set(s, { show_article: true }, { show_article: undefined })); return s; };
  let s = await settled();
  out.titled = { ...await asked(set(s, { title: "mine" }, { title: "old" })), now: now(s).title };
  // another setting changed elsewhere at that moment
  s = await settled(); behind = () => s.theirs(s.settings, (d) => { d.description = "theirs"; });
  out.apart = { ...await asked(set(s, { title: "mine" }, { title: "old" })), now: [now(s).title, now(s).description] };
  // the same one
  s = await settled(); behind = () => s.theirs(s.settings, (d) => { d.title = "theirs"; });
  out.same = { ...await asked(set(s, { title: "mine" }, { title: "old" })), now: now(s).title };
  // two things in one list, which is saved whole
  const list = (a, b) => [{ name: "DAPI", color: a }, { name: "GFP", color: b }];
  s = await settled(); await asked(set(s, { channels: list("#0000ff", "#00ff00") }, { channels: undefined }));
  behind = () => s.theirs(s.settings, (d) => { d.channels = list("#0000ff", "#ffffff"); });
  out.listed = { ...await asked(set(s, { channels: list("#ff0000", "#00ff00") }, { channels: list("#0000ff", "#00ff00") })), now: now(s).channels.map((c) => c.color) };
  // the person saw what this visit's copy does not hold yet
  s = await settled(); s.theirs(s.settings, (d) => { d.title = "newer"; });
  out.behind = { ...await asked(set(s, { title: "mine" }, { title: "newer" })), now: now(s).title };
}
// ---------- a model: read, then written, the last one in the file ----------
{
  const s = await studied(), doc = fromFile(modelOf("mine", [{ session: "s-mine", by: "ada@acme.example", at: "2026-12-30T09:00:00Z" }, { do: "mark", by: "mine" }]));
  const save = (loaded) => tf.saveModel({ reader: s.reader, writer, folder: s.F.id, image: { name: "a.tif" }, names: ["a.tif"], doc, known: tf.historyKey(loaded) });
  const from = () => drive.calls.length, since = (k) => drive.calls.slice(k).map(said);
  let k = from(), r = await save(fromFile(modelOf("first")));
  out.model = { alone: { calls: since(k), said: Object.keys(r).sort() }, sent: JSON.parse(s.model.bytes) };
  behind = () => on.rewriteFile(s.model, JSON.stringify(modelOf("theirs", [{ session: "s-theirs", by: "bo@acme.example", at: "2026-12-30T09:30:00Z" }, { do: "mark", by: "theirs" }])));
  k = from(); r = await save(doc);
  out.model.crossed = { calls: since(k), said: Object.keys(r).sort() };
  out.model.file = JSON.parse(s.model.bytes);
}
// ---------- a file made anew each time ----------
{
  const s = await studied(), entry = async () => (await store.all(s.F.id, { fresh: true }).orThrow()).find((f) => f.id === s.model.id);
  const put = async (since) => (await writer.replace(s.model.id, new Blob(["{}"]), { onEdited: rebuild("the folder's images"), since }).orThrow()).between;
  out.rebuilt = [await put(await entry())];
  behind = () => on.rewriteFile(s.model, "{\"theirs\":1}");
  out.rebuilt.push(await put(await store.fresh.all(s.F.id).orThrow().then((l) => l.find((f) => f.id === s.model.id))));
}
console.log(JSON.stringify(out));
