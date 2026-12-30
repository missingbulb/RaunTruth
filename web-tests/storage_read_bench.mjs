// req/checks/storage-reads: what the page's storage layer asks of Drive for each of its reads and saves, played under Node
// against the Drive fake (fakes/google_drive_under_node.mjs) on worlds of 1, 10 and 100 of what the scenario reads, each
// measured as drive_log.mjs measures it, and the reads that follow a write of the same scenario counted.
//   node web-tests/storage_read_bench.mjs   prints `storage-reads: {scenario: {size: {requests, kinds, depth, peak, duplicates, reads_after_own_write}}}`
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { foldersOn } from "./world.mjs";
import { measured, readsAfterOwnWrite } from "./instruments/drive_log.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SIZES = [1, 10, 100];
const OWNER = "owner@acme.example";

const { drive, signIn } = driveUnderNode({ apiKey: "stand-in-key" });
const page = (p) => import(pathToFileURL(path.join(REPO, "web", p)).href);
const { systems } = await page("storage/systems.js"), store = systems.store(systems.all[0]);
const sr = await page("storage/study_root.js"), tf = await page("models/truth_folders.js"), dir = await page("shell/study_directory.js");
const { MODEL_FORMAT } = await page("models/model_file.js"), { writeHistory, modelOf } = await page("models/truth_actions.js");

const who = signIn.signedIn({ email: OWNER });
const account = { signedIn: () => true, email: () => OWNER, forRead: async () => who.token, token: () => who.token, refused() {}, writes: () => true };
store.use(account);
const writer = store.writer(account), on = foldersOn(drive);
const link = (id) => `https://drive.google.com/drive/folders/${id}`;
const placeOf = (root) => sr.studyPlace(store, () => ({ root: link(root.id) }));
const folderOf = (n) => {
  const f = on.folder(`Folder of ${n}`).public().writableBy(OWNER);
  for (let i = 1; i <= n; i++) f.holds({ name: `image ${i}.png`, bytes: Buffer.from(`image ${i}`) });
  return f;
};
// a model as the page holds one, made by the owner
const doc = { format: MODEL_FORMAT, history: await writeHistory([{ type: "base", at: "2026-12-01T10:00:00.000Z", by: OWNER, model: modelOf({}) }]) };
const names = (n) => Array.from({ length: n }, (_, i) => `image ${i + 1}.png`);

// each scenario: (n) => the run to measure, its world set up beforehand, a world of its own at each size
export const SCENARIOS = {
  "the study's opening read": (n) => {
    const root = on.folder(`Root of ${n}`).public().holdsDataFolders(n, { images: 2 });
    return () => placeOf(root).settings({ previews: true, summaries: true });
  },
  "a folder listing with pictures": (n) => { const f = folderOf(n); return () => store.all(f.id, { pictures: true }); },
  "names of folders": (n) => { const fs = Array.from({ length: n }, (_, k) => on.folder(`Named ${n}.${k}`).public()); return () => store.names(fs.map((f) => f.id)); },
  "write permission of folders": (n) => {
    const fs = Array.from({ length: n }, (_, k) => on.folder(`Writable ${n}.${k}`).public().writableBy(OWNER));
    return () => store.canWrite(fs.map((f) => f.id));
  },
  "a model save": (n) => {
    const f = folderOf(n), reader = placeOf(on.folder(`Model root ${n}`).public()).reader;
    return () => tf.saveModel({ reader, writer, folder: f.id, image: { name: "image 1.png" }, names: names(n), doc });
  },
  "a model saved, then saved again in the visit": (n) => {
    const f = folderOf(n), reader = placeOf(on.folder(`Model root again ${n}`).public()).reader, image = { name: "image 1.png" };
    return async () => {
      const first = await tf.saveModel({ reader, writer, folder: f.id, image, names: names(n), doc });
      return tf.saveModel({ reader, writer, folder: f.id, image, names: names(n), doc, known: first.key });
    };
  },
  "the Study Directory's read of every root": (n) => {
    const studies = Array.from({ length: n }, (_, k) => ({ id: `study${n}.${k}`, root: on.folder(`Listed root ${n}.${k}`).public().saysStudy({ title: `Study ${k}`, stage: "Develop" }).id }));
    return async () => {
      const answers = await store.namedIn(studies.map((s) => dir.listing(s.root))).orThrow();
      return dir.refreshed({ remote: store, studies, answers: answers.named, copy: {}, signedIn: true });
    };
  },
};

export async function bench() {
  const out = {};
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    out[name] = {};
    for (const n of SIZES) {
      const run = await scenario(n), { calls, ...m } = await measured(drive, run);
      out[name][n] = { ...m, reads_after_own_write: readsAfterOwnWrite(drive, calls).length };
    }
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("storage-reads: " + JSON.stringify(await bench()));
  process.exit(0);
}
