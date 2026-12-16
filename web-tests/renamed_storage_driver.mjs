// Drives the page (web/) in headless Chromium and checks req/shell/storage/keys-keep-names: what a device kept under
// the shell's earlier names (its browser keys, its caches and their entries' headers, the database of files opened from
// this computer) is under the site's own names once the page has opened, the earlier names gone, a name already in use
// keeping its own value; and the settings a user's Drive file holds under an earlier name are taken as theirs, saved
// back under the new one.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/renamed_storage_driver.mjs
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { idle } from "./page_until.mjs";

const { origin, server } = await serveSite({ "/web/worker.js": "", "/web/blank.html": "<!doctype html><title>blank</title>" });
const browser = await launch(pw), w = world(browser, origin);
const IMAGE = origin + "/web/drive-image/acme";

// what a device keeps, read in the page
const keptIn = (page) => page.evaluate(async (image) => {
  const local = { ...localStorage };
  const names = await caches.keys(), c = names.includes("rauntruth-images-v1") && await (await caches.open("rauntruth-images-v1")).match(image);
  const dbs = (await indexedDB.databases()).map((d) => d.name);
  const handle = dbs.includes("rauntruth-file-handles-v1") && await new Promise((ok) => {
    const q = indexedDB.open("rauntruth-file-handles-v1");
    q.onsuccess = () => { const g = q.result.transaction("files").objectStore("files").get("h1"); g.onsuccess = () => { q.result.close(); ok(g.result); }; };
  });
  return { local, names, dbs, handle, image: c && { bytes: [...new Uint8Array(await c.arrayBuffer())], name: c.headers.get("x-rauntruth-name"), old: c.headers.get("x-nor-name") },
    theme: document.documentElement.dataset.theme };
}, IMAGE);

try {
  w.site.withGoogle();

  const device = w.device().kept()
    .keeps({ "nor-theme": "dark", "nor-resources": "\"auto\"", "rauntruth-resources": "\"open\"" })
    .keepsCached("nor-images-v1", [{ url: IMAGE, bytes: [1, 2, 3], headers: { "x-nor-name": "acme.png" } }])
    .keepsDatabase("nor-file-handles-v1", "files", [["h1", { name: "acme.tif" }]]);
  // second-visit-in-test: what a device kept before this release is the case, so a first visit lets it be kept
  const first = await device.visits("/web/blank.html", { until: "none" });
  await first.evaluate(() => window.worldCached);
  const page = await device.visits("/web/teststudy", { until: "title", in: first });
  await idle(page);
  const k = await keptIn(page);
  check(k.local["rauntruth-theme"] === "dark" && k.theme === "dark" && !("nor-theme" in k.local), "a browser key is under the site's name, and the page opens on it", k);
  check(k.local["rauntruth-resources"] === "\"open\"" && !("nor-resources" in k.local), "a name already in use keeps its own value, the earlier one gone", k.local);
  check(k.image?.bytes?.join() === "1,2,3" && k.image.name === "acme.png" && k.image.old === null && !k.names.includes("nor-images-v1"),
    "a kept image is in the site's cache, its headers under the site's names, the earlier cache gone", k);
  check(k.handle?.name === "acme.tif" && !k.dbs.includes("nor-file-handles-v1"), "a file opened from this computer is in the site's database, the earlier one gone", k);
  await device.close();

  const ada = w.user("ada@acme.example").savedSettings({ "nor-theme": "dark", "nor-motion": "true" });
  const hers = w.device().signedInAs(ada, { unsaved: ["nor-motion"] }).keeps({ "nor-motion": "false" });
  const signed = await hers.opens("teststudy", { until: "title" });
  await signed.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  await idle(signed);
  const local = await signed.evaluate(() => ({ ...localStorage }));
  check(local["rauntruth-theme"] === "dark" && local["rauntruth-motion"] === "false", "Drive's settings under an earlier name are hers, a change this device had not saved kept", local);
  const saved = ada.settingsSaved();
  check(saved?.["rauntruth-motion"] === "false" && saved["rauntruth-theme"] === "dark" && !Object.keys(saved).some((n) => n.startsWith("nor-")),
    "and saved back to Drive under the site's names", saved);
  await hers.close();
} finally {
  await browser.close();
  server.close();
}
