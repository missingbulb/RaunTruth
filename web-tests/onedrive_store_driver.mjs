// Runs the page's own OneDrive code under Node on the Microsoft fake, for what the store contract's grid does not ask: how an item is
// reached by who only has a link, when a link is accepted, what is asked together, what a second file of one name and a save from an older
// file meet, how a person's rights are told, how a link is made and taken off. Exits 1 on a failed check.
//   node web-tests/onedrive_store_driver.mjs
// How it works: no browser. The fake takes Node's fetch, and the sign-in is a stand-in behaving as the page's does: told its token was refused, it waits for
// the person's click, which a case gives; each case takes a visit of its own, the modules loaded anew (device_copies.mjs), as one of several accounts.
import crypto from "node:crypto";
import { microsoftUnderNode } from "./fakes/microsoft_under_node.mjs";
import { foldersOn } from "./world.mjs";
import "./device_copies.mjs";
import { check } from "./checks.mjs";
import { override } from "../web/formats/save_policy.js";

const box = microsoftUnderNode(), on = foldersOn(box);
const [OWNER, EDITOR, READER, GUEST] = ["owner", "editor", "reader", "guest"].map((n) => `${n}@acme.example`);
box.account = { email: OWNER, name: "Owner" };
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
globalThis.addEventListener = () => {};

// someone signed in with Microsoft: asks, each time the page waits for them to sign in again; again(), their click
function person(email) {
  let token = email && box.issue({ email }).access_token, waiting = [];
  const me = {
    asks: 0, signedIn: () => !!email, email: () => email, writes: () => true, token: () => token, whose: () => `microsoft:${email}`,
    refused(t) { if (t === token) token = null; },
    forRead: async () => token ?? (email ? new Promise((ok) => { waiting.push(ok); me.asks++; me.onAsk?.(); }) : null),
    again() { token = box.issue({ email }).access_token; for (const ok of waiting.splice(0)) ok(token); },
  };
  return me;
}

const root = on.folder("Acme").public().writableBy(EDITOR), data = root.folder("Data"), deep = data.folder("Deep");
const scan = deep.holds({ name: "scan 1é.png", bytes: Buffer.from("scan one") }), notes = root.holds({ name: "notes.json", bytes: Buffer.from('{"a":1}') });
const link = box.linkOf(root.record), id = link.split("?")[0];
let visits = 0;
// a visit of the page as email: its OneDrive, and what it asked of it since asked() was last read: a batch as its questions, "a + b"
async function visit(email, { keeps = false } = {}) {
  if (!keeps) kept.clear();
  const { systems } = await import(new URL(`../web/storage/systems.js?device=${++visits}`, import.meta.url).href);
  const system = systems.all.find((s) => s.kind === "onedrive"), store = systems.store(system), signIn = person(email);
  store.use(signIn);
  store.device({ offline: () => false, keeps: () => false });
  system.study({ root: link });
  let from = box.calls.length;
  return { system, store, signIn, writer: store.writer(signIn),
    asked() {
      const all = box.calls.slice(from), out = [];
      from = box.calls.length;
      for (const c of all) if (c.kind === "batch") out.push([]); else if (c.batched) out.at(-1).push(c.kind); else out.push([c.kind]);
      return out.map((g) => g.sort().join(" + "));
    } };
}
const text = (f) => new TextDecoder().decode(f.bytes);
const json = (o) => new Blob([JSON.stringify(o)], { type: "application/json" });

{
  const { system } = await visit(OWNER), at = (l) => system.parse(l);
  check([link, id, id + "?e=other"].every((l) => at(l)?.id === id) && at(id).kind === "folder", "copies of one link are one root");
  check(at("https://acme-my.sharepoint.com/:f:/g/personal/ada_acme_example/Eabc123?e=x1")?.kind === "folder" && at("https://acme-my.sharepoint.com/:i:/g/personal/ada/Eabc?e=x")?.kind === "file", "an organization's links are read too");
  check(["https://onedrive.live.com/?id=AB%2112&cid=AB", "https://acme.sharepoint.com/sites/lab", "https://www.dropbox.com/scl/fo/a/b?rlkey=c", "http://1drv.ms/f/s!abc", ""].every((l) => at(l) === null), "OneDrive's own pages, and other systems' addresses, are no link");
}
{
  const { store, asked } = await visit(OWNER);
  const [files, may, open] = await Promise.all([store.all(id).orThrow(), store.canWrite([id, data.id]).orThrow(), store.publicly(id).orThrow()]);
  const n = asked();
  check(files.map((f) => f.name).sort().join() === "Data,notes.json" && may.join() === "true,true" && open === true, "a study's folder is listed, its rights and its link told");
  check(n.length <= 2 && n[0].includes("details"), `in two requests: ${n.join(" | ")}`);
  await store.named(data.id, ["a.json", "b.json", "scan 1é.png"]).orThrow();
  const looked = asked();
  check(looked.join() === "details + details + details", "files are looked for by name, all in one request, and no folder listed", looked);
  // a name not asked of Data yet: the listing and the look above answer the rest
  const found = await store.namedIn([{ folder: id, names: ["notes.json", "none.json"] }, { folder: data.id, names: ["c.json"] }], [data.id], { fresh: true }).orThrow(), one = asked();
  check(found.named[0].map((f) => f.name).join() === "notes.json" && !found.named[1].length && found.readable[0] && one.length === 1, "a look in several folders is one request", one);
}
{
  // the studies' menu looks at a link; opening the study accepts it
  const { store, writer, asked } = await visit(GUEST);
  check((await store.namedIn([{ folder: id, names: ["notes.json"] }], [id]).orThrow()).named[0].length === 1 && !box.accepted.size, "a study is looked at through its link with nothing accepted");
  asked();
  check(text(await store.file(scan.id, scan.name).orThrow()) === "scan one" && box.accepted.size === 1, "who only has the link opens an image two folders down, the link accepted for it");
  asked();
  check(text(await store.fresh.file(notes.id, notes.name).orThrow()) === '{"a":1}' && asked().join() === "download", "and the next one in a request of its own alone");
  check((await writer.access(id).orThrow()) === "view" && (await writer.create(data.id, "x.json", json({})).answer()).peek().kind === "denied", "they write nothing");
}
{
  const other = await visit(READER);
  root.private();
  check((await other.store.all(id).answer()).peek().kind === "missing", "a link for those invited opens nothing to another");
  root.public();
}
for (const [who, email, tells] of [["the owner", OWNER, true], ["a member", EDITOR, true], ["a member not told what they may do", EDITOR, false], ["a reader not told", GUEST, false]]) {
  box.tellsRights = tells;
  const { writer } = await visit(email);
  check((await writer.accessOf([id, data.id]).orThrow()).every((a) => a === (email === GUEST ? "view" : "write")), `${who} is known to be let write there, or not`);
  box.tellsRights = true;
}
{
  const { store, writer } = await visit(EDITOR);
  const made = await writer.create(id, "by editor.json", json({})).orThrow(), folder = await writer.folder(data.id, "New").orThrow();
  check(made.parents.includes(id) && box.get(folder)?.parent === data.id, "a file and a folder are made where asked, a file in the study's root told to be in it");
  check(await writer.folder(data.id, "New").orThrow() === folder, "a folder there already is the one asked for");
  check(await store.parent(notes.id).orThrow() === id && await store.parent(scan.id).orThrow() === deep.id, "an item's folder is told, the root by its link");
}
{
  const { store, writer } = await visit(OWNER);
  const before = (await store.all(deep.id).orThrow())[0];
  await store.file(scan.id, scan.name).orThrow();
  const after = (await store.fresh.all(deep.id).orThrow())[0];
  check(before.sha === null && after.sha === crypto.createHash("sha256").update("scan one").digest("hex"), "an image's SHA-256 is unknown until the page has read it, then told with every listing");
  await writer.create(data.id, "twice.json", json({ by: 1 })).orThrow();
  const again = (await writer.create(data.id, "twice.json", json({ by: 2 }), { again: true }).answer()).peek();
  check(again.kind === "changed" && box.files.filter((f) => f.name === "twice.json").length === 1, "a second file of one name is refused to who makes their change again");
  const file = box.files.find((f) => f.name === "twice.json"), was = file.eTag;
  on.rewriteFile(file, '{"by":4}');
  const late = (await writer.replace(file.id, json({ by: 5 }), { onEdited: override("the case"), over: was }).answer()).peek();
  check(late.kind === "changed" && file.bytes.toString() === '{"by":4}', "a save made from an older file is refused, the file left as it is");
  check((await store.fresh.checksum(file.id).orThrow()).startsWith("quickxor:"), "what OneDrive says of a file's contents is told");
}
{
  // a folder's listing in parts
  const { store } = await visit(OWNER);
  box.pages = 1;
  check((await store.fresh.all(id).orThrow()).length === box.files.filter((f) => f.parent === root.id && !f.trashed).length, "a long folder is listed to its end");
  box.pages = null;
}
{
  // Study Setup asks whom a study is shared with and its parts' links, and may save a file meanwhile
  const { system, writer } = await visit(OWNER), from = box.calls.length;
  await system.permissions(id).orThrow();
  const before = box.calls.slice(from).filter((c) => c.kind === "sharing").length;
  await writer.create(data.id, "meanwhile.json", json({})).orThrow();
  await system.permissions(id).orThrow();
  const after = box.calls.slice(from).filter((c) => c.kind === "sharing").length;
  check(before > 0 && after === before, "a file saved between two questions of whom the study is shared with has nothing of it asked again", { before, after });
}
{
  // whom the study is shared with, and its link made and taken off
  const { store, writer } = await visit(OWNER);
  const all = await store.permissions(id).orThrow(), under = await store.permissions(data.id).orThrow();
  check(all.link.edits === false && all.link.address === true && under.link && !under.link.address, "the link is told to be the study's own address, and the folder below open by it", { all, under });
  check(all.people.map((p) => `${p.email} ${p.role}`).join() === `${OWNER} Owner,${EDITOR} Can edit`, "and the people, with what they may do", all.people);
  const member = await visit(EDITOR);
  check((await member.writer.share(id).answer()).peek().kind === "denied", "someone who is not the owner is refused a link");
  root.private();
  const made = await writer.share(id).orThrow();
  check(made && made !== id && store.systems === undefined && (await visit(GUEST)).system.parse(made)?.kind === "folder", "a link made open to anyone is another address, which is told", made);
  const now = await store.fresh.permissions(id).orThrow();
  await writer.unshare(id, now.link.grant).orThrow();
  check(!now.link.address && (await store.fresh.permissions(id).orThrow()).link === null, "taken off, it is gone");
  root.public();
}
{
  const { system, store, signIn } = await visit(OWNER);
  let asked = 0;
  box.retryAfter = 0; box.outage = "throttled"; box.hold = (c) => { if (c.kind === "details" && ++asked === 2) box.outage = null; return null; };
  check((await store.name(data.id).answer()).peek().kind === "ok" && asked === 2 && !system.wait.on(), "a short wait OneDrive asks for is waited out");
  box.hold = () => null; box.retryAfter = 120; box.outage = "throttled";
  const o = (await store.fresh.name(data.id).answer()).peek();
  check(o.kind === "unknown" && o.why === "throttled" && Math.abs(system.wait.until() - Date.now() - 120e3) < 5e3, "a long one is kept for as long as OneDrive said");
  box.outage = null; box.retryAfter = 1;
  box.revokeAll();
  const waits = new Promise((ok) => { signIn.onAsk = ok; }), names = Promise.all([store.fresh.name(scan.id).orThrow(), store.fresh.name(deep.id).orThrow()]);
  await waits; signIn.again();
  check((await names).join() === "scan 1é.png,Deep", "questions asked with a token run out are asked again once there is a new one");
}
process.exit(process.exitCode ?? 0);
