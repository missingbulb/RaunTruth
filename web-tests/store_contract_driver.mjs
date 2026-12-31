// req/shell/drive/outcomes, req/checks/store-matrix: every operation of the storage layer played under Node against every
// change of the store matrix (store_matrix.json) on the Drive fake (fakes/google_drive_under_node.mjs): a world of its
// own for each pair, the change made behind the layer, the operation asked through the layer or its writer, and the
// outcome it answers set beside the one Table 1 names for the first thing the operation holds. A change the layer absorbs
// answers ok, a run-out token after one refusal and one more request. The sign-in is a stand-in behaving as the page's
// does: told its token was refused, it waits and gives a fresh one.
//   node web-tests/store_contract_driver.mjs KIND   for the storage system of that kind, prints
//     `store-contract: {systems: every kind the site has, played: [{op, change, held, expected, got, as}], table}`,
//     as: "met", "not met", or why the pair was not played; table: Table 1 as this side reads it, for the census's reading
// How it works: no browser. The Drive fake under Node (fakes/google_drive_under_node.mjs) takes Node's fetch before
// the page's storage layer is imported; for every operation and every change of store_matrix.json a world of its own is
// drawn, the change made behind the layer, and the outcome it answers set beside Table 1's (instruments/store_cells.mjs's
// met). The census reads the table this prints.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { dropboxUnderNode } from "./fakes/dropbox_under_node.mjs";
import { foldersOn } from "./world.mjs";
import { MATRIX, met } from "./instruments/store_cells.mjs";
import { override } from "../web/formats/save_policy.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OWNER = "owner@acme.example", OTHER = "other@acme.example", HOLDER = "holder@acme.example";
// how long an operation may take to answer, in ms: one that has not by then never ends
const ANSWERS_WITHIN = 2000;

// the browser's storage, where the store keeps the wait a throttled request begins, and the connection of a system that has its own; and
// the window's events, by which a page hears what another tab keeps there
const kept = new Map(), events = new EventTarget();
globalThis.localStorage = /** @type {Storage} */ (/** @type {unknown} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }));
globalThis.addEventListener = (...a) => events.addEventListener(...a);
globalThis.removeEventListener = (...a) => events.removeEventListener(...a);

// each storage system's fake, which takes Node's fetch: the files (drive), what a test's sign-in of it is (signIn), the id the page holds a
// folder by (idOf), and its own connection, where it has one, asked for anew as a person's click would (connects, disconnects)
const CONNECTION = "rauntruth-dropbox-connection";
const FAKES = {
  drive: () => ({ ...driveUnderNode({ apiKey: "stand-in-key" }), idOf: (f) => f.id }),
  dropbox() {
    const drive = dropboxUnderNode();
    drive.account = { email: HOLDER, name: "Holder" }; drive.retryAfter = 300;
    const connects = (value) => { if (value) kept.set(CONNECTION, value); else kept.delete(CONNECTION); events.dispatchEvent(Object.assign(new Event("storage"), { key: CONNECTION })); };
    return { drive, idOf: (f) => (f.parent ? f.id : drive.linkOf(f).replace("&dl=0", "")), disconnects: () => connects(null),
      signIn: { revokeAll: () => drive.revokeAll(), signedIn({ email }) { const { access_token: token } = drive.issue({ email }); connects(JSON.stringify({ token, until: Date.now() + 1e7, user: { email, name: email } })); return { token }; } } };
  },
};
const [kind] = process.argv.slice(2);
if (!FAKES[kind]) throw new Error(`no fake to play the storage system "${kind}" on: ${Object.keys(FAKES)} have one`);
const { drive, signIn, idOf, disconnects = () => {} } = FAKES[kind]();
const { systems } = await import(pathToFileURL(path.join(REPO, "web", "storage", "systems.js")).href);
const store = systems.store(systems.all.find((s) => s.kind === kind));
const on = foldersOn(drive);

// the sign-in, as the page's: signed in as the owner until signed out elsewhere; a token Google refused is renewed, after a
// wait, the next time one is asked for
const account = (() => {
  let token = null, out = false, stale = false;
  return {
    signedIn: () => !out, email: () => (out ? null : OWNER), writes: () => true, token: () => (out ? null : token),
    refused() { stale = true; },
    async forRead() {
      if (out) return null;
      if (stale) { await Promise.resolve(); token = signIn.signedIn({ email: OWNER }).token; stale = false; }
      return token;
    },
    again() { out = false; stale = false; token = signIn.signedIn({ email: OWNER }).token; },
    signedOutElsewhere() { out = true; signIn.revokeAll(); disconnects(); },
  };
})();
account.again();
store.use(account);
// a connection run out is asked for again, which the person's click then does
systems.all.find((s) => s.kind === kind).connection?.wanted((wanted) => { if (wanted) queueMicrotask(() => account.again()); });
let offline = false;
store.device({ offline: () => offline, keeps: () => false });
const writer = store.writer(account);

// A world for one pair: a folder the site made, shared by its link and written by the owner, holding a document and an image the site made
let worlds = 0;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==", "base64");
function drawn() {
  const folder = on.folder(`Contract ${++worlds}`, { bySite: true }).public().writableBy(OWNER);
  const doc = folder.holds({ name: "doc.json", mimeType: "application/json", bytes: Buffer.from('{"a":1}') }, { bySite: true });
  const image = folder.holds({ name: "scan.png", bytes: PNG }, { bySite: true });
  return { folder: { ...folder, id: idOf(folder.record) }, doc, image, rev: doc.rev ?? "1" };
}
const blob = () => new Blob(['{"a":2}'], { type: "application/json" });

// Each operation: what it is asked of in a world (its target, the item a change happens to), and the asking
const OPERATIONS = {
  file: { of: (w) => w.doc, ask: (w) => store.file(w.doc.id, "doc.json") },
  guess: { of: (w) => w.doc, ask: (w) => store.guess(w.doc.id, "doc.json") },
  guessed: { of: (w) => w.doc, ask: (w) => store.guessed(w.doc.id, "doc.json") },
  head: { of: (w) => w.image, ask: (w) => store.head(w.image.id, 8) },
  checksum: { of: (w) => w.doc, ask: (w) => store.checksum(w.doc.id) },
  revisions: { of: (w) => w.doc, ask: (w) => store.revisions(w.doc.id) },
  revision: { of: (w) => w.doc, ask: (w) => store.revision(w.doc.id, w.rev) },
  name: { of: (w) => w.doc, ask: (w) => store.name(w.doc.id) },
  parent: { of: (w) => w.doc, ask: (w) => store.parent(w.doc.id) },
  names: { of: (w) => w.doc, ask: (w) => store.names([w.doc.id]) },
  image: { of: (w) => w.image, ask: (w) => store.image(w.image.id, "scan.png") },
  begin: { of: (w) => w.image, ask: (w) => store.begin(w.image.id, "scan.png", []) },
  list: { of: (w) => w.folder.record, ask: (w) => store.list(w.folder.id, ".png") },
  all: { of: (w) => w.folder.record, ask: (w) => store.all(w.folder.id) },
  named: { of: (w) => w.folder.record, ask: (w) => store.named(w.folder.id, ["doc.json"]) },
  namedIn: { of: (w) => w.folder.record, ask: (w) => store.namedIn([{ folder: w.folder.id, names: ["doc.json"] }]) },
  readable: { of: (w) => w.folder.record, ask: (w) => store.readable([w.folder.id]) },
  permissions: { of: (w) => w.folder.record, ask: (w) => store.permissions(w.folder.id) },
  publicly: { of: (w) => w.folder.record, ask: (w) => store.publicly(w.folder.id) },
  canWrite: { of: (w) => w.folder.record, ask: (w) => store.canWrite([w.folder.id]) },
  access: { of: (w) => w.folder.record, ask: (w) => writer.access(w.folder.id) },
  accessOf: { of: (w) => w.folder.record, ask: (w) => writer.accessOf([w.folder.id]) },
  ours: { of: (w) => w.doc, ask: (w) => writer.ours(w.doc.id) },
  create: { of: (w) => w.folder.record, ask: (w) => writer.create(w.folder.id, "new.json", blob()) },
  folder: { of: (w) => w.folder.record, ask: (w) => writer.folder(w.folder.id, "New") },
  replace: { of: (w) => w.doc, ask: (w) => writer.replace(w.doc.id, blob(), { onEdited: override("the contract asks what the store answers") }) },
  share: { of: (w) => w.folder.record, ask: (w) => writer.share(w.folder.id) },
  unshare: { of: (w) => w.folder.record, ask: (w) => writer.unshare(w.folder.id, "anyoneWithLink") },
  trash: { of: (w) => w.doc, ask: (w) => writer.trash(w.doc.id) },
};

// Each change, made behind the layer: to the operation's target, in its world, for a request at that door
const CHANGES = {
  deleted: (item) => on.removeFile(item),
  trashed: (item) => on.trashFile(item),
  renamed: (item) => on.renameFile(item, "renamed " + item.name),
  // a file saved anew elsewhere; a folder given a file there
  edited: (item) => (item.folder ? void on.of(item).holds({ name: "added elsewhere.png", bytes: PNG }) : on.rewriteFile(item, '{"a":3}')),
  // its owner stops sharing it with this account, which then reads nothing of it; for a write, leaves it a view alone
  unshared: (item, w, door) => (door === "read" ? void w.folder.readableBy(OTHER).writableOnlyBy(OTHER) : void w.folder.viewableOnly().writableOnlyBy(OTHER)),
  "token-expired": () => signIn.revokeAll(),
  "signed-out": () => account.signedOutElsewhere(),
  offline: () => { offline = true; Object.defineProperty(navigator, "onLine", { value: false, configurable: true }); },
  throttled: () => { drive.outage = "throttled"; },
};
const restored = () => {
  kept.clear();
  offline = false; drive.outage = null;
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  account.again(); store.unbegin();
};

async function played(op, change) {
  const operation = MATRIX.operations[op], held = operation.holds[0];
  // what this system answers otherwise than Table 1 says of Drive
  const system = MATRIX.systems[kind], other = system?.answers.find((a) => a.change === change && a.operations.includes(op));
  const expected = other?.now ?? met(held, change, operation), row = { op, change, held, expected };
  if (expected === "n/a") return { ...row, as: "cannot happen" };
  if (expected === "silent") { const cell = MATRIX.cells[held][change]; return { ...row, as: `silent ${(cell.silent ?? cell[operation.door]?.silent)}` }; }
  const how = OPERATIONS[op];
  if (!how || !CHANGES[change]) return { ...row, got: `the driver does not know how to ${how ? "make this change" : "ask this operation"}`, as: "not met" };
  restored();
  const world = drawn();
  // only its owner changes whom a Dropbox link lets in
  if (kind === "dropbox" && ["share", "unshare"].includes(op)) world.folder.record.owner = OWNER;
  const from = drive.calls.length;
  CHANGES[change](how.of(world), world, operation.door);
  let o;
  try {
    o = (await Promise.race([how.ask(world).answer(), new Promise((_, no) => setTimeout(() => no(new Error("no answer")), ANSWERS_WITHIN))])).peek(); // bounds a hang: one that never answers is a pair not met
  } catch (e) { return { ...row, got: `threw: ${e?.message ?? e}`, as: "not met" }; }
  const calls = drive.calls.slice(from).filter((c) => !c.batched), refusals = calls.filter((c) => c.status === 401).length;
  const why = "why" in o ? `(${o.why})` : "";
  if (expected === "absorbed") {
    // a token that ran out is refused once, and the request sent once more; nothing else the layer absorbs is refused at all
    const retried = change === "token-expired" && calls.some((c) => c.token) ? 1 : 0;
    const met_ = o.kind === "ok" && refusals === retried && (!retried || calls.at(-1)?.status < 300);
    return { ...row, got: `${o.kind}${why}, ${refusals} refused`, as: met_ ? "met" : "not met" };
  }
  // the reason too, where the change has one of its own and the outcome carries one
  const reason = why && MATRIX.changes[change].why ? `(${MATRIX.changes[change].why})` : why;
  // a download Drive throttles begins the store's wait itself (req/shell/drive/throttle)
  const waits = o.kind === "unknown" && o.why === "throttled" ? store.wait.on() : true;
  return { ...row, expected: expected + (o.kind === expected ? reason : ""), got: o.kind + why + (waits ? "" : ", no wait begun"), as: o.kind === expected && why === reason && waits ? "met" : "not met" };
}

// each kind of operation Table 1 reads apart, by its door and the marks that pick another cell than the door's
const READINGS = { read: { door: "read" }, download: { door: "read", downloads: true }, write: { door: "write" }, each: { door: "read", each: true },
  gates: { door: "read", gates: true }, made: { door: "write", made: true }, bare: { door: "write", bare: true }, past: { door: "read", past: true },
  ...Object.fromEntries(["refuse", "reapply", "rebuild", "override"].map((policy) => [policy, { door: "write", policy }])) };
const out = [];
for (const op of Object.keys(MATRIX.operations)) for (const change of Object.keys(MATRIX.changes)) out.push(await played(op, change));
const table = {};
for (const held of Object.keys(MATRIX.held)) for (const change of Object.keys(MATRIX.changes))
  for (const [name, op] of Object.entries(READINGS)) table[`${held}/${change}/${name}`] = met(held, change, op);
console.log("store-contract: " + JSON.stringify({ systems: systems.all.map((s) => s.kind), played: out, table }));
process.exit(0);
