// req/shell/study/reads under Node, with no browser: a study of 20 data folders, each naming its previews file and model
// summary, is read as Study Setup opens it, with every Drive answer held and released a round at a time. Once its settings
// file is in, every file it names is asked for, the index file first, but never more than six in flight at once.
// Exits 1 on a failed check.
//   node web-tests/opening_read_driver.mjs
// How it works: no browser. The Drive fake under Node (fakes/google_drive_under_node.mjs) takes Node's fetch before
// the page's storage modules are imported; instruments/drive_log.mjs's measured() holds every answer and releases them a
// round at a time, so how many were in flight at once and which were asked are exact counts, never timings.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { foldersOn } from "./world.mjs";
import { measured } from "./instruments/drive_log.mjs";
import { check } from "./checks.mjs";

const FOLDERS = 20, AT_ONCE = 6;
const OWNER = "owner@acme.example";
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { drive, signIn } = driveUnderNode({ apiKey: "stand-in-key" });
const page = (p) => import(pathToFileURL(path.join(REPO, "web", p)).href);
const { systems } = await page("storage/systems.js"), store = systems.store(systems.all[0]);
const sr = await page("storage/study_root.js");

const who = signIn.signedIn({ email: OWNER });
store.use({ signedIn: () => true, email: () => OWNER, forRead: async () => who.token, token: () => who.token, refused() {}, writes: () => true });
const root = foldersOn(drive).folder("Study root").public().holdsDataFolders(FOLDERS, { images: 1 }), said = root.study();
const place = sr.studyPlace(store, () => ({ root: `https://drive.google.com/drive/folders/${root.id}` }));

const { calls, peak, requests } = await measured(drive, () => place.settings({ previews: true, summaries: true }));
const downloads = calls.filter((c) => c.kind === "download").map((c) => c.id);
const named = [said.index_file, ...Object.values(said.previews), ...Object.values(said.summaries)];
check(peak <= AT_ONCE, `the opening read keeps at most ${AT_ONCE} requests in flight at once`, { peak });
check(named.every((id) => downloads.filter((d) => d === id).length === 1) && requests === 2 + named.length,
  "and still asks for every file the settings file names, each once", { requests, named: named.length, downloads: downloads.length });
check(downloads[1] === said.index_file, "the index file first of them, once the settings file is in", downloads.slice(0, 3));
process.exit(0);
