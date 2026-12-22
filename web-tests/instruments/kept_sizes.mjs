// How it works: opens every Cache Storage entry inside the page and compares the content-length it records with the
// size of its body, read whole; the cost is reading every kept body.
// What the page keeps in Cache Storage, each entry against the size it records (req/shell/storage/manage): the
// entries whose content-length is missing or is not their body's size, as "cache url: header vs body".
// keptSizesWrong(page) answers [] when every entry records its size truly.
export const keptSizesWrong = (page) => page.evaluate(async () => {
  const wrong = [];
  for (const name of await caches.keys()) {
    const c = await caches.open(name);
    for (const q of await c.keys()) {
      const r = await c.match(q);
      if (!r || r.type === "opaque") continue;
      const said = r.headers.get("content-length"), body = (await r.clone().blob()).size;
      if (said === null || Number(said) !== body) wrong.push(`${name} ${q.url}: ${said} vs ${body}`);
    }
  }
  return wrong;
});

// Counts the bodies of kept entries the page reads, from now on: readBodies(page) installs the count, bodiesRead(page)
// answers it. Only a response Cache Storage handed over counts; a clone of one, as the test reads, does not.
export const readBodies = (page) => page.evaluate(() => {
  const handed = new WeakSet(), match = Cache.prototype.match;
  window.bodiesRead = 0;
  Cache.prototype.match = async function (...a) { const r = await match.apply(this, a); if (r) handed.add(r); return r; };
  for (const m of ["blob", "arrayBuffer", "text", "json", "bytes"]) {
    const was = Response.prototype[m];
    if (was) Response.prototype[m] = function (...a) { if (handed.has(this)) window.bodiesRead++; return was.apply(this, a); };
  }
});
export const bodiesRead = (page) => page.evaluate(() => window.bodiesRead);
