// req/shell/report/drive-log: every request the page's own Drive code (web/storage/drive.js) makes, run under Node against
// the Drive fake, told to the log as what it did and to which item, by the item's id and, where Drive's answers have named
// it, its name; one told for each request, and none asked of Drive for the telling.
// The settings file's requests are the page's sign-in's, tested in a browser (log_view_driver.mjs).
// Exits 1 on a failed check.
//   node web-tests/drive_touches_driver.mjs
// How it works: no browser. The Drive fake under Node (fakes/google_drive_under_node.mjs) takes Node's fetch and
// the deploy's Google key, and only then are the page's Drive modules imported, as they read the key when they load.
// The test calls that code itself and reads what Drive was asked from the fake's own record of its calls.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { foldersOn } from "./world.mjs";
import { check } from "./checks.mjs";

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const OWNER = "owner@acme.example";
const { drive, signIn } = driveUnderNode({ apiKey: "stand-in-key" });
const { remote } = await import(pathToFileURL(path.join(WEB, "storage", "drive.js")).href);
const { STORE_CODES } = await import(pathToFileURL(path.join(WEB, "base", "log_codes.js")).href);

/** @type {{ code: string, v: any }[]} */
const told = [];
remote.tells((kind, v) => told.push({ code: STORE_CODES[kind], v }));

const token = signIn.signedIn({ email: OWNER }).token;
const account = { signedIn: () => true, email: () => OWNER, writes: () => true, token: () => token, forRead: async () => token };
remote.use(account);
const writer = remote.writer(account);

const folders = foldersOn(drive), bytes = Buffer.from('{"a":1}');
const folder = folders.folder("Acme study", { bySite: true }).public().writableBy(OWNER);
const doc = folder.holds({ name: "doc.json", mimeType: "application/json", bytes }, { bySite: true });
const blob = () => new Blob(['{"a":2}'], { type: "application/json" });

// what an operation told: each entry, once the page's work on its answers is done, and the requests it made of Drive
/** @param {() => unknown} run */
async function telling(run) {
  const from = told.length, calls = drive.calls.length;
  // an operation's outcome, as the storage layer answers it; a refusal is told as well
  const outcome = /** @type {any} */ (run());
  await outcome.orThrow().catch(() => {});
  await remote.told();
  return { entries: told.slice(from), requests: drive.calls.length - calls };
}
// the entry of code among entries, naming the item by id and, where given, by name
/** @param {{ code: string, v: any }[]} entries @param {string} code @param {string} id @param {string} [name] */
const names = (entries, code, id, name) => entries.some((e) => e.code === code && e.v.includes(id) && (!name || e.v.includes(`${name} (`)));

const listed = await telling(() => remote.list(folder.id, ".json"));
check(names(listed.entries, "store.list", folder.id), "a folder's listing is told by the folder", listed.entries);
check(listed.entries.length === listed.requests, "one entry for each request, and no request for the telling", listed);

const read = await telling(() => remote.file(doc.id, "doc.json"));
check(names(read.entries, "store.read", doc.id, "doc.json"), "a file read is told by the file, named as the listing named it", read.entries);
check(read.entries.length === read.requests, "one entry for each request of a read", read);

const details = await telling(() => remote.name(doc.id));
check(names(details.entries, "store.details", doc.id, "doc.json"), "a look at a file's details is told by the file", details.entries);

const sharing = await telling(() => remote.permissions(folder.id));
check(names(sharing.entries, "store.sharing", folder.id), "a look at who can see an item is told by the item", sharing.entries);

const batched = await telling(() => remote.batched([`files?${remote.namedQuery(folder.id, ["doc.json"])}`, `files/${doc.id}?fields=name`]));
check(batched.entries.length === 1 && batched.entries[0].code === "store.batch" && batched.entries[0].v.length === 2
  && batched.entries[0].v[0].startsWith("list ") && batched.entries[0].v[0].includes(folder.id) && batched.entries[0].v[1] === `details doc.json (${doc.id})`,
  "a batch request is told once, with each item it asked about and what it asked", batched.entries);
const refused = await telling(() => remote.batched([`files/${doc.id}?fields=name`, "files/nobodyHoldsThisId1234?fields=name"]));
check(!/answered/.test(refused.entries[0].v[0]) && /nobodyHoldsThisId1234, Drive answered 404$/.test(refused.entries[0].v[1]), "an item of a batch Drive refused is told with Drive's answer", refused.entries);

const created = await telling(() => writer.create(folder.id, "new.json", blob()));
const made = drive.calls.at(-1);
check(created.entries.some((e) => e.code === "store.create" && e.v.includes("new.json (") && /[\w-]{10,}/.test(e.v)), "a new file is told by its name and the id Drive gave it", created.entries);
check(created.entries.length === created.requests, "one entry for the new file's request", { created, made: made?.kind });

const madeFolder = await telling(() => writer.folder(folder.id, "New"));
check(madeFolder.entries.some((e) => e.code === "store.create" && e.v.includes("New (")), "a new folder is told by its name", madeFolder.entries);

const replaced = await telling(() => writer.replace(doc.id, blob()));
check(names(replaced.entries, "store.write", doc.id, "doc.json"), "a file's contents written anew are told by the file", replaced.entries);

const marked = await telling(() => writer.mark(doc.id, { seen: "yes" }));
check(names(marked.entries, "store.mark", doc.id, "doc.json"), "a file's properties set are told by the file", marked.entries);

const shared = await telling(() => writer.share(folder.id));
check(names(shared.entries, "store.share", folder.id), "an item shared is told by the item", shared.entries);

const unshared = await telling(() => writer.unshare(folder.id, "anyoneWithLink"));
check(names(unshared.entries, "store.unshare", folder.id), "an item's sharing taken off is told by the item", unshared.entries);

const trashed = await telling(() => writer.trash(doc.id));
check(names(trashed.entries, "store.trash", doc.id, "doc.json"), "a file to the bin is told by the file", trashed.entries);

const missing = await telling(() => remote.name("nobodyHoldsThisId1234"));
check(missing.entries.some((e) => e.code === "store.details" && e.v.includes("nobodyHoldsThisId1234") && /404/.test(e.v)),
  "a request Drive refused is told with Drive's answer", missing.entries);

check(told.every((e) => (Array.isArray(e.v) ? e.v.every((/** @type {string} */ x) => x.length <= 100) : e.v.length <= 80)), "no entry longer than the log keeps, so none loses its id", told.filter((e) => e.v.length > 80));

process.exit(0);
