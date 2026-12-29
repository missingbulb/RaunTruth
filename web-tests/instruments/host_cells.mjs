// How it works: sets a change to the package host's reach (the jsDelivr fake down, blocked, offline), runs the body that
// makes the page load from a site, lifts it, and proves the cell from the fake's answers and what the page shows; the
// census reads the claims off the calls' string arguments.
// req/checks/host-matrix: a test's claim on one cell of the package host's matrix, proven as it is made. A cell is a place
// the shell loads from the host (hostLoad("<site>", ...)) and a pair of what the service worker holds and a change to the
// host's reach on which the table (host_matrix.json) says the load fails; a test claims it inside hostCovering(), which
// sets the change, runs the body that makes the page load from that site, lifts the change, and shows that the host met
// the change (a request the jsDelivr fake answered as the change says; offline, none answered) and that the page showed the
// failure as shown.by() reads it; offline, the host met it if the page asked it anything at all. The census (dev/tools/build/host_census.py) reads the claims off the calls, so each names
// its site, held thing and change as strings written there.
//   await hostCovering(page, "heif", "uncached", "down", async () => { ...what makes the page load it... }, { shown: { by: async () => ... } });
// A claim made inside another's body, of the same change on the same page, claims a second site on the one load: the
// change stays set until the outer claim lifts it.
//   await unsupportedHostCell("heif", "uncached", "down", 1700, "why the owner does not support it", async () => { ...checks of how it behaves today... });
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../checks.mjs";
import { BLOBS_READ_OFFLINE } from "../engine.mjs";
import { cdnCalls, cdnReach } from "../fakes/cdn.mjs";

const HOST = "https://cdn.jsdelivr.net/";
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const HOST_MATRIX = JSON.parse(fs.readFileSync(path.join(REPO, "web-tests", "host_matrix.json"), "utf8"));

// The cell's change set on the page's context, and lifted. Where the body has the page read a file while offline and the
// engine's offline refuses the page that too, the network goes for the host alone, each request to it cut.
const set = { offline: async (ctx, on, readsFile) => { cdnReach(ctx, on ? "offline" : null); if (!readsFile || BLOBS_READ_OFFLINE) await ctx.setOffline(on, { cutting: on }); }, down: (ctx, on) => cdnReach(ctx, on ? "down" : null), blocked: (ctx, on) => cdnReach(ctx, on ? "blocked" : null) };

// the change each page's context is under, by the claim that set it
const under = new WeakMap();

// shown: { by() }: true once the page shows that the load failed; readsFile: whether body opens a file of the user's
export async function hostCovering(page, site, held, change, body, { shown, readsFile = false } = {}) {
  const cell = `${site} / ${held} x ${change}`;
  if (HOST_MATRIX.cells[held]?.[change] !== "fails") throw new Error(`host cell ${cell}: the table says no load fails there`);
  if (!set[change]) throw new Error(`host cell ${cell}: no knob makes the change "${change}"`);
  if (typeof shown?.by !== "function") throw new Error(`host cell ${cell}: a claim says how the page shows the failure`);
  const ctx = page.context(), from = cdnCalls(ctx).length, outer = under.get(ctx);
  if (outer && outer !== change) throw new Error(`host cell ${cell}: made inside a claim of the change "${outer}"`);
  // offline, the browser fails a request to the host before the fake hears of it
  const unsent = [], failing = (r) => { if (r.url().startsWith(HOST)) unsent.push(r.url()); };
  ctx.on("requestfailed", failing);
  if (!outer) { under.set(ctx, change); await set[change](ctx, true, readsFile); }
  // the host's calls while the change held: the page's going back online sets other loads going
  let value, seen = false, calls = [];
  try { value = await body(); seen = await shown.by(); } finally { calls = cdnCalls(ctx).slice(from); ctx.off("requestfailed", failing); if (!outer) { under.delete(ctx); await set[change](ctx, false, readsFile); } }
  const met = change === "offline" ? calls.every((c) => c.reach === change) && calls.length + unsent.length > 0 : calls.some((c) => c.reach === change);
  check(met, `host cell ${cell}: the host met the change`, { calls: calls.map((c) => `${c.reach ?? "answered"} ${c.href}`), unsent });
  check(seen, `host cell ${cell}: the page shows the load failed`);
  return value;
}

// A cell the owner declared unsupported, recorded as how it behaves today: body's own checks say it
export async function unsupportedHostCell(site, held, change, issue, why, body) {
  if (HOST_MATRIX.cells[held]?.[change] !== "fails") throw new Error(`unsupported host cell ${site} / ${held} x ${change}: the table says no load fails there`);
  if (!Number.isInteger(issue) || issue <= 0 || !String(why ?? "").trim()) throw new Error(`unsupported host cell ${site} / ${held} x ${change}: it names its issue and why`);
  console.log(`unsupported host cell ${site} / ${held} x ${change} (#${issue}: ${why}), as it behaves today:`);
  return body();
}
