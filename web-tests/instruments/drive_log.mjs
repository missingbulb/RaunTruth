// How it works: reads the Drive fake's own log of calls, each with when it arrived and was answered on the fake's tick,
// and under Node holds every answer, releasing them a round at a time, so the rounds and what was in flight are exact
// counts compared with a recorded table, never timings.
// What a scenario asked of the Drive fake (fakes/google_drive.mjs), read off its request log: how many requests, of which
// kinds, how long the chain of requests each waiting on another's answer is, how many it had in flight at once, which it
// asked twice, and which reads ask again for what the same scenario had just written.
//   const m = await measured(drive, () => place.settings());   under Node: every answer held and released a round at a time
//     {requests, kinds, depth, peak, duplicates, calls}: depth the rounds, peak the most requests in one round; a part of a
//     batch request is its request's, never a request or a round of its own
//   readsAfterOwnWrite(drive, calls, allow)   the reads of calls that follow a write of the same calls to what they read, each
//     {read, of, after, merge?}, and each entry of allow that allowed none, {stale: why, ...}
// A read and a write meet on one aspect of a file: its content (its bytes, and its entry in its folder's listing), its
// properties, or its sharing; a read of another aspect than the one written is not a read of what was written. An entry
// of allow is {read, of, merge?, why}: read as a flag says it, of the file's name, merge where it is told apart; one with no
// why allows nothing.

import fs from "node:fs";

const turns = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
// how many turns of Node's loop with no new request end a round: past any chain of promises between an answer and the
// request it sets off
const QUIET = 200;

// a read's identity, whoever asks it: the request less the key it carries
const asked = (c) => {
  const u = new URL(c.url);
  u.searchParams.delete("key");
  u.searchParams.sort();
  return `${c.method} ${u.pathname}?${u.searchParams}${c.range ? " " + c.range : ""}`;
};
const isRead = (c) => c.kind !== "write" && c.kind !== "batch";

export async function measured(drive, run) {
  const from = drive.calls.length, gate = [], rounds = [], was = drive.hold;
  // a batch's parts are answered one after another inside its request: held, each would read as a round
  drive.hold = (call) => (call.batched ? null : new Promise((ok) => gate.push(ok)));
  let done = false;
  // a store's answer (req/shell/drive/outcomes) is waited for as its value
  const p = Promise.resolve().then(run).then((r) => (typeof r?.orThrow === "function" ? r.orThrow() : r)).finally(() => { done = true; });
  try {
    while (!done) {
      let seen = -1;
      while (!done && gate.length !== seen) { seen = gate.length; await turns(QUIET); }
      if (gate.length) { rounds.push(gate.length); gate.splice(0).forEach((ok) => ok()); } else await turns(1);
    }
    await p;
  } finally { drive.hold = was; }
  const calls = drive.calls.slice(from), own = calls.filter((c) => !c.batched), kinds = {}, times = new Map();
  for (const c of own) kinds[c.kind] = (kinds[c.kind] || 0) + 1;
  for (const c of calls.filter(isRead)) times.set(asked(c), (times.get(asked(c)) || 0) + 1);
  return { requests: own.length, kinds, depth: rounds.length, peak: Math.max(0, ...rounds),
    duplicates: [...times.values()].reduce((n, k) => n + k - 1, 0), calls };
}

// what a call writes or reads of a file: [aspect, how]
const ofWrite = (c, gone) => {
  const u = new URL(c.url);
  if (/\/permissions(\/[^/]+)?$/.test(u.pathname)) return ["sharing", c.method === "DELETE" ? "unshare" : "share"];
  if (u.pathname.startsWith("/upload/")) return ["content", c.made ? "create" : "replace"];
  if (c.made) return ["content", "folder"];
  return gone ? ["content", "trash"] : ["properties", "mark"];
};
const ofRead = (c) => {
  if (c.kind === "list") return ["content", "listing"];
  if (/\/permissions$/.test(new URL(c.url).pathname)) return ["sharing", "permissions"];
  if (c.kind === "download") return ["content", "download"];
  // whether the signed-in user may add to it, or whether the site's key alone reads it
  if (/capabilities/.test(c.fields) || c.fields === "id") return ["sharing", "access"];
  if (/appProperties/.test(c.fields)) return ["properties", "details"];
  return ["content", "details"];
};

export function readsAfterOwnWrite(drive, calls, allow = []) {
  // per file id and aspect, the write of it seen first: {id, aspect, how, at, name, parent, folder}
  const wrote = new Map(), flags = [];
  const live = calls.filter((c) => c.kind !== "batch");
  for (const [k, c] of live.entries()) {
    if (c.kind === "write") {
      const id = c.id ?? c.made, f = drive.get(id), [aspect, how] = ofWrite(c, !f);
      if (id && !wrote.has(`${id}\0${aspect}`)) wrote.set(`${id}\0${aspect}`, { id, aspect, how, at: c, name: f?.name ?? id, parent: f?.parent ?? null, folder: !!f?.folder });
      continue;
    }
    const [aspect, read] = ofRead(c), hits = [];
    if (read === "listing") {
      for (const w of wrote.values()) if (w.aspect === "content" && w.how !== "trash" && w.parent === c.parent
        && (!c.names || c.names.includes(w.name)) && (!c.foldersOnly || w.folder)) hits.push(w);
    } else if (wrote.has(`${c.id}\0${aspect}`)) hits.push(wrote.get(`${c.id}\0${aspect}`));
    for (const w of hits) {
      // a read begun before the write was answered is not what follows it
      if (!(c.began > w.at.answered)) continue;
      // a merge-read: a download of the file whose next call is a write of it
      const next = live.slice(k + 1).find((x) => x.id === w.id || x.made === w.id);
      flags.push({ read, of: w.name, after: w.how, ...(read === "download" && next?.kind === "write" ? { merge: true } : {}) });
    }
  }
  const used = new Set(), out = [];
  for (const f of flags) {
    const a = allow.find((e) => e.why && e.read === f.read && e.of === f.of && (e.merge === undefined || !!e.merge === !!f.merge));
    if (a) used.add(a); else out.push(f);
  }
  for (const a of allow) if (!used.has(a)) out.push({ stale: a.why || "an entry with no why allows nothing", read: a.read, of: a.of });
  return out;
}

// the entries of allow for a case of a page test, as own_write_reads_allowed.json lists them
const ALLOWED = JSON.parse(fs.readFileSync(new URL("../own_write_reads_allowed.json", import.meta.url), "utf8"));
export const allowedIn = (name) => ALLOWED[name] ?? [];
