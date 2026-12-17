// A walk split into shards that run side by side, each a test case of its own: SHARD, "i/n", is the i-th of n, and
// takes the items whose place in the walk is i modulo n, so the n of them take every item once. No SHARD is the walk whole.
//   fallsTo(shard)(k)   whether the walk's k-th item is this shard's
export function fallsTo(shard = "0/1") {
  const [part, parts] = shard.split("/").map(Number);
  if (!(Number.isInteger(part) && Number.isInteger(parts) && part >= 0 && part < parts)) throw new Error(`not a shard, i/n: ${shard}`);
  return (k) => k % parts === part;
}
