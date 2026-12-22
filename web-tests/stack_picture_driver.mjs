// A stack's small 3D picture (web/formats/stack.js's drawVolume), in headless Chromium on a blank page of the site's: a
// channel given a depth palette is drawn in the palette's colour at the depth of its brightest point, a near blob and a
// far one apart in colour; the same channel in its own colour is that colour at every depth. Exits 1 on a failed check.
// How it works: a unit test of the page's own drawing code in the browser it draws in: it imports drawVolume and the
// palettes into a blank page of the site's, draws a made volume of two blobs (near and far) into a canvas, and reads
// the first coloured pixel of each half of its middle row back off it; no page of the site's shows such a volume.
//   node web-tests/stack_picture_driver.mjs
import { testWorld, check } from "./world.mjs";

const w = await testWorld({ serves: { "/web/blank.html": "<!doctype html><meta charset=utf-8><title>blank</title>" } });
const page = await w.device().visits("/web/blank.html", { until: "none" });

try {
  const got = await page.evaluate(async () => {
    const { drawVolume } = await import(`${location.origin}/web/formats/stack.js`);
    const { PALETTES } = await import(`${location.origin}/web/formats/depth_palettes.js`);
    // a blob on the first slice at the left, another on the last at the right, seen face on
    const Z = 8, n = 40, m = 40, vol = new Float32Array(Z * n * m);
    for (let y = 15; y < 25; y++) for (let x = 0; x < 10; x++) { vol[y * n + 4 + x] = 255; vol[(Z - 1) * n * m + y * n + 26 + x] = 255; }
    // the first coloured (not grey) pixel along the picture's middle row in its left half, and in its right: [r, g, b]
    const blobs = (cv) => {
      const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      g.canvas.width = cv.width; g.canvas.height = cv.height; g.drawImage(cv, 0, 0);
      const row = g.getImageData(0, Math.round(cv.height / 2), cv.width, 1).data, px = (x) => [...row.slice(4 * x, 4 * x + 3)];
      const coloured = (x) => Math.max(...px(x)) - Math.min(...px(x)) > 100, half = cv.width >> 1;
      return [[0, half], [half, cv.width]].map(([a, b]) => { for (let x = a; x < b; x++) if (coloured(x)) return px(x); return null; });
    };
    const draw = (extra) => drawVolume({ vol: [vol], Z, n, m, depth: 1, colours: [[1, 0, 0]], windows: [[0, 255]], ...extra }, 0, 24);
    const byDepth = draw({ palettes: [PALETTES.turbo.stops] }), plain = draw({});
    return { depth: blobs(byDepth), plain: blobs(plain), first: PALETTES.turbo.stops[0], last: PALETTES.turbo.stops[7] };
  });
  const near = (c, want) => c.every((v, j) => Math.abs(v - 255 * want[j]) < 40);
  check(got.depth.every(Boolean) && near(got.depth[0], got.first) && near(got.depth[1], got.last), "a channel coloured by depth is the palette's first colour on the first slice and its last on the last", got);
  check(got.plain.every(Boolean) && got.plain.every((c) => c[0] > 200 && c[1] < 40 && c[2] < 40), "a channel in its own colour is that colour at every depth", got);
} finally {
  await w.end();
}
