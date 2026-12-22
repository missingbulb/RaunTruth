// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, and checks req/checks/fixed-chance:
// what the page picks at random, the tip its empty viewer opens on, is the same on every fresh device of a test.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/fixed_chance_driver.mjs ANSWERS STUDIES
import { testWorld, check, until, look } from "./world.mjs";

const [answers, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });

const firsts = [];
for (let k = 0; k < 4; k++) {
  const device = w.device(), page = await device.opens("teststudy");
  await until(page, () => document.querySelector("#idle-tip")?.dataset.tip);
  firsts.push(await look(page, () => document.querySelector("#idle-tip").dataset.tip));
  await device.close();
}
check(new Set(firsts).size === 1, "four fresh devices open the empty viewer on the same tip, the page's chance fixed", firsts);
await w.end();
