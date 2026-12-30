// Runs the Dropbox fake (fakes/dropbox.mjs) under Node, with no browser, asking its servers as the page does: how a token is
// given, who reaches an item by which way, what a write meets where the file moved on, and how each refusal is said. Exits 1 on a failed check.
//   node web-tests/fake_dropbox_driver.mjs
// How it works: the fake is the subject, so it is built under Node by its own constructor, not through the world, and its state is
// written directly; each case asks it over HTTP, as several accounts, and checks the status and body that come back.
import crypto from "node:crypto";
import { APP_KEY, contentHash, windowAnswers } from "./fakes/dropbox.mjs";
import { dropboxUnderNode } from "./fakes/dropbox_under_node.mjs";
import { check } from "./checks.mjs";

const dropbox = dropboxUnderNode();
const [OWNER, EDITOR, VIEWER, STRANGER] = ["owner", "editor", "viewer", "stranger"].map((n) => `${n}@acme.example`);
const token = Object.fromEntries([OWNER, EDITOR, VIEWER, STRANGER].map((email) => [email, dropbox.issue({ email }).access_token]));
const answered = async (r) => { const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ } return { status: r.status, text, body, told: JSON.parse(r.headers.get("dropbox-api-result")) }; };
const ask = async (route, arg, who = OWNER) => answered(await fetch(`https://api.dropboxapi.com/2/${route}`, { method: "POST", headers: { authorization: "Bearer " + token[who], "content-type": "application/json" }, body: JSON.stringify(arg) }));
const bytes = async (route, arg, who = OWNER, { body, headers } = {}) => answered(await fetch(`https://content.dropboxapi.com/2/${route}`, { method: "POST", body,
  headers: { authorization: "Bearer " + token[who], "dropbox-api-arg": JSON.stringify(arg), ...(body === undefined ? {} : { "content-type": "application/octet-stream" }), ...headers } }));
const upload = (arg, text, who) => bytes("files/upload", arg, who, { body: text });

const root = dropbox.folder({ name: "Acme study", owner: OWNER }), data = dropbox.folder({ name: "Data", parent: root.id }), doc = dropbox.file({ name: "doc.json", parent: data.id, bytes: Buffer.from("one") });
dropbox.writableBy(root, EDITOR); dropbox.readers.set(root.id, new Set([VIEWER]));
const url = dropbox.linkOf(root);
// its place in its owner's Dropbox, the one way a new folder is asked for
const placeOf = (f) => (f.parent ? placeOf(dropbox.get(f.parent)) : "") + "/" + f.name;

{
  const [mine, theirs] = await Promise.all([OWNER, EDITOR].map((who) => ask("files/get_metadata", { path: "/acme STUDY" }, who)));
  check(mine.body.id !== theirs.body.id && mine.body.name === "Acme study", "a shared folder's own id is another for each member, and a path is read whatever its case");
  const seen = await Promise.all([OWNER, EDITOR, VIEWER].map((who) => ask("files/get_metadata", { path: data.id }, who)));
  check(seen.every((s) => s.body.id === data.id && s.body.path_display === "/Acme study/Data"), "a folder in it has one id for every member");
  check(seen.map((s) => s.body.sharing_info.read_only).join() === "false,false,true", "and says to each whether they may only view it");
}
{
  const by = await Promise.all([EDITOR, STRANGER].map((who) => ask("files/list_folder", { path: data.id }, who)));
  check(by[0].body.entries[0].id === doc.id && by[1].status === 409 && by[1].body.error_summary.startsWith("path/not_found"), "one who is no member finds nothing by an id");
  check((await ask("sharing/get_shared_link_metadata", { url }, STRANGER)).body.error_summary.startsWith("shared_link_access_denied"), "nor by a link open to members alone");
  root.access = "public";
  const listed = await ask("files/list_folder", { path: "/Data", shared_link: { url } }, STRANGER), one = listed.body.entries[0];
  check(one.id === doc.id && one.path_lower === undefined && one.content_hash === contentHash(doc.bytes), "one open to anyone lists what it leads to, by the same ids, with no path of anyone's");
  const got = await bytes("sharing/get_shared_link_file", { url, path: "/Data/doc.json" }, STRANGER);
  check(got.text === "one" && got.told.rev === doc.rev, "and a file is read by the link and a path in it, its rev told beside it");
  const links = await Promise.all([OWNER, EDITOR].map((who) => ask("sharing/get_shared_link_metadata", { url }, who)));
  check(links[0].body.path_lower === "/acme study" && links[1].body.path_lower === undefined, "the link tells its owner alone where the folder is");
  dropbox.unmounted.add(`${EDITOR} ${root.id}`);
  check((await ask("files/get_metadata", { path: doc.id }, EDITOR)).status === 409, "a member who has not added the folder to their Dropbox finds nothing in it by an id");
  dropbox.unmounted.clear();
}
{
  const was = doc.rev, first = await upload({ path: doc.id, mode: { ".tag": "update", update: was } }, "two");
  check(first.status === 200 && first.body.rev !== was && doc.bytes.toString() === "two", "a write made from the file's rev goes in, and gives it a new one");
  const late = await upload({ path: doc.id, mode: { ".tag": "update", update: was } }, "three", EDITOR);
  check(late.status === 409 && late.body.error_summary.startsWith("path/conflict/file") && doc.bytes.toString() === "two", "one made from an older rev is refused, the file left as it is");
  check((await upload({ path: doc.id, mode: { ".tag": "update", update: was } }, "two", EDITOR)).status === 200, "but not where it would write what the file holds already");
  check((await upload({ path: doc.id, mode: "overwrite" }, "four", VIEWER)).body.error_summary.startsWith("path/no_write_permission"), "who may only view writes nothing");
  check((await upload({ path: data.id + "/New.json", mode: "add" }, "new")).status === 200 && (await upload({ path: data.id + "/new.JSON", mode: "add" }, "other")).status === 409, "a folder holds no two files whose names differ only in case");
  check((await ask("files/create_folder_v2", { path: placeOf(data) + "/Inner" })).body.metadata.name === "Inner" && (await ask("files/create_folder_v2", { path: placeOf(data) + "/inner" })).body.error_summary.startsWith("path/conflict/folder"), "nor two folders");
}
{
  dropbox.pages = 1;
  const first = await ask("files/list_folder", { path: data.id });
  let names = [], at = first;
  while (at.body.has_more) { at = await ask("files/list_folder/continue", { cursor: at.body.cursor }); names = [...names, ...at.body.entries.map((e) => e.name)]; }
  check(first.body.entries.length === 0 && names.join() === "doc.json,New.json,Inner", "a listing comes in parts, an empty one among them");
  dropbox.pages = null;
  await ask("files/delete_v2", { path: doc.id });
  check((await ask("files/get_metadata", { path: doc.id })).status === 409, "a deleted file is not there, by its id either");
}
{
  const members = await ask("sharing/list_folder_members", { shared_folder_id: (await ask("files/get_metadata", { path: "/Acme study" }, EDITOR)).body.sharing_info.shared_folder_id }, EDITOR);
  check(members.body.users.map((u) => `${u.user.email} ${u.access_type[".tag"]}`).join() === `${OWNER} owner,${EDITOR} editor,${VIEWER} viewer`, "a shared folder's members are told to each of them");
}
{
  dropbox.outage = "throttled"; dropbox.retryAfter = 7;
  const r = await ask("files/get_metadata", { path: data.id });
  check(r.status === 429 && r.body.error.retry_after === 7, "too many requests are refused with how long to wait");
  dropbox.outage = null;
  const other = await ask("files/list_revisions", { path: data.id }), odd = await fetch("https://api.dropboxapi.com/2/files/get_metadata", { method: "POST", headers: { authorization: "Bearer " + token[OWNER] }, body: "{}" });
  check(other.status === 400 && odd.status === 400, "a route the site is not approved to ask is refused, and one asked with the wrong kind of body");
  dropbox.tokens.set("narrow", { email: OWNER, scopes: "account_info.read", until: Infinity }); token.narrow = "narrow";
  check((await ask("files/get_metadata", { path: data.id }, "narrow")).body.error[".tag"] === "missing_scope", "a token without the permission is told which it lacks");
  dropbox.revokeAll();
  check((await ask("files/get_metadata", { path: data.id })).body.error[".tag"] === "expired_access_token", "a token that ran out is told so");
}
{
  const verifier = "v".repeat(43), redirect_uri = "https://rauntruth.com/connected", open = (more = {}) => windowAnswers(dropbox, "https://www.dropbox.com/oauth2/authorize?" + new URLSearchParams({ client_id: APP_KEY, response_type: "code",
    code_challenge_method: "S256", code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), redirect_uri, state: "s1", ...more }));
  const trade = async (code, code_verifier) => answered(await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier, client_id: APP_KEY, redirect_uri }) }));
  const back = new URL(open().headers.location);
  check(back.searchParams.get("state") === "s1" && (await trade(back.searchParams.get("code"), "w".repeat(43))).status === 400, "the window comes back with a code, worth nothing without its verifier");
  const code = new URL(open().headers.location).searchParams.get("code"), got = await trade(code, verifier);
  check(got.body.access_token && got.body.expires_in === 14400 && !got.body.refresh_token && (await trade(code, verifier)).status === 400, "with it, once, a token of four hours and nothing that outlives it");
  check(open({ redirect_uri: "https://acme.example/connected.html" }).status === 400, "an address that is not the site's is refused");
  dropbox.answer = "deny";
  check(new URL(open().headers.location).searchParams.get("error") === "access_denied", "a person who says no is sent back with that");
}
