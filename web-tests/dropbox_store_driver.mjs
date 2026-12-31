// Runs the page's own Dropbox code under Node on the Dropbox fake, for what the store contract's grid does not ask: how an item is found by who
// may only follow a link, a member and an owner, what a second file of one name meets, whose SHA-256 is known, how a wait is kept, and that
// none of it asks Dropbox the same thing twice. Exits 1 on a failed check.
//   node web-tests/dropbox_store_driver.mjs
// How it works: no browser. The fake takes Node's fetch, and the connection is one kept in a stand-in localStorage before the page's modules are
// imported; each case takes a visit of its own, the modules loaded anew (device_copies.mjs), as one of several accounts.
import crypto from "node:crypto";
import { dropboxUnderNode } from "./fakes/dropbox_under_node.mjs";
import { foldersOn } from "./world.mjs";
import "./device_copies.mjs";
import { held } from "./held.mjs";
import { check } from "./checks.mjs";
import { override } from "../web/formats/save_policy.js";

const box = dropboxUnderNode(), on = foldersOn(box);
const [OWNER, EDITOR, READER] = ["owner", "editor", "reader"].map((n) => `${n}@acme.example`);
box.account = { email: OWNER, name: "Owner" };
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };

// what another tab of the device keeps, told to this one
let elsewhere = [];
globalThis.addEventListener = (type, fn) => { if (type === "storage") elsewhere.push(fn); };

const root = on.folder("Acme").public().writableBy(EDITOR), data = root.folder("Data"), deep = data.folder("Deep");
const scan = deep.holds({ name: "scan 1é.png", bytes: Buffer.from("scan one") }), notes = root.holds({ name: "notes.json", bytes: Buffer.from('{"a":1}') });
const link = box.linkOf(root.record), id = link.replace("&dl=0", "");
let visits = 0;
// a visit of the page as email: its Dropbox, and what it asked of it, since asked() was last read
async function visit(email, { keeps = false } = {}) {
  if (!keeps) kept.clear();
  kept.set("rauntruth-dropbox-connection", JSON.stringify({ token: box.issue({ email }).access_token, until: Date.now() + 1e7, user: { email, name: email } }));
  const { systems } = await import(new URL(`../web/storage/systems.js?device=${++visits}`, import.meta.url).href);
  const system = systems.all.find((s) => s.kind === "dropbox"), store = systems.store(system);
  store.device({ offline: () => false, keeps: () => false });
  system.study({ root: link });
  let from = box.calls.length;
  return { system, store, writer: store.writer({ signedIn: () => true, forRead: async () => null, writes: () => true, token: () => null }),
    asked() { const all = box.calls.slice(from); from = box.calls.length; return all.map((c) => c.route); } };
}
const text = (f) => new TextDecoder().decode(f.bytes);
const json = (o) => new Blob([JSON.stringify(o)], { type: "application/json" });

{
  const { system } = await visit(OWNER);
  const same = [link, link.replace("&dl=0", "&st=abc&dl=1"), link.replace("www.", "")].map((l) => system.parse(l)?.id);
  check(same.every((s) => s === id) && system.parse(link).kind === "folder", "copies of one link are one root");
  check(["https://drive.google.com/drive/folders/ABCDEFGHIJKL", "https://www.dropbox.com/home/Acme", "scl/fo/x", ""].every((l) => system.parse(l) === null), "another system's address, or Dropbox's own pages, are no link");
}
for (const [who, email, telling] of [["the owner", OWNER, true], ["a member", EDITOR, true], ["a member told no id by the link", EDITOR, false]]) {
  box.linkTellsId = telling;
  const { store, writer, asked } = await visit(email);
  const all = await store.all(id).orThrow();
  check(["Data", "notes.json"].every((n) => all.some((f) => f.name === n)) && all.find((f) => f.folder).id === data.id, `${who} lists the root by its link`);
  check((await writer.access(id).orThrow()) === "write", `${who} may write there`);
  const made = await writer.create(id, `by ${email}.json`, json({})).orThrow();
  check(made.parents.includes(id), `a file ${who} makes in the root is told to be in it`);
  const folder = await writer.folder(data.id, `New by ${email}`).orThrow();
  check(box.get(folder)?.parent === data.id, `${who} makes a folder in a folder`);
  const n = asked();
  check(n.filter((r) => r === "sharing/get_shared_link_metadata").length === 1 && n.length <= (telling ? 7 : 10), `with the link asked about once: ${n.join(", ")}`);
  box.linkTellsId = true;
}
{
  const { store, writer, asked } = await visit(READER);
  check(text(await store.file(scan.id, scan.name).orThrow()) === "scan one", "who only has the link opens an image two folders down by its id alone");
  asked();
  check(text(await store.fresh.file(scan.id, scan.name).orThrow()) === "scan one" && asked().join() === "sharing/get_shared_link_file", "and again in one request, its place known");
  check((await writer.access(id).orThrow()) === "view" && (await writer.create(id, "x.json", json({})).answer()).peek().kind === "denied", "they write nothing");
  check((await store.fresh.checksum(notes.id).orThrow()).startsWith("blocks:"), "what Dropbox says of a file's contents is told them");
  on.moveFile(scan, data.record);
  check(text(await store.fresh.file(scan.id, scan.name).orThrow()) === "scan one", "an image moved to another folder is found there");
  const again = await visit(READER, { keeps: true });
  await again.store.file(scan.id, scan.name).orThrow();
  check(!again.asked().includes("files/list_folder"), "on a later visit an image opened before is found with no folder listed");
}
{
  const { store, writer } = await visit(OWNER);
  const before = (await store.all(data.id).orThrow()).find((f) => f.id === scan.id);
  await store.file(scan.id, scan.name).orThrow();
  const after = (await store.fresh.all(data.id).orThrow()).find((f) => f.id === scan.id);
  check(before.sha === null && after.sha === crypto.createHash("sha256").update("scan one").digest("hex"), "an image's SHA-256 is unknown until the page has read it, then told with every listing");
  // two people make a file of one name
  await writer.create(data.id, "twice.json", json({ by: 1 })).orThrow();
  const again = (await writer.create(data.id, "twice.json", json({ by: 2 }), { again: true }).answer()).peek();
  check(again.kind === "changed" && box.files.filter((f) => f.name === "twice.json").length === 1, "a second file of one name is refused to who makes their change again");
  const over = await writer.create(data.id, "twice.json", json({ by: 3 })).orThrow();
  check(over.between === true && box.get(over.id).bytes.toString() === '{"by":3}', "and written over for who does not, who is told another was there");
  // a save made from an older file
  const file = box.get(over.id), was = file.rev;
  on.rewriteFile(file, '{"by":4}');
  const late = (await writer.replace(file.id, json({ by: 5 }), { onEdited: override("the case"), over: was }).answer()).peek();
  check(late.kind === "changed" && file.bytes.toString() === '{"by":4}', "a save made from an older file is refused, the file left as it is");
  check(new TextDecoder().decode(await store.revision(file.id, was).orThrow()) === '{"by":3}', "what the file held then is still read");
}
{
  // whom the study's link lets in (req/shell/dropbox/sharing)
  const member = await visit(EDITOR);
  const no = (await member.writer.unshare(id, "").answer()).peek();
  check(no.kind === "denied" && no.why === "view" && root.record.access === "public", "someone who is not the folder's owner is refused a change of its link, which stays as it was", no);
  const { system, store, writer, asked } = await visit(OWNER);
  await store.publicly(id).orThrow(); asked();
  await writer.share(notes.id).orThrow();
  check(!asked().length, "a file the study's link opens is asked no link of its own");
  // connected before the site asked for what changing it needs
  box.tokens.get(JSON.parse(kept.get("rauntruth-dropbox-connection")).token).scopes = "account_info.read files.metadata.read files.content.read sharing.read";
  let clicks = 0;
  system.connection.wanted((on) => { if (on) { clicks++; queueMicrotask(() => system.connection.disconnect()); } });
  await writer.unshare(id, "").answer();
  check(clicks === 1 && root.record.access === "public", "a connection made before the site asked to change sharing is asked for again, once", clicks);
}
{
  const { system, store } = await visit(OWNER);
  let asked = 0;
  box.retryAfter = 0; box.outage = "throttled"; box.hold = () => { if (++asked === 2) box.outage = null; return null; };
  check((await store.name(data.id).answer()).peek().kind === "ok" && asked === 2 && !system.wait.on(), "a short wait Dropbox asks for is waited out");
  box.hold = () => null; box.retryAfter = 120; box.outage = "throttled";
  const o = (await store.fresh.name(data.id).answer()).peek();
  check(o.kind === "unknown" && o.why === "throttled" && Math.abs(system.wait.until() - Date.now() - 120e3) < 5e3, "a long one is kept for as long as Dropbox said");
  box.outage = null; box.retryAfter = 1;
}
{
  // the connection runs out under two requests, and Dropbox refuses the second only once the person has connected again
  elsewhere = [];
  const { system, store } = await visit(OWNER), late = held(), KEY = "rauntruth-dropbox-connection";
  let sent = 0, stuck = false;
  box.revokeAll();
  box.hold = () => (++sent === 2 ? late.hold() : null);
  const asked = new Promise((ok) => { system.connection.wanted((on) => { if (on) ok(); }); });
  const names = [store.name(scan.id).orThrow(), store.name(notes.id).orThrow()];
  await Promise.all([asked, late.asked]);
  kept.set(KEY, JSON.stringify({ ...JSON.parse(kept.get(KEY)), token: box.issue({ email: OWNER }).access_token }));
  for (const fn of elsewhere) fn({ key: KEY });
  await names[0];
  const askedAgain = new Promise((ok) => { system.connection.wanted((on) => { if (on) { stuck = true; ok(); } }); });
  late.release();
  await Promise.race([names[1], askedAgain]);
  check(!stuck && system.connection.token(), "a request refused late, on the token run out, leaves the new connection standing");
  box.hold = () => null;
}
process.exit(process.exitCode ?? 0);
