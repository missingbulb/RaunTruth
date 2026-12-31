// Google's sign-in, as the page tests' fake of it, one for a browser's every context: the sign-in script's token
// client, the account's details, and the settings file the page keeps in the user's Drive app folder. It owns the tokens: one it issued or a test registered
// is live until it runs out or is revoked, and the Drive fake asks it whose a token is.
//   const google = signIn(ctx);
//   google.answer = "grant" | "deny" | "blocked" | "closed";   what Google's window says next
//   google.answerAfter = () => promise;                        Google's window answering once it settles, not at once
//   google.withhold = [scope];                                 scopes Google leaves out of the token, their boxes unticked
//   google.nextToken = "renewed-token";                        the token it grants next, a fresh one if unset
//   google.hold = (write) => promise;                          a write to the app folder answered once it settles
//   google.holdRead = (read) => promise;                       a read of the app folder answered once it settles: read
//     {find: true} the lookup of the settings file by its name, {find: false} the file's own body; its token, the
//     asking device's
//   google.holdAccount = () => promise;                        the account's details answered once it settles
//   const record = google.signedIn({ email, name, scopes, token, until });   a token made live, and the page's own
//     record of a sign-in (its rauntruth-google-sign-in key) to seed
//   google.asked, google.scriptLoads, google.calls, google.settings   what the page asked for ("METHOD url" for each
//     call), and the app folders' files ({id, owner, name, parents, body}, a test may change one's body)
//   google.next()                                              resolves at the page's next call to Google's APIs, or
//                                                              as a write to the app folder lands
//   google.answersAs({ email, name, picture });                who Google's window signs in next, picture the address
//                                                              of theirs, or null for none
//   google.savedSettings(email, { key: "value" });            the settings file the user's app folder holds, as
//     another device left it; null: none
//   google.revokeAll();                                        every token so far refused from now on
//   google.pages = null | n;                                   the app folder's listing answered in pages, as the Drive
//     fake's pages knob says
import { paged } from "./google_drive.mjs";

const GSI = "https://accounts.google.com/gsi/client";
const USER_INFO = "https://openidconnect.googleapis.com/v1/userinfo";
const APP = "appDataFolder";
export const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, range",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE" };
export const SCOPES = "openid email profile https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file";

// when a token issued now runs out, as Google's do
const anHourOn = () => Date.now() + 3599e3;

const fakes = new WeakMap();
export const signIn = (ctx) => fakes.get(ctx);

// whose a live token is, {email, scopes}, or null: for the Drive fake
export const holder = (ctx, token) => holderIn(fakes.get(ctx), token);
// the same, of a sign-in itself
export const holderIn = (google, token) => {
  const t = google?.tokens.get(token);
  return t && !t.revoked && t.until > Date.now() ? t : null;
};

// a request's bearer token, or null
export const bearer = (req) => (req.headers().authorization || "").match(/^Bearer (.+)$/)?.[1] ?? null;
export const json = (route, status, body, headers = {}) =>
  route.fulfill({ status, headers: { ...CORS, ...headers }, contentType: "application/json", body: JSON.stringify(body) });

// a multipart body's parts: the metadata and the file's bytes
export const multipart = (req) => parts(req.postDataBuffer(), req.headers()["content-type"]);
// the same, of a body's bytes and its content type
export function parts(body, contentType) {
  const boundary = "--" + contentType.match(/boundary=(.+)$/)[1];
  const parts = [];
  for (let at = body.indexOf(boundary); at >= 0; ) {
    const end = body.indexOf(boundary, at + boundary.length);
    if (end < 0) break;
    const part = body.subarray(at + boundary.length, end), head = part.indexOf("\r\n\r\n");
    parts.push(part.subarray(head + 4, part.length - 2));
    at = end;
  }
  return { metadata: JSON.parse(parts[0].toString()), bytes: Buffer.from(parts[1] || []) };
}

// the script the page loads: initTokenClient's client asks this fake what Google's window answers, and keeps in the
// page, as window.tokenClient, what it was made with and asked. Its window opens as Google's script opens it, within
// the call, through window.open, named and sized as Google's and centred on the screen, and closes once it answered
const SCRIPT = `(() => {
  const g = (window.google ||= {});
  let n = 0;
  const features = () => {
    const w = Math.min(500, screen.width - 40), h = Math.min(550, screen.height - 40);
    return ["toolbar=no,location=no,directories=no,status=no,menubar=no,scrollbars=no,resizable=no,copyhistory=no",
      "width=" + w, "height=" + h, "top=" + (screen.height / 2 - h / 2), "left=" + (screen.width / 2 - w / 2)].join();
  };
  g.accounts = { oauth2: { initTokenClient(o) {
    window.tokenClient = { client: o.client_id, scope: o.scope, asked: [] };
    return { requestAccessToken(opts) {
      window.tokenClient.asked.push(opts || {});
      const win = (window.openForReal ?? window.open)("about:blank", "g_auth_token_window_" + ++n, features());
      window.__fakeSignIn({ client: o.client_id, scope: (opts && opts.scope) || o.scope, prompt: opts && opts.prompt, login_hint: opts && opts.login_hint })
        .then((a) => { win?.close(); return a.error_type ? o.error_callback && o.error_callback({ type: a.error_type }) : o.callback(a); });
    } };
  } } };
})();`;

function makeSignIn() {
  let n = 0, files = 0;
  const google = {
    account: { sub: "1001", name: "Ada Lovelace", email: "ada@acme.example", picture: null },
    answer: "grant", pages: null, answerAfter: () => null, withhold: [], nextToken: null, hold: () => null, holdRead: () => null, holdAccount: () => null,
    asked: [], scriptLoads: 0, calls: [],
    // the app folders' files, each user's own: {id, owner, name, parents, body}
    settings: [], waiting: [],
    next: () => new Promise((ok) => google.waiting.push(ok)),
    heard(call) { google.calls.push(call); for (const ok of google.waiting.splice(0)) ok(call); },
    // a write held by google.hold lands later than it was heard: whoever waits is told of that too
    landed() { for (const ok of google.waiting.splice(0)) ok(null); },
    tokens: new Map(),
    issue: () => `fake-token-${++n}`,
    // a new file's id, never one a file had before, as Drive never gives a deleted file's id again
    fileId: () => `appdatafile${String(++files).padStart(8, "0")}`,
    signedIn({ email = google.account.email, name = google.account.name, picture = null, scopes = SCOPES, token = google.issue(), until = anHourOn() } = {}) {
      google.tokens.set(token, { email, scopes, until });
      return { user: { name, email, picture }, token, until, scopes };
    },
    revokeAll() { for (const t of google.tokens.values()) t.revoked = true; },
    answersAs({ email, name = email, picture = null }) { google.account = { ...google.account, sub: `sub-${email}`, email, name, picture }; },
    savedSettings(email, record) {
      const kept = google.settings.find((f) => f.owner === email);
      // none: every one, where two devices each made one at once
      if (record === null) { for (let k = google.settings.length - 1; k >= 0; k--) if (google.settings[k].owner === email) google.settings.splice(k, 1); return; }
      if (kept) { kept.body = JSON.stringify(record); return; }
      google.settings.push({ id: google.fileId(), owner: email, name: "rauntruth-settings.json", parents: [APP], body: JSON.stringify(record) });
    },
  };
  return google;
}

// a browser's sign-in, made on first need
export const signInIn = (world) => (world.signIn ||= makeSignIn());

export async function fakeGoogleSignIn(ctx, world, outside) {
  const google = signInIn(world);
  fakes.set(ctx, google);
  await ctx.exposeBinding("__fakeSignIn", async (_, ask) => {
    google.asked.push(ask);
    await google.answerAfter();
    const errors = { deny: { error: "access_denied" }, blocked: { error_type: "popup_failed_to_open" }, closed: { error_type: "popup_closed" } };
    if (errors[google.answer]) return errors[google.answer];
    const token = google.nextToken || google.issue();
    const scope = (ask.scope || "").split(" ").filter((s) => !google.withhold.includes(s)).join(" ");
    // a renewal names its account, and Google gives the token to that account, signed in in this browser
    google.tokens.set(token, { email: ask.login_hint || google.account.email, scopes: scope, until: anHourOn() });
    return { access_token: token, expires_in: 3599, scope };
  });
  outside.route(GSI, (route) => { google.scriptLoads++; return route.fulfill({ status: 200, contentType: "text/javascript", body: SCRIPT }); });
  outside.route(USER_INFO, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    google.heard(`GET ${route.request().url()}`);
    await google.holdAccount();
    const who = holder(ctx, bearer(route.request()));
    return who ? json(route, 200, { ...google.account, email: who.email }) : json(route, 401, { error: { code: 401, message: "Invalid Credentials" } });
  });
  // the app folder, on the Drive API's own address: every other request there is the Drive fake's
  outside.route((u) => /^https:\/\/www\.googleapis\.com\/(upload\/)?drive\/v3\/files/.test(u.href), async (route) => {
    const req = route.request(), u = new URL(req.url()), method = req.method();
    const id = decodeURIComponent(u.pathname.match(/\/files\/([^/]+)$/)?.[1] || "");
    const who = holder(ctx, bearer(req));
    const file = google.settings.find((f) => f.id === id && (!who || f.owner === who.email));
    const app = u.searchParams.get("spaces") === APP || file
      || (method === "POST" && u.pathname.startsWith("/upload/") && multipart(req).metadata.parents?.includes(APP));
    if (!app) return route.fallback();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    google.heard(`${method} ${req.url()}`);
    if (!who) return json(route, 401, { error: { code: 401, message: "Invalid Credentials" } });
    if (method === "POST" || method === "PATCH") await google.hold({ method });
    if (method === "GET") await google.holdRead({ find: !id, token: bearer(req) });
    if (!id && method === "GET") {
      const name = (u.searchParams.get("q") || "").match(/name\s*=\s*'([^']+)'/)?.[1];
      return json(route, 200, paged(google.settings.filter((f) => f.owner === who.email && (!name || f.name === name)).map((f) => ({ id: f.id, name: f.name })), req.url(), google.pages));
    }
    if (method === "POST") {
      const { metadata, bytes } = multipart(req);
      const f = { id: google.fileId(), owner: who.email, name: metadata.name, parents: metadata.parents, body: bytes.toString("utf8") };
      google.settings.push(f);
      google.landed();
      return json(route, 200, { id: f.id });
    }
    if (method === "PATCH") { file.body = req.postData() || ""; google.landed(); return json(route, 200, { id: file.id }); }
    if (u.searchParams.get("alt") === "media") return route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: file.body });
    return json(route, 200, { id: file.id, name: file.name });
  });
}
