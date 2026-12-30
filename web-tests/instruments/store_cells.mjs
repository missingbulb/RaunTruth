// How it works: sets a change behind the page, runs the body that makes a place ask, then proves the cell from the
// Drive fake's answers and from V8's precise-coverage count of the place's own handler (Chromium launched for it); each
// cell's engine CPU seconds are held to store_matrix_budget.json, and the census reads the claims off the calls.
// req/checks/store-matrix: a test's claim on one cell of the store matrix, proven as it is made. A cell is a place the page
// settles a store answer and one outcome past ok it handles there; a test claims it by driving the chain, something held,
// a change behind the page, the place's request, inside covering(), which then shows that the Drive fake answered as
// Table 1 (store_matrix.json) says that held thing and change are met, and that the place's own handler for that
// outcome ran, by the engine's count of the calls of that very function (Chromium, and Node; another engine runs the
// body alone). The census (dev/tools/build/store_census.py) reads the claims off the calls, so each names its site,
// held thing and change as strings written there.
//   await covering(page, "study.roles", "verdict", "offline", async () => { ...the change, then what makes the place ask... });
//   await covering(node, "truth.save", "copy", "edited", ...)   node = underNode({ drive, signIn }), for code a test runs under Node
//   await covering(page, "data.tags", "copy", "edited:reapply", async () => { ...; return () => file holds theirs and ours; })
//     a save, by what it does with a file edited elsewhere (web/formats/save_policy.js), named after the change where the place has
//     several: refused as above; one that goes through runs its ok handler, and what the body returns, called after, says
//     whether the file holds what it should
//   await unsupportedCell("study.roles", "unknown", 1700, "why the owner does not support it", async () => { ...checks of how it behaves today... });
//     in a driver whose pytest test carries the unsupported mark of the same issue (req/checks/unsupported)
// Each cell's seconds are printed as the run ends, on a `store-cells: {...}` line; the work the engine did in each cell, its
// waiting left out, is held to store_matrix_budget.json's cell_seconds, and the cells' seconds together to its total_seconds.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import v8 from "node:v8";
import { check } from "../checks.mjs";
import { countsCalls } from "../harness.mjs";
import { keptStoreSites } from "../../dev/tools/build/store_sites.mjs";

// the engines' counts of a function's calls from its first, the browser's and this process's own
countsCalls();
v8.setFlagsFromString("--no-lazy-feedback-allocation");

// STORE_MATRIX_ROOT: another tree's page, table and budget, for the test of this file on a drawn one
const REPO = process.env.STORE_MATRIX_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (name) => JSON.parse(fs.readFileSync(path.join(REPO, "web-tests", name), "utf8"));
export const MATRIX = read("store_matrix.json");
const BUDGET = read("store_matrix_budget.json");
// the outcomes past ok
export const KINDS = ["missing", "denied", "changed", "unknown"];

// What a request of operation op ({door: "read" | "write", downloads}) meets for a held thing after a change, by Table 1: an outcome's kind, "ok",
// "absorbed", "n/a", or "silent" for a case that reaches no request and that no decision gives an outcome. The census
// reads the table the same way (store_census.py's met); test_store_contract.py holds the two to each other.
export function met(held, change, op, matrix = MATRIX) {
  let cell = matrix.cells[held]?.[change] ?? "n/a";
  if (typeof cell === "object" && !("silent" in cell)) cell = (op.downloads && cell.download) || (op.each && cell.each) || (op.gates && cell.gate) || (op.made && cell.made) || (op.bare && cell.bare) || (op.past && cell.past) || (cell[op.door] ?? "n/a");
  if (typeof cell === "object" && "refuse" in cell) return cell[op.policy] ?? "by-policy";
  return typeof cell === "object" ? cell.now ?? "silent" : cell;
}

// code a test runs under Node, on the Drive fake there (fakes/google_drive_under_node.mjs), as covering's subject
export const underNode = ({ drive, signIn }) => ({ underNode: true, drive, google: signIn });

let listing = null;
const siteNamed = async (site) => {
  listing ??= await keptStoreSites(REPO);
  const found = listing.sites.filter((s) => s.literal && s.site === site);
  if (found.length !== 1) throw new Error(`store cell: ${found.length ? "more than one place" : "no place"} in the page settles as "${site}"`);
  return found[0];
};

// the coverage session of each page
const pageSessions = new WeakMap(), timed = new WeakSet();
// the seconds of work the engine did from now to the returned function's call, waiting left out: this process's own CPU
// time under Node, the CPU time of the page's tasks by Chromium's count; null where the engine has none to ask
async function working(subject) {
  if (subject.underNode) { const from = process.cpuUsage(); return async () => { const d = process.cpuUsage(from); return (d.user + d.system) / 1e6; }; }
  if (subject.context().browser()?.browserType().name() !== "chromium") return null;
  if (!pageSessions.has(subject)) pageSessions.set(subject, await subject.context().newCDPSession(subject));
  const cdp = pageSessions.get(subject);
  // the tasks' durations in the thread's own CPU time, the time it waited for a CPU left out
  if (!timed.has(cdp)) { await cdp.send("Performance.enable", { timeDomain: "threadTicks" }); timed.add(cdp); }
  const tasks = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration")?.value ?? 0;
  const from = await tasks();
  return async () => (await tasks()) - from;
}
// the engine's count of each function's calls from start() to its ran(file, [from, to]): Chromium's, by its DevTools
// protocol, or Node's own, by its inspector; null where the engine has none to ask
async function counting(subject) {
  let post, end = async () => {};
  if (subject.underNode) {
    const { Session } = await import("node:inspector/promises"), session = new Session();
    session.connect();
    post = (method, params) => session.post(method, params); end = async () => session.disconnect();
  } else {
    if (subject.context().browser()?.browserType().name() !== "chromium") return null;
    // one session a page, kept while it is open: Chromium undoes the page's network emulation, offline included, when a
    // session detaches
    if (!pageSessions.has(subject)) pageSessions.set(subject, await subject.context().newCDPSession(subject));
    const cdp = pageSessions.get(subject);
    post = (method, params) => cdp.send(method, params);
  }
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  return async () => {
    const { result } = await post("Profiler.takePreciseCoverage");
    await post("Profiler.stopPreciseCoverage");
    await end();
    // the calls of the function whose text is the file's from..to, in the script served from that file
    return (file, [from, to]) => {
      const scripts = result.filter((r) => { try { return decodeURIComponent(new URL(r.url).pathname).endsWith("/" + file); } catch { return false; } });
      return { scripts: scripts.length, calls: Math.max(0, ...scripts.flatMap((r) => r.functions).filter((f) => f.ranges[0].startOffset === from && f.ranges[0].endOffset === to).map((f) => f.ranges[0].count)) };
    };
  };
}

// whether the calls Drive got during the body hold the answer that outcome comes from, for that change
async function answeredAs(kind, change, calls, subject, google) {
  if (kind === "ok") return calls.some((c) => c.kind === "write" && c.status === 200);
  const failed = calls.filter((c) => c.answered !== undefined && c.status == null), with_ = (...statuses) => calls.some((c) => statuses.includes(c.status));
  if (kind === "missing") return with_(404) || (change === "trashed" && calls.some((c) => c.status === 200 && (/\btrashed\b/.test(c.fields) || c.unbinned)));
  if (kind === "changed") return calls.some((c) => c.status === 200 && c.method === "GET");
  // signed out, a write is refused before it is sent: nothing of the sign-in's is live, and no call went as it
  if (kind === "denied" && change === "signed-out") return with_(401) || ([...(google?.tokens.values() ?? [])].every((t) => t.revoked || t.until <= Date.now()) && !calls.some((c) => c.token && c.status === 200));
  if (kind === "denied") return with_(403);
  // a call of the site's cut, or none sent; other work's calls may be answered around it, in any order
  if (change === "offline") return (subject.underNode ? !navigator.onLine : !(await subject.evaluate(() => navigator.onLine))) && (!calls.length || calls.some((c) => c.status == null));
  return failed.length > 0 || calls.some((c) => c.status === 429 || c.status >= 500);
}

const cells = {}, works = {};
let unsupportedCells = 0;
process.on("exit", (code) => {
  if (!Object.keys(cells).length && !unsupportedCells) return;
  const total = +Object.values(cells).reduce((a, b) => a + b, 0).toFixed(3);
  console.log("store-cells: " + JSON.stringify({ cells, work: works, total, unsupported: unsupportedCells }));
  // checks.mjs's own exit hook has already run by now, so this one sets the exit code itself
  if (!check(total <= BUDGET.total_seconds, `the store cells take the budget's ${BUDGET.total_seconds} s at most together`, total) && code === 0) process.exitCode = 1;
});

export async function covering(subject, site, held, behind, body) {
  const s = await siteNamed(site), cell = `${site} / ${held} x ${behind}`, [change, named] = behind.split(":");
  const op = MATRIX.operations[s.op] ?? MATRIX.composed?.[s.op], holds = s.holds ?? op?.holds ?? [];
  if (!op || !holds.includes(held) || !(change in MATRIX.changes)) throw new Error(`store cell ${cell}: the site (op ${s.op}) holds ${holds.join(", ") || "nothing the table names"}; the census says what is wrong`);
  // a save meets an edit by its policy
  const policies = op.saves && change === "edited" ? s.policies : [], policy = named ?? (policies.length === 1 ? policies[0] : null);
  if ((policies.length || named) && !policies.includes(policy)) throw new Error(`store cell ${cell}: its policies are ${policies.join(", ") || "none"}: name one after the change`);
  const kind = met(held, change, policy ? { ...op, policy } : op), through = !!policy && kind === "ok";
  if (!through && !KINDS.includes(kind) || !s.kinds.includes(kind)) throw new Error(`store cell ${cell}: Table 1 gives it ${kind}, no outcome "${site}" handles past ok`);
  const drive = subject.underNode ? subject.drive : (await import("../fakes/google_drive.mjs")).googleDrive(subject.context());
  const google = subject.underNode ? subject.google : (await import("../fakes/google_sign_in.mjs")).signIn(subject.context());
  // the case's calls: those it makes, and those under way as it begins, a call held for it among them
  const under = drive.calls.filter((c) => c.answered === undefined), from = drive.calls.length;
  const theCase = () => [...under, ...drive.calls.slice(from)];
  const began = performance.now(), worked = await working(subject), counted = await counting(subject);
  let value, ran = null, answered = false;
  // what Drive answered read before the count ends: Chromium's ending its DevTools session lifts the page's offline
  try { value = await body(); answered = await answeredAs(kind, change, theCase(), subject, google); } finally { ran = await counted?.(); }
  const took = (performance.now() - began) / 1000, work = await worked?.(), calls = theCase();
  cells[`${site}/${held}/${behind}`] = +took.toFixed(3);
  if (work != null) works[`${site}/${held}/${behind}`] = +work.toFixed(3);
  if (!ran) { console.log(`store cell ${cell}: run with no proof, as this engine counts no calls`); return value; }
  check(answered, `store cell ${cell}: Drive answered as ${kind} comes from`, calls.map((c) => `${c.method} ${c.kind} ${c.status ?? "no answer"}`));
  const handler = s.handlers[kind] && ran(s.file, s.handlers[kind]);
  // every handler's count, so a failure says which outcome the site met instead
  const each = Object.fromEntries(Object.entries(s.handlers).map(([k, at]) => [k, ran(s.file, at)?.calls ?? null]));
  check(handler?.calls > 0, `store cell ${cell}: the ${kind} handler of "${site}" ran`, handler ? { file: s.file, scriptsSeen: handler.scripts, calls: handler.calls, each, drive: calls.map((c) => `${c.method} ${c.kind} ${c.id ?? c.parent ?? ""} ${c.status ?? "no answer"}`) } : "the handler is not written at the site");
  if (through) check(typeof value === "function" && await value(), `store cell ${cell}: what was saved elsewhere is still there, or the file is made anew from what it holds`, { returned: typeof value });
  if (work != null) check(work <= BUDGET.cell_seconds, `store cell ${cell}: within ${BUDGET.cell_seconds} s of its own work`, { work: +work.toFixed(3), took });
  return value;
}

// A cell the owner declared unsupported, recorded as how it behaves today: body's own checks say it
export async function unsupportedCell(site, kind, issue, why, body) {
  const s = await siteNamed(site);
  if (kind === "ok" || !s.kinds.includes(kind)) throw new Error(`unsupported cell ${site} / ${kind}: no outcome "${site}" handles past ok`);
  if (!Number.isInteger(issue) || issue <= 0 || !String(why ?? "").trim()) throw new Error(`unsupported cell ${site} / ${kind}: it names its issue and why the case is not supported`);
  unsupportedCells++;
  console.log(`unsupported cell ${site} / ${kind} (#${issue}: ${why}), as it behaves today:`);
  return body();
}
