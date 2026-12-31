// Draws the pictures of Google's own screens that the page's guide to them shows (web/guide-shots/), from screens.html: each as
// Google shows it to someone signing in to this site, what to click framed, the site's address under a magnifying glass. Run by
// hand when Google changes a screen or the site asks for another permission.
//   node dev/tools/google_guide/make_images.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.join(HERE, "..", "..", "..");
const { chromium } = createRequire(path.join(REPO, "web-tests", "package.json"))("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 560 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(HERE, "screens.html")).href);
const screens = await page.$$eval(".s", (all) => all.map((s) => s.id));
if (!screens.length) throw new Error("screens.html holds no screen to draw");
for (const id of screens) {
  const png = await page.locator(`#${id}`).screenshot();
  execFileSync("python3", ["-c", "import io, sys; from PIL import Image; Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').save(sys.argv[1], 'WEBP', quality=88, method=6)",
    path.join(REPO, "web", "guide-shots", `${id}.webp`)], { input: png });
}
await browser.close();
