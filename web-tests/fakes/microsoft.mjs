// Microsoft, as the page tests' fake of it: its sign-in window and token address (login.microsoftonline.com) and its files' address
// (graph.microsoft.com), answering as its documents say they do (learn.microsoft.com/graph), one for a browser's every context. It holds
// folders and files as the Dropbox fake does, so that world.mjs says both alike (foldersOn), and what it answers of them is OneDrive's own: an
// item is reached by its drive's id and its own, by a path under one, or by a sharing link put in letters; who opened a link for good reaches
// by the ids what is under it.
// Only the requests the site is approved to make are answered; any other is turned away as one Microsoft does not have. No address that
// needs no token is ever given (they end on 2027-04-01), and a file asked for the old way, /content, is refused.
// A test under Node, with no browser, has the same servers answer Node's fetch (microsoft_under_node.mjs).
//   const microsoft = microsoftIn(world);
//   microsoft.folder({ name, parent, owner });  a folder; one at the top is in its owner's OneDrive, by default whoever the window signs
//     in; microsoft.file({ name, parent, bytes })   each {id, name, parent, folder, bytes, eTag}, id "<drive> <item>" as the page writes it
//   microsoft.linkOf(item)                     its sharing link, open to anyone where access is "public", else to those invited
//   microsoft.writers, .readers                per folder, who its owner gave it to, to edit or to view (Sets of emails)
//   microsoft.accepted                         "<email> <item id>": the links a person opened for good
//   microsoft.account = { email, name, work }  who the window signs in; work: an organization's account, else a personal one
//   microsoft.answer = "grant" | "deny" | "closed" | "waits" | "approval";   what comes of the window: waits, nothing yet; approval, the
//     person's organization lets only its administrator approve the site
//   microsoft.issue({ email, scopes })         a live token, as the token address gives one
//   microsoft.appFolder(email), .keepsSettings(email)   the site's own folder in their OneDrive; a settings file in it
//   microsoft.revokeAll()                      every token so far refused as run out; .endSignIns() ends what renews one too, as a day does
//   microsoft.outage = null | "throttled" | "down" | "writes";   refused as too many requests, or nothing answering
//   microsoft.retryAfter = n;                  the seconds a throttled answer says to wait
//   microsoft.tellsRights = true | false;      whether an item says what its asker may do with it (viewpoint)
//   microsoft.pages = null | n;                a listing answered in parts of at most n entries
//   microsoft.hold = (call) => promise; microsoft.fails = (call) => bool;   an answer kept back; a request that fails
//   microsoft.calls                            each request: {route, method, token, status, began, answered, kind, batched}, kind "list",
//     "details", "download", "write", "sharing", "batch" or "token"; those a batch carries follow it, batched
//   microsoft.asked                            each time the window opened: its address's parameters
import crypto from "node:crypto";
import { quickXor } from "../../web/storage/quick_xor.js";

export const CLIENT_ID = "stand-in-microsoft-client";
export const MICROSOFT = /^https:\/\/(graph\.microsoft\.com|login\.microsoftonline\.com\/common\/oauth2\/v2\.0\/token)/;
export const WINDOW = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const TOKEN = "https://login.microsoftonline.com/common/oauth2/v2.0/token", GRAPH = "https://graph.microsoft.com/";
// a token's life, and that of what renews it for a page with no server, in seconds
const LIVES = 3600, DAY = 24 * 3600;
const later = (seconds) => Date.now() + seconds * 1000;
export const SCOPES = "openid profile email offline_access Files.ReadWrite";
// the headers a page on another site may read of an answer, as Microsoft names them
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "DELETE, GET, OPTIONS, POST, PUT, PATCH",
  "access-control-allow-headers": "authorization,content-type,if-match,prefer,range",
  "access-control-expose-headers": "ETag, Location, Preference-Applied, Content-Range, request-id, client-request-id, Retry-After, WWW-Authenticate" };
const PICTURED = /\.(jpe?g|png|tiff?|gif|webp|bmp)$/i;
// a listing's entries in one answer, and what one batch may carry
const PAGE = 200, BATCH_MOST = 20;

// a PNG whose upload ended early: OneDrive makes no picture of one
const cutShort = (f) => /\.png$/i.test(f.name) && !f.bytes.subarray(-12).includes("IEND");
const digest = (b) => crypto.createHash("sha256").update(b).digest();
const json = (status, body, headers = {}) => ({ status, headers: { ...CORS, ...headers }, contentType: "application/json", body: JSON.stringify(body) });
const refused = (status, code, message = code, headers) => json(status, { error: { code, message } }, headers);
const missing = () => refused(404, "itemNotFound", "The resource could not be found.");
const barred = () => refused(403, "accessDenied", "Access denied");
const drawer = (email) => digest("drive " + email).toString("hex").slice(0, 16);

const made = new WeakMap();
export const microsoftIn = (world) => { if (!made.has(world)) made.set(world, makeMicrosoft()); return made.get(world); };

function makeMicrosoft() {
  let n = 0, clock = Date.parse("2026-11-05T08:00:00Z");
  const ours = new WeakSet();
  const tick = () => new Date(clock += 1000).toISOString();
  const top = (f) => { for (let g = f; ; g = microsoft.get(g.parent)) if (!g.parent) return g; };
  const seal = (f) => { f.saves = (f.saves ?? 0) + 1; f.eTag = `"{${digest(f.id).toString("hex").slice(0, 32).toUpperCase()}},${f.saves}"`; };
  const put = (f, owner) => {
    const drive = drawer(f.parent ? top({ parent: f.parent }).owner : owner);
    f.id ??= `${drive} ${drive.toUpperCase()}!s${digest(`item ${++n}`).toString("hex").slice(0, 32)}`;
    f.made = f.modified = tick();
    if (!f.parent) f.owner = owner;
    seal(f); microsoft.files.push(f); ours.add(f);
    return f;
  };
  const microsoft = {
    // whether an item is of this OneDrive, one deleted from it too
    holds: (item) => ours.has(item),
    files: [], readers: new Map(), writers: new Map(), viewOnly: new Set(), hidden: new Set(), linkEdit: new Set(), accepted: new Set(),
    account: { email: "ada@acme.example", name: "Ada Lovelace", work: false }, answer: "grant", tokens: new Map(), renewals: new Map(), codes: new Map(),
    tellsRights: true, outage: null, retryAfter: 1, pages: null, hold: () => null, fails: () => false, calls: [], asked: [], inflight: 0, tick, top,
    get: (id) => microsoft.files.find((f) => f.id === id),
    folder: ({ id, name, parent = null, owner = microsoft.account.email } = {}) => put({ id, name, parent, folder: true, revisions: [] }, owner),
    file: ({ id, name, parent = null, bytes = Buffer.alloc(0) } = {}) => put({ id, name, parent, folder: false, bytes: Buffer.from(bytes), revisions: [] }, microsoft.account.email),
    // new contents for a file, the page's or anyone's
    write(f, bytes, by) { f.revisions.push({ eTag: f.eTag, bytes: f.bytes }); f.bytes = Buffer.from(bytes); f.modified = tick(); f.by = by; seal(f); },
    // its links, each an address of its own: the one its owner made first, and one made to be open to anyone since
    links: (f) => [...(f.unlinked ? [] : [{ id: "link-1", n: 1, open: above(f).find((g) => g.access)?.access === "public" && !above(f).some((g) => microsoft.hidden.has(g.id)), edits: microsoft.linkEdit.has(f.id) }]), ...(f.later ?? [])],
    addressOf: (f, link) => `https://1drv.ms/${f.folder ? "f" : "i"}/c/${f.id.split(" ")[0]}/${digest(`link ${link.n} ${f.id}`).toString("base64url").slice(0, 42)}`,
    linkOf: (f) => `${microsoft.addressOf(f, { n: 1 })}?e=${digest(f.id).toString("hex").slice(0, 6)}`,
    writableBy(folder, ...emails) { const id = folder.id ?? folder; microsoft.writers.set(id, new Set([...(microsoft.writers.get(id) ?? []), ...emails])); return folder; },
    writableByAnyone(folder) { microsoft.writers.set(folder.id ?? folder, { has: () => true }); return folder; },
    viewableOnly(folder) { microsoft.viewOnly.add(folder.id ?? folder); return folder; },
    sharedWithUserAlone(folder) { microsoft.hidden.add(folder.id ?? folder); return folder; },
    issue({ email = microsoft.account.email, name = microsoft.account.name, scopes = SCOPES, until = later(DAY) } = {}) {
      const access_token = `fake.access.${++n}`, refresh_token = `fake-renewal-${n}`;
      microsoft.tokens.set(access_token, { email, scopes, until: later(LIVES) });
      microsoft.renewals.set(refresh_token, { email, name, scopes, until });
      const claims = { aud: CLIENT_ID, tid: digest("tenant " + email.split("@")[1]).toString("hex").slice(0, 32), oid: digest("person " + email).toString("hex").slice(0, 32), name, email, preferred_username: email };
      const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      return { token_type: "Bearer", scope: scopes, expires_in: LIVES, access_token, refresh_token, refresh_token_expires_in: Math.floor((until - Date.now()) / 1000), id_token: `${part({ alg: "RS256" })}.${part(claims)}.c2lnbmVk` };
    },
    revokeAll() { for (const t of microsoft.tokens.values()) t.until = 0; },
    endSignIns() { microsoft.revokeAll(); for (const t of microsoft.renewals.values()) t.until = 0; },
  };
  // the folder a site keeps its own files in, in a person's OneDrive, made as it is first asked for
  microsoft.appFolder = (email) => {
    const at = (name, parent) => microsoft.files.find((f) => f.folder && !f.trashed && f.name === name && f.parent === (parent?.id ?? null) && (parent || f.owner === email)) ?? microsoft.folder({ name, parent: parent?.id, owner: email });
    return at("RaunTruth", at("Apps"));
  };
  // a settings file there, as someone who signed in here before has
  microsoft.keepsSettings = (email) => { const into = microsoft.appFolder(email), name = "rauntruth-settings.json"; if (!microsoft.files.some((f) => f.parent === into.id && f.name === name)) microsoft.file({ name, parent: into.id, bytes: Buffer.from("{}") }); };
  const above = (f) => { const all = []; for (let g = f; g; g = microsoft.get(g.parent)) all.push(g); return all; };
  microsoft.above = above;
  return microsoft;
}

// What Microsoft answers a request, whoever carries it, a browser's route or Node's fetch: respond({method, url, headers, body}),
// headers lower-case and body a Buffer or null, gives {status, headers, contentType, body}, or null for a request that fails
export function microsoftAnswers(microsoft) {
  const { above, get, top } = microsoft;
  const kids = (f) => microsoft.files.filter((g) => g.parent === f.id && !g.trashed);
  const gone = (f) => !f || above(f).some((g) => g.trashed);
  const nearest = (map, f) => { const g = above(f).find((x) => map.has(x.id)); return g ? map.get(g.id) : null; };
  // what an account may do with an item: "owner", "write", "read" or null
  function rightsOf(f, email) {
    const own = top(f).owner === email, edits = nearest(microsoft.writers, f), given = edits?.has(email) || above(f).some((g) => microsoft.readers.get(g.id)?.has(email));
    const through = above(f).some((g) => microsoft.accepted.has(`${email} ${g.id}`) && microsoft.links(g).some((l) => l.open));
    if (above(f).some((g) => microsoft.viewOnly.has(g.id))) return own || given || through ? "read" : null;
    if (own) return microsoft.writers.has(f.id) && !edits.has(email) && f.parent ? "read" : "owner";
    return edits?.has(email) ? "write" : given || through ? "read" : null;
  }
  const may = (f, email) => ["owner", "write"].includes(rightsOf(f, email));
  const under = (f, parts) => { for (const p of parts) f = f && kids(f).find((g) => g.name.toLowerCase() === p.toLowerCase()); return f ?? null; };
  // the item a link put in letters names; or how Microsoft refuses it
  function linked(sealed, email) {
    const said = sealed.startsWith("u!") ? Buffer.from(sealed.slice(2), "base64url").toString().split("?")[0] : "";
    for (const f of microsoft.files) for (const link of microsoft.links(f)) {
      if (said !== microsoft.addressOf(f, link)) continue;
      if (gone(f)) return { no: missing() };
      return link.open || rightsOf(f, email) ? { f, link } : { no: barred() };
    }
    return { no: missing() };
  }
  // an item as Microsoft tells of it
  function told(f, email, q) {
    const [driveId, id] = f.id.split(" "), over = f.parent ? f.parent.split(" ")[1] : driveId.toUpperCase() + "!root";
    const all = { id, name: f.name, size: f.folder ? 0 : f.bytes.length, eTag: f.eTag, cTag: f.eTag.replace("{", "c:{"), createdDateTime: f.made, lastModifiedDateTime: f.modified,
      lastModifiedBy: { user: { displayName: f.by ?? top(f).owner, email: f.by ?? top(f).owner } }, parentReference: { driveId, id: over, driveType: "personal" }, webUrl: `https://onedrive.live.com/?id=${encodeURIComponent(id)}&cid=${driveId}`,
      ...(f.folder ? { folder: { childCount: kids(f).length } } : { file: { mimeType: "application/octet-stream", hashes: { quickXorHash: quickXor(new Uint8Array(f.bytes)) } } }) };
    const wanted = q?.get("$select")?.split(",");
    // what the asker may do with it is told only where it is asked for
    if (wanted?.includes("viewpoint") && microsoft.tellsRights) all.viewpoint = { accessOperations: { canRead: true, canUpdate: may(f, email), canDelete: may(f, email), ...(f.folder ? { canCreateFile: may(f, email), canCreateFolder: may(f, email) } : {}) } };
    const kept = wanted ? Object.fromEntries(Object.entries(all).filter(([k]) => k === "id" || wanted.includes(k))) : all;
    if (q?.get("$expand") === "children" && f.folder) Object.assign(kept, part(f, email, 0, "children", "children@odata.nextLink"));
    return kept;
  }
  // a folder's entries from one on, and where the rest are asked for
  function part(f, email, from, as = "value", rest = "@odata.nextLink", q) {
    const most = microsoft.pages ?? PAGE, all = kids(f), [drive, id] = f.id.split(" ");
    return { [as]: all.slice(from, from + most).map((g) => told(g, email, q)), ...(from + most < all.length ? { [rest]: `${GRAPH}beta/drives/${drive}/items/${encodeURIComponent(id)}/children?$skiptoken=${from + most}` } : {}) };
  }
  // whom an item is shared with: all of it to its owner, to anyone else only what is theirs
  function shares(f, email) {
    const one = (who, roles, k) => ({ id: `person-${k}-${who}`, roles, grantedToV2: { user: { id: digest(who).toString("hex").slice(0, 16), displayName: who === microsoft.account.email ? microsoft.account.name : who, email: who } } });
    const named = (map) => [...new Set(above(f).flatMap((g) => (map.get(g.id) instanceof Set ? [...map.get(g.id)] : [])))];
    const own = top(f).owner, edits = named(microsoft.writers).filter((e) => e !== own), views = named(microsoft.readers).filter((e) => e !== own && !edits.includes(e));
    const people = [one(own, ["owner"], 0), ...edits.map((e) => one(e, ["write"], 1)), ...views.map((e) => one(e, ["read"], 2))];
    if (own !== email) return people.filter((p) => p.grantedToV2.user.email === email);
    return [...people, ...above(f).flatMap((g) => microsoft.links(g).map((l) => shareOf(g, l, g !== f)))];
  }
  const shareOf = (f, l, inherited) => ({ id: `${l.id}-${f.id.split(" ")[1]}`, roles: [l.edits ? "write" : "read"], shareId: "u!" + Buffer.from(microsoft.addressOf(f, l)).toString("base64url"),
    link: { type: l.edits ? "edit" : "view", scope: l.open ? "anonymous" : "users", webUrl: microsoft.addressOf(f, l) }, ...(inherited ? { inheritedFrom: { id: f.id.split(" ")[1] } } : {}) });
  const bytesOf = (f, range) => {
    const r = range?.match(/^bytes=(\d+)-(\d+)?$/), body = r ? f.bytes.subarray(+r[1], r[2] ? +r[2] + 1 : undefined) : f.bytes;
    return { status: r ? 206 : 200, headers: { ...CORS, "content-length": String(body.length), ...(r ? { "content-range": `bytes ${r[1]}-${+r[1] + body.length - 1}/${f.bytes.length}` } : {}) }, contentType: "application/octet-stream", body };
  };
  function put(f, into, name, { email, headers, body, q }) {
    if (!f && !into) return missing();
    if (!may(f ?? into, email)) return rightsOf(f ?? into, email) ? barred() : missing();
    if (f?.folder) return refused(409, "nameAlreadyExists");
    if (!f) return json(201, told(microsoft.file({ name, parent: into.id, bytes: body }), email));
    if (q.get("@microsoft.graph.conflictBehavior") === "fail") return refused(409, "nameAlreadyExists", "An item with the same name already exists.");
    if (headers["if-match"] && headers["if-match"] !== f.eTag) return refused(412, "resourceModified", "ETag does not match current item's value");
    microsoft.write(f, body, email);
    return json(200, told(f, email));
  }

  // what is asked of an item: what follows it in the address, by method
  function ofItem(f, into, name, tail, req) {
    const { method, email, q, headers, body, beta } = req, sent = () => { try { return JSON.parse(body.toString()); } catch { return {}; } };
    if (method === "PUT" && tail === "/content") return put(f, into, name, req);
    if (!f || !rightsOf(f, email)) return missing();
    if (method === "GET" && tail === "") return json(200, told(f, email, q));
    if (method === "GET" && tail === "/children") return f.folder ? json(200, part(f, email, +(q.get("$skiptoken") ?? 0), undefined, undefined, q)) : missing();
    if (method === "GET" && tail === "/permissions") return json(200, { value: shares(f, email) });
    if (method === "GET" && tail === "/contentStream" && beta) return f.folder ? refused(400, "invalidRequest", "Cannot open a folder") : bytesOf(f, headers.range);
    if (method === "GET" && /^\/thumbnails\/0\/(small|medium|large)\/content$/.test(tail)) return PICTURED.test(f.name) && !cutShort(f) ? { status: 200, headers: CORS, contentType: "image/png", body: f.bytes } : missing();
    if (method === "POST" && tail === "/children") {
      const { name: called, folder } = sent();
      if (!folder) return refused(400, "invalidRequest");
      if (!may(f, email)) return barred();
      return under(f, [called]) ? refused(409, "nameAlreadyExists") : json(201, told(microsoft.folder({ name: called, parent: f.id }), email));
    }
    if (method === "POST" && tail === "/createLink") {
      const { type, scope } = sent();
      if (type !== "view" || scope !== "anonymous") return refused(400, "invalidRequest");
      if (rightsOf(f, email) !== "owner") return barred();
      const had = microsoft.links(f).find((l) => l.open && !l.edits), link = had ?? { id: `link-${2 + (f.later?.length ?? 0)}`, n: 2 + (f.later?.length ?? 0), open: true, edits: false };
      if (!had) f.later = [...(f.later ?? []), link];
      return json(had ? 200 : 201, shareOf(f, link));
    }
    if (method === "DELETE" && tail === "") { if (!may(f, email)) return barred(); f.trashed = true; return { status: 204, headers: CORS }; }
    const share = method === "DELETE" && tail.match(/^\/permissions\/(.+)$/)?.[1];
    if (share) {
      if (rightsOf(f, email) !== "owner") return barred();
      const l = microsoft.links(f).find((x) => shareOf(f, x).id === share);
      if (!l) return missing();
      if (l.n === 1) f.unlinked = true; else f.later = f.later.filter((x) => x !== l);
      return { status: 204, headers: CORS };
    }
    return refused(400, "BadRequest", "Resource not found for the segment.");
  }
  // one request to Graph past its version: {method, path, headers, body, email, beta}
  function asked(req) {
    const u = new URL(req.path, GRAPH), parts = u.pathname, q = u.searchParams, said = decodeURIComponent;
    const share = parts.match(/^\/shares\/([^/]+)\/(driveItem|permission)$/);
    if (share && req.method === "GET") {
      const at = linked(share[1], req.email);
      if (at.no) return at.no;
      if (req.headers.prefer === "redeemSharingLink" && at.link.open) microsoft.accepted.add(`${req.email} ${at.f.id}`);
      return json(200, share[2] === "permission" ? shareOf(at.f, at.link) : told(at.f, req.email, q));
    }
    const own = parts.match(/^\/me\/drive\/special\/approot:\/([^:]+):(\/.*)$/);
    if (own) { const into = microsoft.appFolder(req.email); return ofItem(under(into, [said(own[1])]), into, said(own[1]), own[2], { ...req, q }); }
    const item = parts.match(/^\/drives\/([^/]+)\/items\/([^/:]+)(?::\/([^:]+?)(?::(\/.*))?|(\/.*))?$/);
    if (!item) return refused(400, "BadRequest", "Resource not found for the segment.");
    const from = get(`${said(item[1])} ${said(item[2])}`), names = item[3]?.split("/").map(said) ?? [], tail = said(item[4] ?? item[5] ?? "");
    if (gone(from) || !rightsOf(from, req.email)) return missing();
    return ofItem(under(from, names), names.length ? under(from, names.slice(0, -1)) : null, names.at(-1), tail, { ...req, q });
  }
  const kindOf = (method, path) => (method !== "GET" ? "write" : /^\/shares\/[^/]+\/permission|\/permissions/.test(path) ? "sharing" : /children/.test(path) ? "list" : /contentStream|thumbnails/.test(path) ? "download" : "details");

  // the code the window gave, for a token: only with the verifier whose sum the window was asked with; or a day's leave to have another
  function token(form, origin) {
    const bad = (error, error_description) => json(400, { error, error_description });
    if (form.get("client_id") !== CLIENT_ID) return bad("unauthorized_client", "AADSTS700016: Application not found.");
    // the site is registered as a page with no server, whose codes are changed only from a page
    if (!origin) return bad("invalid_request", "AADSTS9002327: Tokens issued for the 'Single-Page Application' client-type may only be redeemed via cross-origin requests.");
    if (form.get("grant_type") === "refresh_token") {
      const had = microsoft.renewals.get(form.get("refresh_token"));
      return !had || had.until <= Date.now() ? bad("invalid_grant", "AADSTS700084: The refresh token was issued to a single page app (SPA), and therefore has a fixed, limited lifetime.") : json(200, microsoft.issue(had));
    }
    if (form.get("grant_type") !== "authorization_code") return bad("unsupported_grant_type", "AADSTS70003");
    const code = microsoft.codes.get(form.get("code"));
    if (!code) return bad("invalid_grant", "AADSTS70008: The provided authorization code is expired or used.");
    microsoft.codes.delete(form.get("code"));
    if (form.get("redirect_uri") !== code.redirect_uri) return bad("invalid_grant", "AADSTS500112: The reply address does not match.");
    if (digest(form.get("code_verifier") ?? "").toString("base64url") !== code.code_challenge) return bad("invalid_grant", "AADSTS501481: The Code_Verifier does not match the code_challenge.");
    return json(200, microsoft.issue({ scopes: code.scope }));
  }

  // a request logged as it is asked and answered, the servers' troubles met first
  async function logged(call, answer) {
    microsoft.calls.push(Object.assign(call, { began: microsoft.tick(), status: undefined })); microsoft.inflight++;
    await microsoft.hold(call);
    try {
      if (microsoft.outage === "down" || (microsoft.outage === "writes" && call.kind === "write") || microsoft.fails(call)) return null;
      const said = microsoft.outage === "throttled" && !["token", "batch"].includes(call.kind)
        ? refused(429, "activityLimitReached", "The request has been throttled", { "retry-after": String(microsoft.retryAfter) }) : await answer();
      call.status = said?.status;
      return said;
    } finally { microsoft.inflight--; call.answered = microsoft.tick(); }
  }
  // the several requests one carries, each answered on its own; what fails one of them fails the whole
  async function batched(req, version, email) {
    const { requests } = JSON.parse(req.body.toString());
    if (!Array.isArray(requests) || !requests.length || requests.length > BATCH_MOST) return refused(400, "BadRequest", `Number of batch request steps exceeds the maximum value of ${BATCH_MOST}.`);
    const answers = await Promise.all(requests.map(async ({ id, method, url, headers = {}, body }) => {
      const low = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
      const a = await logged({ route: url, method, kind: kindOf(method, url), token: req.token, batched: true }, () => asked({ method, path: url, headers: low, body: body && Buffer.from(JSON.stringify(body)), email, beta: version === "beta" }));
      return a && { id, status: a.status, headers: a.headers["retry-after"] ? { "Retry-After": a.headers["retry-after"] } : {}, ...(a.body ? { body: JSON.parse(a.body) } : {}) };
    }));
    return answers.every(Boolean) ? json(200, { responses: answers.reverse() }) : null;
  }

  return async function respond(req) {
    if (req.method === "OPTIONS") return { status: 200, headers: CORS };
    if (req.url === TOKEN) return logged({ route: "token", method: req.method, kind: "token", token: null }, () => token(new URLSearchParams(req.body?.toString() ?? ""), req.headers.origin));
    const [, version, rest] = req.url.match(/^https:\/\/graph\.microsoft\.com\/(v1\.0|beta)(\/.*)$/) ?? [];
    const held = (req.headers.authorization || "").match(/^Bearer (.+)$/)?.[1] ?? null, batch = rest === "/$batch";
    return logged({ route: rest ?? req.url, method: req.method, kind: batch ? "batch" : kindOf(req.method, rest ?? ""), token: held, range: req.headers.range ?? null }, () => {
      const known = microsoft.tokens.get(held);
      if (!rest) return refused(400, "BadRequest");
      if (!known || known.until <= Date.now()) return refused(401, "InvalidAuthenticationToken", known ? "Lifetime validation failed, the token is expired." : "IDX14100: JWT is not well formed.");
      if (!known.scopes.split(" ").includes("Files.ReadWrite")) return barred();
      if (batch) return req.method === "POST" ? batched({ ...req, token: held }, version, known.email) : refused(405, "BadRequest");
      return asked({ method: req.method, path: rest, headers: req.headers, body: req.body ?? Buffer.alloc(0), email: known.email, beta: version === "beta" });
    });
  };
}

// The window: where the page sent it, and where it goes from there, back to the site with a code or a refusal. Its answers keep the
// window from reaching the page that opened it, as Microsoft's do. {status, headers, contentType, body}
export function windowAnswers(microsoft, url) {
  const q = new URL(url).searchParams, asked = Object.fromEntries(q);
  microsoft.asked.push(asked);
  const page = (status, body) => ({ status, headers: { "cross-origin-opener-policy": "same-origin" }, contentType: "text/html", body });
  if (asked.client_id !== CLIENT_ID) return page(400, "AADSTS700016: Application not found.");
  // the addresses the app names for the way back: the site's own, which in a test is this machine's
  if (!/^(https:\/\/(www\.)?rauntruth\.com|http:\/\/(localhost|127\.0\.0\.1):\d+)\/connected$/.test(asked.redirect_uri ?? "")) return page(400, "AADSTS50011: The redirect URI does not match.");
  if (asked.response_type !== "code" || asked.response_mode !== "query" || asked.code_challenge_method !== "S256" || !asked.code_challenge) return page(400, "AADSTS900144: Invalid request.");
  if (microsoft.answer === "waits") return page(200, "<title>Microsoft</title><p>Sign in");
  if (microsoft.answer === "closed") return page(200, "<title>Microsoft</title><script>window.close()</script>");
  const back = new URL(asked.redirect_uri), say = (/** @type {Record<string, string>} */ o) => { for (const [k, v] of Object.entries(o)) back.searchParams.set(k, v); };
  if (asked.state) say({ state: asked.state });
  if (microsoft.answer === "deny") say({ error: "access_denied", error_description: "AADSTS65004: User declined to consent to access the app." });
  else if (microsoft.answer === "approval") say({ error: "access_denied", error_description: "AADSTS90094: The grant requires admin permission." });
  else { const code = `fake-code-${microsoft.asked.length}`; microsoft.codes.set(code, asked); say({ code }); }
  return { status: 302, headers: { location: back.href, "cross-origin-opener-policy": "same-origin" }, contentType: "text/html", body: "" };
}

export async function fakeMicrosoft(ctx, world, outside) {
  const microsoft = microsoftIn(world), respond = microsoftAnswers(microsoft);
  outside.route((u) => MICROSOFT.test(u.href), async (route) => {
    const req = route.request();
    const answer = await respond({ method: req.method(), url: req.url(), headers: { origin: "the page", ...req.headers() }, body: req.postDataBuffer() });
    return answer ? route.fulfill(answer) : route.abort("failed");
  });
  outside.route((u) => u.href.startsWith(WINDOW), (route) => route.fulfill(windowAnswers(microsoft, route.request().url())));
}
