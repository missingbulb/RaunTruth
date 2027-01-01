// Runs the page's own Drive code (web/storage/systems/drive.js) under Node, with no browser, against the Drive fake holding a public
// folder, which the site's API key reaches, and a private one, which only the signed-in user's token reaches. Checks
// req/shell/drive/credentials: signed in, every Drive read carries the token and never the key, the private folder
// lists and its image downloads; signed out, reads carry the key alone and the private folder is refused; signed in
// with the token run out, no read falls back to the key. Then the half of req/shell/drive/throttle that is the read's
// own: a download failing while Drive still answers for the file's details is told as throttling, a whole download or
// a file's first bytes alike, and one failing with the details failing too is the error it is.
// And req/shell/drive/outcomes: a read, a save or a question refused by one of Google's limits is throttling, never a no,
// while a refusal of the account itself stays one.
// The sign-in handed to the Drive code is the test's own, holding one token and renewing none: the page's renewal
// (req/shell/drive/renewal) is a browser's, tested there.
// Exits 1 on a failed check.
//   node web-tests/drive_reads_driver.mjs
// How it works: no browser. The Drive fake under Node (fakes/google_drive_under_node.mjs) takes Node's fetch and
// the deploy's Google key, and only then are the page's Drive modules imported, as they read the key when they load.
// The test calls that code itself and reads what Drive was asked from the fake's own record of its calls.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { SCOPES } from "./fakes/google_sign_in.mjs";
import { foldersOn } from "./world.mjs";
import { check } from "./checks.mjs";

const KEY = "stand-in-key", TOKEN = "stand-in-token";
const BYTES = Buffer.from("not a picture, which no read here opens");

const { drive, signIn: google } = driveUnderNode({ apiKey: KEY });
const { drive: remote } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web", "storage", "systems", "drive.js")).href);

const folders = foldersOn(drive), png = { name: "private.png", mimeType: "image/png", bytes: BYTES };
const shared = folders.folder("Public folder").public(), own = folders.folder("Private folder").sharedWithUserAlone();
const sharedImage = shared.holds(png), ownImage = own.holds(png);

// the Drive code as a session has it: signed in with a token good for `left` ms more (negative: run out that long
// ago), or signed out (null); reads(): each Drive read it made since, {key, bearer},
// a batch request and the calls it carried each one
function session(left) {
  const who = left == null ? null : google.signedIn({ token: TOKEN, scopes: SCOPES, until: Date.now() + left });
  remote.use(who && { signedIn: () => true, forRead: async () => (who.until > Date.now() ? who.token : null), refused() {} });
  const from = drive.calls.length;
  return () => drive.calls.slice(from).map((c) => ({ key: c.key, bearer: c.token }));
}
// what a read came to: its value, or the Error it failed with
const outcome = (read) => read.orThrow().then((value) => ({ value }), (error) => ({ error }));
const names = (got) => got.value?.map((f) => f.name);

{
  const reads = session(3600e3);
  const listed = await outcome(remote.list(own.id, ".png"));
  check(names(listed)?.includes("private.png"), "signed in, a private folder the user's account can see lists", listed.error?.message);
  const got = await outcome(remote.file(ownImage.id));
  check(got.value?.bytes.byteLength === BYTES.length, "signed in, an image in the private folder downloads", got.error?.message);
  // the listing, the file's details in a batch request, and its download
  check(reads().length === 4 && reads().every((r) => r.bearer === TOKEN), "signed in, every Drive read carries the user's token", reads());
  check(reads().every((r) => r.key === null), "signed in, no Drive read carries the site's API key", reads());
}
{
  const reads = session(null);
  const pub = await outcome(remote.list(shared.id, ".png"));
  check(names(pub)?.includes("private.png"), "signed out, a public folder lists", pub.error?.message);
  const priv = await outcome(remote.list(own.id, ".png"));
  check(/refused the folder \(404\)/.test(priv.error?.message), "signed out, a private folder is refused", priv.error?.message || names(priv));
  check(reads().length === 2 && reads().every((r) => r.key === KEY && r.bearer === null), "signed out, every Drive read carries the site's API key alone", reads());
}
{
  // the token ran out an hour ago, and nothing here renews it: the sign-in answers none, as offline
  const reads = session(-3600e3);
  const got = await outcome(remote.list(shared.id, ".png"));
  check(!!got.error && reads().length === 0, "signed in with the token run out, no read falls back to the site's API key",
    { error: got.error?.message, reads: reads() });
}
{
  session(null);
  drive.outage = "throttled";
  const whole = await outcome(remote.file(sharedImage.id, "private.png")), first = await outcome(remote.head(sharedImage.id, 65536));
  check(whole.error?.throttled === true, "a download failing while the file's details answer is told as throttling", whole.error?.message);
  check(first.error?.throttled === true, "and so is a read of a file's first bytes", first.error?.message);
  drive.outage = "down";
  const down = await outcome(remote.file(sharedImage.id, "private.png"));
  check(down.error && !down.error.throttled, "one failing with the details failing too is the error it is, not throttling", down.error?.message || "it opened");
  drive.outage = null;
}
// a write whose token Google refuses names it, so that a refusal coming once a new one is in leaves that one standing
{
  const old = google.signedIn({ email: "tester@example.com" }).token, told = [];
  let now = old;
  google.tokens.get(old).revoked = true;
  const writer = remote.writer({ signedIn: () => true, token: () => now, forRead: async () => now, writes: () => true,
    refused(token) { told.push(token); now = google.signedIn({ email: "tester@example.com" }).token; } });
  const made = await outcome(writer.create(own.id, "late.json", new Blob([BYTES])));
  check(!made.error && told.length === 1 && told[0] === old, "a refused write names the token refused, and goes again with the new one", { told, error: made.error?.message });
}
// req/shell/drive/outcomes: each of Google's reasons for a limit (its Drive API's list of errors), met by every kind of request
{
  session(3600e3);
  const writer = remote.writer({ signedIn: () => true, token: () => TOKEN, forRead: async () => TOKEN, writes: () => true, refused() {} });
  const blob = () => new Blob([BYTES]), said = async (asked) => { const o = (await asked.answer()).peek(); return o.kind + (o.why ? ` (${o.why})` : ""); };
  const mine = (await writer.create(own.id, "mine.json", blob()).orThrow()).id;
  const asks = {
    "a folder's listing": () => remote.list(own.id, ".png"), "a file's checksum": () => remote.checksum(ownImage.id), "a download": () => remote.file(ownImage.id, "private.png"),
    "who a folder is shared with": () => remote.permissions(own.id), "a new file": () => writer.create(own.id, "new.json", blob()), "a save over a file": () => writer.replace(mine, blob()),
    "whether the page made a file": () => writer.ours(mine), "whether a folder may be written": () => writer.access(own.id),
  };
  for (const reason of ["rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded", "downloadQuotaExceeded", "sharingRateLimitExceeded"]) {
    drive.limit = reason;
    const got = {};
    for (const [what, ask] of Object.entries(asks)) got[what] = await said(ask());
    check(Object.values(got).every((g) => g === "unknown (throttled)"), `every kind of request refused for ${reason} is told as throttling`, got);
    // the questions answered per item, where null is "Drive did not say" and false a no
    const may = await remote.canWrite([own.id]).orThrow(), open = await remote.publicly(shared.id).orThrow();
    check(may[0] === null && open === null, `and whether a folder may be written, or is public, is not known (${reason})`, { may, open });
  }
  drive.limit = null;
  own.viewableOnly();
  const refused = { made: await said(writer.create(own.id, "refused.json", blob())), access: await said(writer.access(own.id)), may: await remote.canWrite([own.id]).orThrow() };
  check(refused.made === "denied (view)" && refused.access === "ok" && refused.may[0] === false, "a folder the account may only view is still refused as one", refused);
}
// req/checks/clean-console: every read of the store is counted as the page's work while it is under way, so a test's idle() waits for it
{
  session(null);
  const { work } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web", "base", "pending.js")).href);
  const during = {};
  for (const [read, ask] of Object.entries({ all: () => remote.all(shared.id), named: () => remote.named(shared.id, ["private.png"]) })) {
    const asked = ask();
    during[read] = work.pending;
    await outcome(asked);
  }
  check(during.all === 1 && during.named === 1, "a listing of a folder and a look for its entries by name are each counted as work while under way", during);
}

process.exit(0);
