// Runs the Microsoft fake (fakes/microsoft.mjs) under Node, with no browser, asking its servers as the page does: how a token is given and
// renewed, who reaches an item by which way, what a write meets where the file moved on, what a batch answers, and how each refusal is said.
// Exits 1 on a failed check.
//   node web-tests/fake_microsoft_driver.mjs
// How it works: the fake is the subject, so it is built under Node by its own constructor, not through the world, and its state is
// written directly; each case asks it over HTTP, as several accounts, and checks the status and body that come back.
import crypto from "node:crypto";
import { CLIENT_ID, windowAnswers } from "./fakes/microsoft.mjs";
import { microsoftUnderNode } from "./fakes/microsoft_under_node.mjs";
import { check } from "./checks.mjs";
import { quickXor } from "../web/storage/quick_xor.js";
import { checkLike } from "../web/storage/contents_check.js";

const microsoft = microsoftUnderNode();
const [OWNER, EDITOR, VIEWER, STRANGER] = ["owner", "editor", "viewer", "stranger"].map((n) => `${n}@acme.example`);
const token = Object.fromEntries([OWNER, EDITOR, VIEWER, STRANGER].map((email) => [email, microsoft.issue({ email }).access_token]));
const ask = async (path, { who = OWNER, method = "GET", body, headers, v = "beta" } = {}) => {
  const r = await fetch(`https://graph.microsoft.com/${v}${path}`, { method, headers: { authorization: "Bearer " + token[who], ...(body && !headers?.["content-type"] ? { "content-type": "application/json" } : {}), ...headers }, body: body && typeof body !== "string" ? JSON.stringify(body) : body });
  const text = await r.text();
  let said = null;
  try { said = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, text, body: said, headers: r.headers };
};
const at = (f, more = "") => { const [d, i] = f.id.split(" "); return `/drives/${d}/items/${encodeURIComponent(i)}${more}`; };
const sealed = (link) => "/shares/u!" + Buffer.from(link).toString("base64url");

const root = microsoft.folder({ name: "Acme study", owner: OWNER }), data = microsoft.folder({ name: "Data", parent: root.id }), doc = microsoft.file({ name: "doc.json", parent: data.id, bytes: Buffer.from("one") });
microsoft.writableBy(root, EDITOR); microsoft.readers.set(root.id, new Set([VIEWER]));
const url = microsoft.linkOf(root);

{
  // the sum Microsoft says, against its own published steps taken a byte at a time, and sums others have published of short contents
  const slow = (b) => {
    const bits = new Uint8Array(20);
    b.forEach((x, k) => { for (let j = 0; j < 8; j++) if (x >> j & 1) { const bit = (11 * k + j) % 160; bits[bit >> 3] ^= 1 << (bit & 7); } });
    for (let k = 0, n = b.length; k < 8; k++, n = Math.floor(n / 256)) bits[12 + k] ^= n & 255;
    return Buffer.from(bits).toString("base64");
  };
  check(quickXor(new Uint8Array()) === "AAAAAAAAAAAAAAAAAAAAAAAAAAA=" && quickXor(Buffer.from("Sg==", "base64")) === "SgAAAAAAAAAAAAAAAQAAAAAAAAA=", "the sums of nothing and of one byte are as published");
  const sizes = [1, 19, 159, 160, 161, 321, 4096, 70001], odd = crypto.createHash("shake256", { outputLength: 70004 }).update("bytes").digest();
  const wrong = sizes.filter((n) => [0, 1, 4].some((from) => { const b = new Uint8Array(odd.buffer.slice(odd.byteOffset, odd.byteOffset + odd.length)).subarray(from, from + n); return quickXor(b) !== slow(b); }));
  check(wrong.length === 0, "and of any length, from anywhere in a buffer, as its steps make it", wrong);
  check(await checkLike("quickxor:x", new Uint8Array(Buffer.from("one"))) === "quickxor:" + quickXor(Buffer.from("one")), "the page's check of contents is of the kind it is held against");
}
{
  const seen = await Promise.all([OWNER, EDITOR, VIEWER].map((who) => ask(at(data, "?$select=id,name,viewpoint"), { who })));
  check(seen.every((s) => `${data.id.split(" ")[0]} ${s.body.id}` === data.id && s.body.eTag === undefined), "an item has the same ids for everyone, and tells what it is asked for alone");
  check(seen.map((s) => s.body.viewpoint.accessOperations.canCreateFile).join() === "true,true,false", "and says to each whether they may add to it");
  check((await ask(at(data))).body.viewpoint === undefined, "but only where it is asked");
}
{
  const no = await Promise.all([ask(at(doc), { who: STRANGER }), ask(`${sealed(url)}/driveItem`, { who: STRANGER })]);
  check(no.map((r) => r.status).join() === "404,403", "a stranger reaches nothing by the ids, nor by a link for those invited");
  root.access = "public";
  const peek = await ask(`${sealed(url)}/driveItem?$select=id,name&$expand=children`, { who: STRANGER, headers: { prefer: "redeemSharingLinkIfNecessary" } });
  check(peek.body.name === "Acme study" && peek.body.children[0].name === "Data" && peek.body.children[0].file === undefined, "a link open to anyone tells its folder and what that holds, in one answer");
  check((await ask(at(doc), { who: STRANGER })).status === 404, "looking at it leaves no trace");
  await ask(`${sealed(url)}/driveItem`, { who: STRANGER, headers: { prefer: "redeemSharingLink" } });
  const got = await ask(at(doc, "/contentStream"), { who: STRANGER, headers: { range: "bytes=1-" } });
  check(got.text === "ne" && got.status === 206 && got.headers.get("content-range") === "bytes 1-2/3", "accepted, it opens by the ids what is under it, whole or in part");
  check((await ask(at(doc, "/content"), { v: "v1.0" })).status === 400 && (await ask(at(doc, "/contentStream"), { v: "v1.0" })).status === 400, "a file is read by its own address in beta alone");
  check((await ask(`${sealed(url)}/permission`, { who: STRANGER })).body.link.scope === "anonymous", "the link says whom it lets in");
}
{
  const put = (body, eTag, who) => ask(at(doc, "/content"), { v: "v1.0", method: "PUT", who, body, headers: { "content-type": "application/json", ...(eTag ? { "if-match": eTag } : {}) } });
  const was = doc.eTag, first = await put("two", was), late = await put("three", was, EDITOR);
  check(first.status === 200 && first.body.eTag !== was && late.status === 412 && doc.bytes.toString() === "two", "a write made from the file as it is goes in, and one from an older one is refused");
  check(first.body.file.hashes.quickXorHash === quickXor(Buffer.from("two")), "what was written is told by its sum");
  check((await put("four", null, VIEWER)).status === 403 && (await put("four", null, STRANGER)).status === 403, "who may only view writes nothing");
  const make = (name) => ask(at(data, `:/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=fail`), { v: "v1.0", method: "PUT", body: "new", headers: { "content-type": "text/plain" } });
  check((await make("a b é.json")).status === 201 && (await make("A B é.json")).status === 409, "a folder holds no two files of one name");
  check((await ask(at(root, ":/Data/a%20b%20%C3%A9.json"))).body.name === "a b é.json" && (await ask(at(root, ":/Data/none.json"))).status === 404, "a file is found by its path under a folder");
  const folder = () => ask(at(data, "/children"), { v: "v1.0", method: "POST", body: { name: "Inner", folder: {}, "@microsoft.graph.conflictBehavior": "fail" } });
  check((await folder()).status === 201 && (await folder()).status === 409, "nor two folders");
}
{
  microsoft.pages = 1;
  const names = [];
  for (let next = at(data, "/children?$select=name"); next;) { const r = await ask(next); names.push(...r.body.value.map((e) => e.name)); next = r.body["@odata.nextLink"]?.split("/beta")[1]; }
  check(names.join() === "doc.json,a b é.json,Inner", "a listing comes in parts", names);
  microsoft.pages = null;
  await ask(at(doc), { v: "v1.0", method: "DELETE" });
  check((await ask(at(doc))).status === 404, "a deleted file is not there");
}
{
  const batch = (requests, who) => ask("/$batch", { method: "POST", who, body: { requests } }), get = (id, url) => ({ id, method: "GET", url });
  const r = await batch([get("a", at(root)), get("b", at(doc)), get("c", at(data, "/children"))]), by = Object.fromEntries(r.body.responses.map((x) => [x.id, x]));
  check(by.a.status === 200 && by.b.status === 404 && by.c.body.value.length === 2 && r.body.responses[0].id === "c", "a batch answers each of its questions, in an order of its own");
  check((await batch(Array.from({ length: 21 }, (_, k) => get(String(k), at(root))))).status === 400, "and carries twenty at most");
  microsoft.outage = "throttled"; microsoft.retryAfter = 7;
  const slow = await batch([get("a", at(root))]);
  check(slow.status === 200 && slow.body.responses[0].status === 429 && slow.body.responses[0].headers["Retry-After"] === "7", "asked too much, each question is told how long to wait");
  microsoft.outage = null;
}
{
  const [mine, theirs] = await Promise.all([OWNER, EDITOR].map((who) => ask(at(data, "/permissions"), { who })));
  check(mine.body.value.filter((p) => p.grantedToV2).map((p) => p.roles[0]).join() === "owner,write,read" && theirs.body.value.length === 1, "whom a folder is shared with is told to its owner, and to anyone else only their own part");
  const make = (who) => ask(at(root, "/createLink"), { v: "v1.0", method: "POST", who, body: { type: "view", scope: "anonymous" } });
  check((await make(EDITOR)).status === 403 && (await make(OWNER)).body.link.webUrl === url.split("?")[0], "only its owner makes a link to it, the one there is where there is one");
  const link = (await ask(at(root, "/permissions"))).body.value.find((p) => p.link);
  check((await ask(at(root, `/permissions/${encodeURIComponent(link.id)}`), { v: "v1.0", method: "DELETE" })).status === 204 && (await ask(`${sealed(url)}/driveItem`)).status === 404 && (await ask(at(data), { who: STRANGER })).status === 404,
    "a link deleted opens nothing any more, nor what it had opened");
  const next = await make(OWNER);
  check(next.status === 201 && next.body.link.webUrl !== url.split("?")[0] && (await ask(`${sealed(next.body.link.webUrl)}/driveItem`, { who: STRANGER })).status === 200, "one made since is another address");
}
{
  const verifier = "v".repeat(43), redirect_uri = "https://rauntruth.com/connected";
  const open = (more = {}) => windowAnswers(microsoft, "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?" + new URLSearchParams({ client_id: CLIENT_ID, response_type: "code", response_mode: "query",
    scope: "openid profile email offline_access Files.ReadWrite", code_challenge_method: "S256", code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), redirect_uri, state: "s1", ...more }));
  const trade = async (more) => { const r = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", { method: "POST", body: new URLSearchParams({ client_id: CLIENT_ID, redirect_uri, ...more }) }); return { status: r.status, body: await r.json() }; };
  const back = () => new URL(open().headers.location).searchParams, code = () => ({ grant_type: "authorization_code", code: back().get("code") });
  check(back().get("state") === "s1" && (await trade({ ...code(), code_verifier: "w".repeat(43) })).status === 400, "the window comes back with a code, worth nothing without its verifier");
  const got = await trade({ ...code(), code_verifier: verifier }), who = JSON.parse(Buffer.from(got.body.id_token.split(".")[1], "base64url").toString());
  check(got.body.expires_in === 3600 && who.name === "Ada Lovelace" && who.tid && who.oid, "with it, a token of an hour, and who they are");
  const renew = (refresh_token) => trade({ grant_type: "refresh_token", refresh_token });
  const more = await renew(got.body.refresh_token);
  check(more.status === 200 && more.body.access_token !== got.body.access_token, "and another without the window");
  microsoft.endSignIns();
  check((await renew(more.body.refresh_token)).body.error === "invalid_grant", "until a day is over");
  check((await ask(at(root))).body.error.code === "InvalidAuthenticationToken", "a token run out is refused as one");
  check(open({ redirect_uri: "https://acme.example/connected" }).status === 400, "an address that is not the site's is refused");
  microsoft.answer = "approval";
  check(/admin/.test(back().get("error_description")), "a person whose organization must approve the site first is sent back with that");
}
process.exit(process.exitCode ?? 0);
