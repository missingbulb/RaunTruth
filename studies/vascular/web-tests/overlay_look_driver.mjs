// How the model is drawn over the image (req/vascular/model/view), on a real canvas in headless Chromium: vessels
// meeting at a junction are one outline with no wall inside another vessel, a vessel thin on screen is its centerline
// alone, and one wide on screen also shows a circle at its steps. Exits 1 on a failed check.
// How it works: the study's drawing code (overlay_look.js) is imported into a bare page holding one canvas and draws
// vessels given as lines and radii on black; the test reads back the green of chosen pixels, where a wall, a centerline
// or a circle must or must not be. The pixels are what is checked, so no page of the site's, and no world, is set up.
//   node studies/vascular/web-tests/overlay_look_driver.mjs
import assert from "node:assert/strict";
import { testWorld } from "../../../web-tests/world.mjs";

const w = await testWorld({ serves: { "/look.html": "<!doctype html><canvas id=c width=300 height=200></canvas>" } });
let failed = false;
try {
  const page = await w.device().visits("/look.html", { until: "none" });
  // the green of each pixel asked, after drawing items whose radius is the same r at every point
  const greens = (vessels, at) => page.evaluate(async ({ vessels, at }) => {
    const { drawOverlay } = await import("/studies/vascular/web/model-view-layer/overlay_look.js");
    const cv = document.getElementById("c"), c = cv.getContext("2d", { willReadFrequently: true });
    c.fillStyle = "#000"; c.fillRect(0, 0, cv.width, cv.height);
    drawOverlay(c, vessels.map(({ line, r }) => ({ line, r: r == null ? null : line.map(() => r), tint: "#00ff00", alpha: 1, width: 1.1 })));
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    return at.map(([x, y]) => d[(y * cv.width + x) * 4 + 1]);
  }, { vessels, at });
  const looks = (radii) => page.evaluate(async (radii) => (await import("/studies/vascular/web/model-view-layer/overlay_look.js")).lookOf(radii), radii);
  const path = (a, b, n = 20) => Array.from({ length: n + 1 }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  const CLEAR = 40, DRAWN = 100;
  const tests = {
    async "a vessel's look follows its width on screen: a line, an outline, then circles"() {
      assert.equal(await looks([1, 1.5, 1.2]), "line");
      assert.equal(await looks([3, 4, 5]), "outline");
      assert.equal(await looks([7, 9, 8]), "circles");
      assert.equal(await looks(null), "line", "a vessel with no widths is its line");
    },
    async "three vessels meeting at a junction are one outline, with no wall inside another vessel"() {
      const T = [{ line: path([20, 100], [150, 100]), r: 5 }, { line: path([150, 100], [280, 100]), r: 5 }, { line: path([150, 100], [150, 20]), r: 5 }];
      const [branchWallInTrunk, otherWallInTrunk, trunkWallAcrossBranch, wall, branchWall, outside] =
        await greens(T, [[155, 97], [145, 97], [153, 95], [80, 94], [155, 60], [80, 88]]);
      assert.ok(branchWallInTrunk < CLEAR && otherWallInTrunk < CLEAR, `the branch's walls stop at the trunk: ${branchWallInTrunk}, ${otherWallInTrunk}`);
      assert.ok(trunkWallAcrossBranch < CLEAR, `the trunk's wall opens where the branch leaves it: ${trunkWallAcrossBranch}`);
      assert.ok(wall > DRAWN && branchWall > DRAWN, `the outline is drawn along the walls: ${wall}, ${branchWall}`);
      assert.ok(outside < CLEAR, `nothing is drawn outside the vessels: ${outside}`);
    },
    async "a vessel thin on screen is its centerline alone"() {
      const [centre, beside] = await greens([{ line: path([20, 50], [280, 50]), r: 1 }], [[100, 50], [100, 52]]);
      assert.ok(centre > DRAWN, `its line: ${centre}`);
      assert.ok(beside < CLEAR, `no walls beside it: ${beside}`);
    },
    async "a vessel wide on screen also shows circles at its steps, inside its outline"() {
      const at = [];
      for (let x = 60; x < 240; x++) for (const y of [93, 107]) at.push([x, y]);
      const g = await greens([{ line: path([20, 100], [280, 100], 40), r: 12 }], at);
      const drawn = g.filter((v) => v > CLEAR).length;
      assert.ok(drawn > at.length / 10, `circles cross the vessel between its centre and its walls: ${drawn} of ${at.length} pixels`);
    },
  };
  for (const [name, t] of Object.entries(tests)) {
    try { await t(); console.log(`ok ${name}`); } catch (e) { failed = true; console.log(`FAIL ${name}\n  ${e.message}`); }
  }
} finally {
  await w.end();
}
process.exit(failed ? 1 : 0);
