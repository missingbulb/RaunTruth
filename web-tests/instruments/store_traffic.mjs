// How it works: reads each storage system's fake's own log of requests, a batch's parts apart, and says of a step of a visit how
// many it asked, of which kinds, and which reads it asked again for the same thing with nothing written between.
// What one step of a person's visit asked of a study's storage system, whichever it is, said alike for every system so that one table
// holds them side by side (req/shell/drive/systems).
//   const at = traffic(w.driveCalls);  ...the step...;  at.step()   {requests, kinds: {list: 2, ...}, again: ["list Data ×2"]}
//   named({ [id]: "Data" })            what an item is called in the table, in place of an id that differs each run

// what a request reads, whoever asks it: Drive's by its address, Dropbox's by its route and what it is asked of
const readOf = (c) => {
  if (c.route) return `${c.route} ${JSON.stringify(c.arg)}`;
  const u = new URL(c.url);
  u.searchParams.delete("key"); u.searchParams.sort();
  return `${u.pathname}?${u.searchParams}${c.range ? " " + c.range : ""}`;
};
const itemOf = (c) => String(c.route ? c.arg?.path || c.arg?.shared_link?.url || c.arg?.url || c.arg?.shared_folder_id || "" : c.parent ? `${c.parent}${c.names ? ": " + c.names.join(", ") : ""}` : c.id ?? "");
const QUIET = new Set(["write", "batch", "token", "account"]);

export function traffic(calls) {
  const names = [];
  let from = calls().length;
  return {
    named(more) { names.push(...Object.entries(more)); return this; },
    step() {
      const all = calls().slice(from);
      from += all.length;
      const say = (text) => names.reduce((t, [id, name]) => t.replaceAll(id, name), text);
      const kinds = {}, times = new Map(), again = {};
      for (const c of all) {
        if (!c.batched) kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
        // what is asked after a write may be what it changed
        if (c.kind === "write") times.clear();
        if (QUIET.has(c.kind)) continue;
        const read = readOf(c), n = (times.get(read) ?? 0) + 1, said = `${c.kind} ${say(itemOf(c))}`;
        times.set(read, n);
        if (n > 1) again[said] = (again[said] ?? 0) + 1;
      }
      return { requests: all.filter((c) => !c.batched).length, kinds: Object.fromEntries(Object.entries(kinds).sort()), again };
    },
  };
}
