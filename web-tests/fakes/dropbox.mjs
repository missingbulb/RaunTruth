// Dropbox, as the page tests' fake of it: its servers and its sign-in window, answering as its documents say they do
// (dev/requirements/storage-systems-design.md, sections 4 and 12), one for a browser's every context. It holds folders and
// files as the Drive fake does, so that world.mjs says both alike (foldersOn), and what it answers of them is Dropbox's own:
// an item is reached by a path in the asker's own Dropbox, by its id, or by a path under a shared link.
// Only the routes the site is approved to ask are answered (ROUTES); any other is turned away as one Dropbox does not have.
// A test under Node, with no browser, has the same servers answer Node's fetch (dropbox_under_node.mjs).
//   const dropbox = dropboxIn(world);
//   dropbox.folder({ name, parent, owner });  a folder; one at the top is a shared folder of its owner's, by default whoever the
//     window signs in; dropbox.file({ name, parent, bytes })   each {id, name, parent, folder, bytes, rev, revisions}
//   dropbox.linkOf(item)                       its shared link, open to anyone where access is "public", else to its members
//   dropbox.writers, .readers                  per folder, who its owner gave it to, to edit or to view (Sets of emails)
//   dropbox.unmounted                          "<email> <folder id>": a member who has not added the shared folder to their
//     Dropbox, for whom its files are not there but through the link
//   dropbox.account = { email, name }          who the window signs in
//   dropbox.answer = "grant" | "deny" | "closed" | "waits";   what the person does in the window: waits, nothing yet
//   dropbox.issue({ email, scopes })           a live token, as the token address gives one: { access_token, expires_in, ... }
//   dropbox.revokeAll()                        every token so far refused as run out
//   dropbox.outage = null | "throttled" | "down" | "writes";   refused as too many requests, or nothing answering
//   dropbox.retryAfter = n;                    the seconds a throttled answer says to wait
//   dropbox.linkTellsId = true | false;        whether what is told of a link holds its item's id, which Dropbox may leave out
//   dropbox.pages = null | n;                  a listing answered in parts of at most n entries, the first empty
//   dropbox.hold = (call) => promise; dropbox.fails = (call) => bool;   an answer kept back; a request that fails
//   dropbox.calls                              each request: {route, arg, token, status, began, answered, kind}, kind "list",
//     "details", "download", "write", "sharing", "account" or "token"
//   dropbox.asked                              each time the window opened: its address's parameters
import crypto from "node:crypto";
import fs from "node:fs";

export const APP_KEY = "stand-in-dropbox-key";
export const DROPBOX = /^https:\/\/(api|content)\.dropboxapi\.com\//;
export const WINDOW = "https://www.dropbox.com/oauth2/authorize";
const TOKEN = "https://api.dropboxapi.com/oauth2/token";
// a token's life, in seconds, as the authorization guide's examples have it
const LIVES = 14400;
export const SCOPES = "account_info.read files.metadata.read files.content.read files.content.write sharing.read sharing.write";
// the routes the site may ask: each one's host, the permission it takes, and what kind of request it is
const ROUTES = {
  "users/get_current_account": ["api", "account_info.read", "account"],
  "files/list_folder": ["api", "files.metadata.read", "list"],
  "files/list_folder/continue": ["api", "files.metadata.read", "list"],
  "files/get_metadata": ["api", "files.metadata.read", "details"],
  "files/download": ["content", "files.content.read", "download"],
  "files/get_thumbnail_v2": ["content", "files.content.read", "download"],
  "files/upload": ["content", "files.content.write", "write"],
  "files/create_folder_v2": ["api", "files.content.write", "write"],
  "files/delete_v2": ["api", "files.content.write", "write"],
  "sharing/get_shared_link_metadata": ["api", "sharing.read", "sharing"],
  "sharing/get_shared_link_file": ["content", "sharing.read", "download"],
  "sharing/list_folder_members": ["api", "sharing.read", "sharing"],
  "sharing/modify_shared_link_settings": ["api", "sharing.write", "write"],
};
// the headers a page on another site may read of an answer, as Dropbox names them
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST",
  "access-control-allow-headers": "Authorization,Cache-Control,Content-Type,If-Modified-Since,If-None-Match,Range,Dropbox-API-Arg",
  "access-control-expose-headers": "Accept-Ranges,Content-Range,ETag,Dropbox-API-Result,X-Dropbox-Request-Id" };
const CONNECTED = new URL("../../web/www/connected.html", import.meta.url);
const BLOCK = 4 * 1024 * 1024;
const PICTURED = /\.(jpe?g|png|tiff?|gif|webp|ppm|bmp)$/i, PICTURED_MOST = 20 * 1024 * 1024;

const digest = (b) => crypto.createHash("sha256").update(b).digest();
// a file's content_hash: the sum of the sums of its blocks
export const contentHash = (bytes) => {
  const sums = [];
  for (let at = 0; at < bytes.length; at += BLOCK) sums.push(digest(bytes.subarray(at, at + BLOCK)));
  return digest(Buffer.concat(sums)).toString("hex");
};
const json = (status, body, headers = {}) => ({ status, headers: { ...CORS, ...headers }, contentType: "application/json", body: JSON.stringify(body) });
// a route's refusal, its tags from the outermost in: "path/not_found"
const refused = (tags, more = {}) => {
  const names = tags.split("/");
  return json(409, { error_summary: tags + "/..", error: names.reduceRight((inner, tag, k) => ({ ".tag": tag, ...(inner ? { [tag]: inner } : {}), ...(k === names.length - 1 ? more : {}) }), null) });
};
const badRequest = (text) => ({ status: 400, headers: CORS, contentType: "text/plain; charset=utf-8", body: text });

const made = new WeakMap();
export const dropboxIn = (world) => { if (!made.has(world)) made.set(world, makeDropbox()); return made.get(world); };

function makeDropbox() {
  let n = 0, clock = Date.parse("2026-11-05T08:00:00Z");
  const ours = new WeakSet();
  const tick = () => new Date(clock += 1000).toISOString();
  const idOf = (s) => "id:" + digest(s).toString("base64url").slice(0, 22);
  const revOf = () => (0x5f0000000000 + ++n).toString(16);
  const dropbox = {
    // whether an item is of this Dropbox, one deleted from it too
    holds: (item) => ours.has(item),
    files: [], readers: new Map(), writers: new Map(), viewOnly: new Set(), hidden: new Set(), linkEdit: new Set(), unmounted: new Set(),
    account: { email: "ada@acme.example", name: "Ada Lovelace" }, answer: "grant", tokens: new Map(), codes: new Map(),
    linkTellsId: true, outage: null, retryAfter: 1, pages: null, hold: () => null, fails: () => false, calls: [], asked: [], inflight: 0, tick,
    get: (id) => dropbox.files.find((f) => f.id === id),
    folder({ id = idOf(`folder ${++n}`), name, parent = null, owner = parent ? undefined : dropbox.account.email } = {}) {
      const f = { id, name, parent, folder: true, owner, revisions: [], modified: tick() };
      dropbox.files.push(f); ours.add(f);
      return f;
    },
    file({ id = idOf(`file ${++n}`), name, parent = null, bytes = Buffer.alloc(0) } = {}) {
      const f = { id, name, parent, folder: false, bytes: Buffer.from(bytes), rev: revOf(), revisions: [], modified: tick(), owner: parent ? undefined : dropbox.account.email };
      dropbox.files.push(f); ours.add(f);
      return f;
    },
    // new contents for a file, the page's or anyone's: a new rev, the last one kept as a past version
    write(f, bytes) {
      f.revisions.push({ rev: f.rev, bytes: f.bytes });
      f.bytes = Buffer.from(bytes); f.rev = revOf(); f.modified = tick();
    },
    top(f) { for (let g = f; ; g = dropbox.get(g.parent)) if (!g.parent) return g; },
    // its link: one of a folder or a file, with the key that opens it
    linkOf(f) {
      const key = digest("link " + f.id).toString("hex");
      return `https://www.dropbox.com/scl/${f.folder ? "fo" : "fi"}/${key.slice(0, 21)}/${f.folder ? key.slice(21, 48) : encodeURIComponent(f.name)}?rlkey=${key.slice(39, 64)}&dl=0`;
    },
    writableBy(folder, ...emails) { const id = folder.id ?? folder; dropbox.writers.set(id, new Set([...(dropbox.writers.get(id) ?? []), ...emails])); return folder; },
    writableByAnyone(folder) { dropbox.writers.set(folder.id ?? folder, { has: () => true }); return folder; },
    viewableOnly(folder) { dropbox.viewOnly.add(folder.id ?? folder); return folder; },
    sharedWithUserAlone(folder) { dropbox.hidden.add(folder.id ?? folder); return folder; },
    issue({ email = dropbox.account.email, scopes = SCOPES } = {}) {
      const access_token = `sl.fake-${++n}`;
      dropbox.tokens.set(access_token, { email, scopes, until: Date.now() + LIVES * 1000 });
      return { access_token, token_type: "bearer", expires_in: LIVES, scope: scopes, uid: "1001", account_id: accountId(email) };
    },
    revokeAll() { for (const t of dropbox.tokens.values()) t.until = 0; },
  };
  return dropbox;
}
const accountId = (email) => "dbid:" + digest(email).toString("base64url").slice(0, 34);

// What Dropbox answers a request, whoever carries it, a browser's route or Node's fetch: respond({method, url, headers, body}),
// headers lower-case and body a Buffer or null, gives {status, headers, contentType, body}, or null for a request that fails
export function dropboxAnswers(dropbox) {
  const kids = (f) => dropbox.files.filter((g) => g.parent === f.id && !g.trashed);
  const above = (f) => { const all = []; for (let g = f; g; g = dropbox.get(g.parent)) all.push(g); return all; };
  const gone = (f) => !f || above(f).some((g) => g.trashed);
  const nearest = (map, f) => { const g = above(f).find((x) => map.has(x.id)); return g ? map.get(g.id) : null; };
  // what an account may do with an item by its owner's sharing: "owner", "editor", "viewer" or null
  const accessOf = (f, email) => {
    const top = dropbox.top(f);
    if (above(f).some((g) => dropbox.viewOnly.has(g.id))) return top.owner === email || nearest(dropbox.writers, f)?.has(email) || above(f).some((g) => dropbox.readers.get(g.id)?.has(email)) ? "viewer" : null;
    if (top.owner === email) return dropbox.writers.has(f.id) && !dropbox.writers.get(f.id).has(email) && f !== top ? "viewer" : "owner";
    if (nearest(dropbox.writers, f)?.has(email)) return "editor";
    return above(f).some((g) => dropbox.readers.get(g.id)?.has(email)) ? "viewer" : null;
  };
  // whether an item is in an account's own Dropbox: it is theirs, or was given to them and they added it
  const mounted = (f, email) => !!accessOf(f, email) && !dropbox.unmounted.has(`${email} ${dropbox.top(f).id}`);
  const pathOf = (f) => "/" + above(f).reverse().map((g) => g.name).join("/");
  // a shared folder's own id is another for each member, being their place of it
  const idFor = (f, email) => (f.parent || !f.folder ? f.id : "id:" + digest(f.id + email).toString("base64url").slice(0, 22));
  const under = (f, parts) => { for (const p of parts) f = f && kids(f).find((g) => g.name.toLowerCase() === p.toLowerCase()); return f ?? null; };
  // the item a path or an id names in an account's Dropbox, and past it the names of what is not there
  function reached(path, email) {
    const parts = path.split("/").slice(1).filter(Boolean);
    const from = path.startsWith("id:") ? dropbox.files.find((f) => idFor(f, email) === path.split("/")[0]) : null;
    if (path.startsWith("id:")) return !from || gone(from) || !mounted(from, email) ? null : { item: under(from, parts), into: parts.length ? under(from, parts.slice(0, -1)) : dropbox.get(from.parent), name: parts.at(-1) ?? from.name };
    const top = dropbox.files.find((f) => !f.parent && !f.trashed && f.name.toLowerCase() === parts[0]?.toLowerCase() && mounted(f, email));
    return { item: top ? under(top, parts.slice(1)) : null, into: top && parts.length > 1 ? under(top, parts.slice(1, -1)) : null, name: parts.at(-1) };
  }
  // the item a shared link names, and a path under it; or how Dropbox refuses it
  function linked(url, path, email) {
    const plain = (u) => { const x = new URL(u); return x.origin + x.pathname + " " + x.searchParams.get("rlkey"); };
    let root = null;
    try { root = dropbox.files.find((f) => plain(dropbox.linkOf(f)) === plain(url)); } catch { /* no address at all */ }
    if (gone(root)) return { why: "shared_link_not_found" };
    const open = above(root).find((g) => g.access)?.access === "public" && !above(root).some((g) => dropbox.hidden.has(g.id));
    if (!open && !accessOf(root, email)) return { why: "shared_link_access_denied" };
    return { root, item: path ? under(root, path.split("/").filter(Boolean)) : root, open };
  }
  const time = (s) => s.replace(/\.\d+Z$/, "Z");
  // an item as Dropbox tells of it; its place is told only to an account whose Dropbox it is in, and never through a link
  function meta(f, email, { link = false } = {}) {
    const at = !link && mounted(f, email) ? { path_lower: pathOf(f).toLowerCase(), path_display: pathOf(f) } : {}, top = dropbox.top(f);
    const shared = link ? {} : { sharing_info: { read_only: accessOf(f, email) === "viewer", ...(f === top ? { shared_folder_id: sharedId(top) } : { parent_shared_folder_id: sharedId(top) }) } };
    if (f.folder) return { ".tag": "folder", name: f.name, ...at, id: idFor(f, email), ...shared };
    return { ".tag": "file", name: f.name, ...at, id: f.id, client_modified: time(f.modified), server_modified: time(f.modified), rev: f.rev, size: f.bytes.length, ...shared, is_downloadable: true, content_hash: contentHash(f.bytes) };
  }
  const sharedId = (f) => String(parseInt(digest(f.id).toString("hex").slice(0, 8), 16));
  const cursors = new Map();
  function listing(entries, from = 0) {
    const most = dropbox.pages ?? 2000, to = dropbox.pages != null && from === 0 && !entries.begun ? 0 : from + most;
    entries.begun = true;
    const cursor = "cursor-" + (cursors.size + 1);
    cursors.set(cursor, { entries, from: to });
    return json(200, { entries: entries.slice(from, to), cursor, has_more: to < entries.length });
  }
  const bytesOf = (f, email, range, link) => {
    const r = range?.match(/^bytes=(\d+)-(\d+)?$/), body = r ? f.bytes.subarray(+r[1], r[2] ? +r[2] + 1 : undefined) : f.bytes;
    // the header's own letters, no others, as an HTTP header holds
    const told = JSON.stringify(meta(f, email, { link })).replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    return { status: r ? 206 : 200, headers: { ...CORS, "dropbox-api-result": told, "content-length": String(body.length), etag: `W/"${f.rev}"`,
      ...(r ? { "content-range": `bytes ${r[1]}-${+r[1] + body.length - 1}/${f.bytes.length}` } : {}) }, contentType: "application/octet-stream", body };
  };

  // what a link says of the item it opens, and whom it lets in
  function linkTold(at, url, email) {
    const f = at.item, own = dropbox.top(f).owner === email;
    // what it says of a file is less than files/get_metadata does: no sum of its contents
    const { path_display, sharing_info, content_hash, is_downloadable, ...told } = meta(f, email, { link: true });
    if (!dropbox.linkTellsId) delete told.id;
    return json(200, { ...told, url, ...(own ? { path_lower: pathOf(f).toLowerCase() } : {}),
      link_permissions: { can_revoke: own, effective_audience: { ".tag": at.open ? "public" : "members" }, link_access_level: { ".tag": dropbox.linkEdit.has(at.root.id) ? "editor" : "viewer" }, allow_download: true } });
  }

  const HANDLERS = {
    "users/get_current_account": (_, { email }) => json(200, { account_id: accountId(email), name: { display_name: email === dropbox.account.email ? dropbox.account.name : email }, email, email_verified: true, disabled: false }),
    "files/list_folder"(arg, { email }) {
      if (arg.shared_link) {
        if (arg.recursive) return badRequest('Error in call to API function "files/list_folder": recursive is not supported with a shared link');
        const at = linked(arg.shared_link.url, arg.path, email);
        if (at.why) return refused("path/not_found");
        if (!at.item) return refused("path/not_found");
        return at.item.folder ? listing(kids(at.item).map((f) => meta(f, email, { link: true }))) : refused("path/not_folder");
      }
      if (arg.path === "") return listing(dropbox.files.filter((f) => !f.parent && !f.trashed && mounted(f, email)).map((f) => meta(f, email)));
      const f = reached(arg.path, email)?.item;
      return !f ? refused("path/not_found") : f.folder ? listing(kids(f).map((g) => meta(g, email))) : refused("path/not_folder");
    },
    "files/list_folder/continue"(arg) {
      const at = cursors.get(arg.cursor);
      return at ? listing(at.entries, at.from) : refused("reset");
    },
    "files/get_metadata"(arg, { email }) {
      const f = reached(arg.path, email)?.item;
      return f ? json(200, meta(f, email)) : refused("path/not_found");
    },
    "files/download"(arg, { email, range }) {
      // a file as it was at one of its revisions
      const rev = arg.path.match(/^rev:([0-9a-f]{9,})$/)?.[1], of = rev && dropbox.files.find((f) => f.rev === rev || f.revisions.some((r) => r.rev === rev));
      if (rev) return of && !gone(of) && mounted(of, email) ? bytesOf({ ...of, ...of.revisions.find((r) => r.rev === rev) }, email, range) : refused("path/not_found");
      const f = reached(arg.path, email)?.item;
      return !f ? refused("path/not_found") : f.folder ? refused("path/not_file") : bytesOf(f, email, range);
    },
    "sharing/get_shared_link_file"(arg, { email, range }) {
      const at = linked(arg.url, arg.path, email);
      if (at.why) return refused(at.why);
      return !at.item ? refused("shared_link_not_found") : at.item.folder ? refused("shared_link_is_directory") : bytesOf(at.item, email, range, true);
    },
    "sharing/get_shared_link_metadata"(arg, { email }) {
      const at = linked(arg.url, arg.path, email);
      if (at.why) return refused(at.why);
      if (!at.item) return refused("shared_link_not_found");
      return linkTold(at, arg.url, email);
    },
    // only its owner changes whom a link lets in; what the link allows is not changed once it is made
    "sharing/modify_shared_link_settings"(arg, { email }) {
      const at = linked(arg.url, null, email), { audience, access, ...more } = arg.settings ?? {}, to = audience?.[".tag"] ?? audience;
      if (at.why) return refused(at.why);
      if (access || Object.keys(more).length || !["public", "no_one"].includes(to)) return refused("settings_error/invalid_settings");
      if (accessOf(at.root, email) !== "owner") return refused("settings_error/not_authorized");
      at.root.access = to === "public" ? "public" : "private";
      return linkTold(linked(arg.url, null, email), arg.url, email);
    },
    "files/get_thumbnail_v2"(arg, { email }) {
      const r = arg.resource, at = r[".tag"] === "link" ? linked(r.url, r.path, email).item : reached(r.path, email)?.item;
      if (!at) return refused("path/not_found");
      if (!PICTURED.test(at.name)) return refused("unsupported_extension");
      if (at.bytes.length > PICTURED_MOST) return refused("unsupported_image");
      return { status: 200, headers: { ...CORS, "dropbox-api-result": JSON.stringify({ file_metadata: { id: at.id } }) }, contentType: "image/png", body: at.bytes };
    },
    "sharing/list_folder_members"(arg, { email }) {
      const f = dropbox.files.find((g) => !g.parent && !g.trashed && sharedId(g) === arg.shared_folder_id);
      if (!f || !accessOf(f, email)) return refused("access_error/invalid_id");
      const named = (map) => [...(map.get(f.id) instanceof Set ? map.get(f.id) : [])], edits = named(dropbox.writers);
      const one = (who, access) => ({ access_type: { ".tag": access }, user: { account_id: accountId(who), email: who, display_name: who === dropbox.account.email ? dropbox.account.name : who, same_team: false }, is_inherited: false });
      return json(200, { users: [one(f.owner, "owner"), ...edits.filter((e) => e !== f.owner).map((e) => one(e, "editor")),
        ...named(dropbox.readers).filter((e) => !edits.includes(e) && e !== f.owner).map((e) => one(e, "viewer"))], groups: [], invitees: [] });
    },
    "files/upload"(arg, { email, body }) {
      const at = reached(arg.path, email), mode = typeof arg.mode === "string" ? arg.mode : arg.mode?.[".tag"] ?? "add", f = at?.item;
      if (arg.content_hash && arg.content_hash !== contentHash(body)) return refused("content_hash_mismatch");
      if (!at) return refused("path/not_found");
      if (!f && !at.into && arg.path.startsWith("/")) {
        // the folders a path names that are not there yet are made on the way, as Dropbox makes them
        const parts = arg.path.split("/").slice(1, -1);
        let into = dropbox.files.find((g) => !g.parent && !g.trashed && g.name.toLowerCase() === parts[0]?.toLowerCase() && mounted(g, email)) ?? (parts.length ? dropbox.folder({ name: parts[0], owner: email }) : null);
        for (const p of parts.slice(1)) into = under(into, [p]) ?? dropbox.folder({ name: p, parent: into.id });
        at.into = into;
      }
      if (!f && !at.into) return refused("path/not_found");
      if (f?.folder) return refused("path/conflict/folder", { reason: { ".tag": "conflict" } });
      if (!["owner", "editor"].includes(accessOf(f ?? at.into, email))) return refused("path/no_write_permission");
      if (!f && arg.path.startsWith("id:") && !arg.path.includes("/")) return refused("path/not_found");
      if (!f) { const g = dropbox.file({ name: at.name, parent: at.into.id, bytes: body }); return json(200, meta(g, email)); }
      // the same contents again are no conflict, and make no new version
      if (contentHash(f.bytes) === contentHash(body) && !arg.strict_conflict) return json(200, meta(f, email));
      if (mode === "add" || (mode === "update" && (arg.mode.update ?? arg.mode.rev) !== f.rev)) return refused("path/conflict/file");
      dropbox.write(f, body);
      return json(200, meta(f, email));
    },
    "files/create_folder_v2"(arg, { email }) {
      if (!/^(\/|ns:)/.test(arg.path)) return badRequest('Error in call to API function "files/create_folder_v2": request body: path: did not match pattern');
      const at = reached(arg.path, email);
      if (!at?.into && !at?.item) return refused("path/not_found");
      if (at.item) return refused(`path/conflict/${at.item.folder ? "folder" : "file"}`);
      if (!["owner", "editor"].includes(accessOf(at.into, email))) return refused("path/no_write_permission");
      const { ".tag": _, ...metadata } = meta(dropbox.folder({ name: at.name, parent: at.into.id }), email);
      return json(200, { metadata });
    },
    "files/delete_v2"(arg, { email }) {
      const f = reached(arg.path, email)?.item;
      if (!f) return refused("path_lookup/not_found");
      if (!["owner", "editor"].includes(accessOf(f, email))) return refused("path_write/no_write_permission");
      f.trashed = true;
      return json(200, { metadata: meta(f, email) });
    },
  };

  // the code the window gave, for a token: only with the verifier whose sum the window was asked with
  function token(form) {
    const code = dropbox.codes.get(form.get("code"));
    const bad = (error, error_description) => json(400, { error, error_description });
    if (form.get("grant_type") !== "authorization_code") return bad("unsupported_grant_type", "grant type is not supported");
    if (!code) return bad("invalid_grant", "code doesn't exist or has expired");
    dropbox.codes.delete(form.get("code"));
    if (form.get("client_id") !== code.client_id) return bad("invalid_client", "client_id does not match");
    if (form.get("redirect_uri") !== code.redirect_uri) return bad("invalid_grant", "redirect_uri mismatch");
    if (digest(form.get("code_verifier") ?? "").toString("base64url") !== code.code_challenge) return bad("invalid_grant", "invalid code verifier");
    return json(200, dropbox.issue());
  }

  async function answer(req, call) {
    if (req.url === TOKEN) return token(new URLSearchParams(req.body?.toString() ?? ""));
    const [host, scope] = ROUTES[call.route] ?? [];
    if (!host || !req.url.startsWith(`https://${host}.dropboxapi.com/2/`)) return badRequest(`Unknown API function: "${call.route}"`);
    if (req.method !== "POST") return badRequest(`Error in call to API function "${call.route}": Your request's HTTP request method is "${req.method}". This function only accepts the HTTP request method "POST".`);
    const type = req.headers["content-type"] ?? "";
    if (host === "api" && !/^application\/json\b/.test(type)) return badRequest(`Error in call to API function "${call.route}": Bad HTTP "Content-Type" header: "${type}".`);
    if (call.route === "files/upload" && type !== "application/octet-stream") return badRequest(`Error in call to API function "files/upload": Bad HTTP "Content-Type" header: "${type}".`);
    if (call.arg === undefined) return badRequest(`Error in call to API function "${call.route}": could not decode input as JSON`);
    const held = dropbox.tokens.get(call.token);
    if (!held) return json(401, { error_summary: "invalid_access_token/", error: { ".tag": "invalid_access_token" } });
    if (held.until <= Date.now()) return json(401, { error_summary: "expired_access_token/", error: { ".tag": "expired_access_token" } });
    if (!held.scopes.split(" ").includes(scope)) return json(401, { error_summary: "missing_scope/", error: { ".tag": "missing_scope", required_scope: scope } });
    return HANDLERS[call.route](call.arg ?? {}, { email: held.email, range: req.headers.range, body: req.body ?? Buffer.alloc(0) });
  }

  return async function respond(req) {
    if (req.method === "OPTIONS") return { status: 200, headers: CORS };
    const route = new URL(req.url).pathname.replace(/^\/2\//, ""), sent = ROUTES[route]?.[0] === "content" ? req.headers["dropbox-api-arg"] : req.body?.toString();
    const parsed = () => { try { return sent === "null" ? null : JSON.parse(sent); } catch { return undefined; } };
    const call = { route, arg: req.url === TOKEN ? null : parsed(), kind: req.url === TOKEN ? "token" : ROUTES[route]?.[2] ?? "unknown",
      token: (req.headers.authorization || "").match(/^Bearer (.+)$/)?.[1] ?? null, range: req.headers.range ?? null, status: undefined, began: dropbox.tick() };
    dropbox.calls.push(call); dropbox.inflight++;
    await dropbox.hold(call);
    try {
      if (dropbox.outage === "down" || (dropbox.outage === "writes" && call.kind === "write") || dropbox.fails(call)) return null;
      const answered = dropbox.outage === "throttled" && call.kind !== "token"
        ? json(429, { error_summary: "too_many_requests/", error: { reason: { ".tag": "too_many_requests" }, retry_after: dropbox.retryAfter } }, { "retry-after": String(dropbox.retryAfter) })
        : await answer(req, call);
      call.status = answered.status;
      return answered;
    } finally { dropbox.inflight--; call.answered = dropbox.tick(); }
  };
}

// The window: where the page sent it, and where it goes from there, back to the site with a code or a refusal. Its answers keep the
// window from reaching the page that opened it, as Dropbox's do. {status, headers, contentType, body}
export function windowAnswers(dropbox, url) {
  const q = new URL(url).searchParams, asked = Object.fromEntries(q);
  dropbox.asked.push(asked);
  const page = (status, body) => ({ status, headers: { "cross-origin-opener-policy": "same-origin-allow-popups" }, contentType: "text/html", body });
  if (asked.client_id !== APP_KEY) return page(400, "Invalid client_id");
  // the addresses the app names for the way back: the site's own, which in a test is this machine's
  if (!/^(https:\/\/(www\.)?rauntruth\.com|http:\/\/(localhost|127\.0\.0\.1):\d+)\/connected$/.test(asked.redirect_uri ?? "")) return page(400, "Invalid redirect_uri");
  if (asked.response_type !== "code" || asked.code_challenge_method !== "S256" || !asked.code_challenge) return page(400, "Invalid request");
  if (dropbox.answer === "waits") return page(200, "<title>Dropbox</title><p>Sign in to Dropbox");
  if (dropbox.answer === "closed") return page(200, "<title>Dropbox</title><script>window.close()</script>");
  const back = new URL(asked.redirect_uri);
  if (asked.state) back.searchParams.set("state", asked.state);
  if (dropbox.answer === "deny") { back.searchParams.set("error", "access_denied"); back.searchParams.set("error_description", "The user chose not to give your app access to their Dropbox account."); } else {
    const code = `fake-code-${dropbox.asked.length}`;
    dropbox.codes.set(code, asked); back.searchParams.set("code", code);
  }
  return { status: 302, headers: { location: back.href, "cross-origin-opener-policy": "same-origin-allow-popups" }, contentType: "text/html", body: "" };
}

export async function fakeDropbox(ctx, world, outside) {
  const dropbox = dropboxIn(world), respond = dropboxAnswers(dropbox);
  outside.route((u) => DROPBOX.test(u.href), async (route) => {
    const req = route.request();
    const answer = await respond({ method: req.method(), url: req.url(), headers: req.headers(), body: req.postDataBuffer() });
    return answer ? route.fulfill(answer) : route.abort("failed");
  });
  // the page of the site it comes back to, at the address the site's host serves it at
  outside.route((u) => u.pathname === "/connected", (route) => route.fulfill({ contentType: "text/html", body: fs.readFileSync(CONNECTED) }));
  outside.route((u) => u.href.startsWith(WINDOW), (route) => route.fulfill(windowAnswers(dropbox, route.request().url())));
}
