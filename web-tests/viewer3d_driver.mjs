// Drives the 3D viewer (web/study/image/viewer3d.js) in headless Chromium, in TestStudy drawing in 3D, on a drawn
// stack the page reads itself: two channels, the first a bright tube climbing through depth and a
// second one level across it, the second a blob. Checks req/shell/viewer-3d: a stack opens on the 3D view, which draws it; the
// channel rows drive it (hiding a channel or raising its black point darkens it); the toolbar's right holds Look from's
// four buttons in a row beside Zoom, and the image box a row for the slices shown and their spacing and, per channel, Colour by depth; Side turns the view; a sideways scroll turns the picture about the line of sight; a drag turns on past
// looking straight across; the Panning tile, a small icon at the bottom left with "shift" in its corner, a hand while on and an orbit while off, toggles panning, shift holds it on, and it is stored nowhere; the depth slab hides slices; the spacing's tooltip says where it came from; no 2D/3D switch
// anywhere. And req/shell/image-viewer: the Image Viewer
// opens a stack in 3D and a flat image (a .png here) in 2D, and keeps its Image box open once either has loaded.
// Exits 1 on a failed check, 2 when it cannot run.
// How it works: what the 3D view draws is read off its canvas, copied into a 2D canvas in the page and its pixels summed
// by region and channel; the view's own test hooks turn and place it, a pointer's gestures are dispatched as events, and
// a browser of its own, its WebGL2 taken away by an init script, shows the view's refusal. Pages are served by the site
// server and opened through Drive's stand-in, the world's.
//   node web-tests/viewer3d_driver.mjs [SHOT.png]
import { openFromDrive, frames, viewDrawn, check, until, world, image, look } from "./world.mjs";
import { pw, launch } from "./harness.mjs";
import { orMissed } from "./page_until.mjs";
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ENGINE, SOFTWARE_3D } from "./engine.mjs";
import { STEP } from "./deadlines.mjs";
import { helpTip } from "./help_tip.mjs";
import { serveSite } from "./site_server.mjs";

const [shot] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// the drawn stack, a CD31 channel of a climbing tube and a level one and a DAPI blob, written as a two-channel ImageJ
// hyperstack, DAPI first as the study's originals have it (STACK), and its CD31 flattened as a one-page file (FLAT)
const W = 96, H = 80, Z = 12;
const cd31 = (x, y, z) => {
  const t = x / (W - 1), climb = Math.hypot(y - (10 + t * 60), z - t * (Z - 1)), level = Math.hypot(y - (H - 1 - (x / (W - 1)) * 60), z - 2);
  return Math.max(climb < 2.5 ? 230 : 0, level < 2.5 ? 200 : 0, 8);
};
const dapi = (x, y, z) => Math.hypot(x - 70, y - 20, z - 6) < 6 ? 180 : 4;
const STACK = image.tiff("stack.tif", { width: W, height: H, planes: 2 * Z, bps: 1, resolution: [[1, 1], [1, 1]],
  value: (k, x, y) => (k % 2 ? cd31 : dapi)(x, y, k >> 1),
  description: `ImageJ=1.54f\nimages=${2 * Z}\nchannels=2\nslices=${Z}\nhyperstack=true\nunit=micron\n` });
const FLAT = image.tiff("flat.tif", { width: W, height: H, bps: 1, value: (_, x, y) => Math.max(...Array.from({ length: Z }, (_, z) => cd31(x, y, z))) });
// the stand-in: every study is ready at once
const STAND_IN = `
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "study") postMessage({ type: "ready", info: {} });
  else if (m.type === "open") postMessage({ type: "held" });
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + STAND_IN,
  "/web/vendor/wheels.json": "[]",
});

const browser = await launch(pw), w = world(browser, origin);
// the deploy with a Google key, the page offering no sign-in
w.site.withoutGoogleClient();
// the drawn stack's levels shown as drawn, so a check can name the colour a voxel gives
// TestStudy reading the drawn stack's two channels, the first coloured by depth in 3D, as a study of vessels might, and
// drawing each channel's brightest along a ray with its black point read off the flattened image
w.studies.edit("teststudy", (m) => ({ ...m,
  channels: [{ name: "CD31", colour: "#ff0000", shown: true, depth: true, about: "the vessels" }, { name: "DAPI", colour: "#0000ff", shown: false, about: "the nuclei" }],
  view: { render: "brightest", upper: 0.999, blackPoint: "flattened", stretch: false } }));
// the z-step the owner set in TestStudy's Study Setup (req/setup/z-step), for stacks whose file records none
w.studyFolder("teststudy").saysStudy({ spacing: { um: 1, by: "the owner" } });
// TestStudy drawing in 3D, as a study whose layers do
const device = w.device().with(SOFTWARE_3D).drawsTestStudyIn3d();
let page;

// the 3D view's picture as it is now: mean red, green and blue (0-255), and how many pixels are lit
const picture = async () => { await viewDrawn(page); return pictureNow(); };
const pictureNow = () => look(page, () => {
  const gl = document.querySelector("#v3-gl"), c = document.createElement("canvas");
  c.width = gl.width; c.height = gl.height;
  const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let r = 0, gr = 0, b = 0, lit = 0, sx = 0, sy = 0;
  for (let i = 0; i < d.length; i += 4) {
    r += d[i]; gr += d[i + 1]; b += d[i + 2];
    if (d[i] + d[i + 1] + d[i + 2] > 60) { const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width); lit++; sx += x; sy += y; }
  }
  const n = d.length / 4, dx = sx / lit - c.width / 2, dy = sy / lit - c.height / 2;
  // where the lit pixels sit about the middle of the view, the line of sight: their direction in radians, and distance
  return { r: r / n, g: gr / n, b: b / n, lit, sum: (r + gr + b) / n, angle: Math.atan2(dy, dx), reach: Math.hypot(dx, dy) };
});
const show = (k, on) => look(page, ([k, on]) => { const b = document.querySelector("#show-" + k); b.checked = on; b.dispatchEvent(new Event("change", { bubbles: true })); }, [k, on]);
const level = async (k, which, v) => look(page, ([k, which, v]) => {
  const s = document.querySelectorAll("#channels .channel")[k].querySelector("." + which); s.value = v; s.dispatchEvent(new Event("input", { bubbles: true }));
}, [k, which, v]);

try {
  page = await device.opens("teststudy");
  // the 3D view needs WebGL2, which a headless browser may lack: then only the rest is checked
  const gl3d = await look(page, () => !!document.createElement("canvas").getContext("webgl2"));
  if (gl3d) {
    await openFromDrive(page, STACK);
    check(await look(page, () => !$("#v3-stage").hidden) && !(await page.$("#v3-switch, #v3-2d")) && await page.isHidden("#stage"), "a stack opens on the 3D view only, with no 2D/3D switch to flatten it");
    const tools = await look(page, () => {
      const r = $(".toolbar #v3-reset"), zoom = $("#zoom-out").parentElement;
      const z = zoom.getBoundingClientRect(), g = r?.getBoundingClientRect();
      return {
        title: r?.dataset.help, label: r?.getAttribute("aria-label"), icon: !!r?.querySelector("svg"), text: [...(r?.childNodes || [])].filter((n) => !n.matches?.("kbd.key-on")).map((n) => n.textContent).join("").trim(),
        menu: !!document.querySelector("#v3-look, #v3-look-menu, [data-look]"),
        beside: !!g && g.right <= z.left && z.left - g.right < 24 && Math.abs((g.top + g.bottom) / 2 - (z.top + z.bottom) / 2) < 4,
        gone: ["#v3-render-btn", "#v3-depth", "#vm-depth", "#v3-slices-btn"].filter((s) => document.querySelector(s)),
        zoom: ["#zoom-in", "#zoom-out", "#zoom-label"].every((s) => $(s).offsetParent !== null),
      };
    });
    check(tools.title === "Reset view to top" && tools.label === "Reset view to top" && tools.icon && !tools.text && !tools.menu && tools.beside && !(await page.$("#v3-stage #v3-tools")),
      `beside Zoom one icon button, its tooltip Reset view to top, and no menu of views: ${JSON.stringify(tools)}`);
    check(!tools.gone.length, `the toolbar has no Render, Colour by depth or Slices tool: ${tools.gone}`);
    check(tools.zoom && await page.isVisible("#ruler-btn") && await page.isHidden("#minimap-btn"), "Zoom and the Ruler stay in 3D, the other 2D tools step aside");
    const z0 = await page.textContent("#zoom-label");
    await page.click("#zoom-in");
    await picture();
    const z1 = await page.textContent("#zoom-label");
    check(parseInt(z1) > parseInt(z0), `Zoom in zooms the 3D view: ${z0} → ${z1}`);
    await page.click("#zoom-out");

    // the Ruler in 3D: a drag on the top slice shown, an orb of the reach while dragging, the ruler alone after
    const rulerNow = async () => { await viewDrawn(page); return rulerShown(); };
    const rulerShown = () => look(page, () => {
      const svg = $("#v3-ruler"), orb = svg?.querySelector("circle.orb"), text = svg?.querySelector("text");
      return { orb: orb ? { r: +orb.getAttribute("r"), fill: getComputedStyle(orb).fill, opacity: +getComputedStyle(orb).fillOpacity } : null,
        line: !!svg?.querySelector("path.mark"), text: text?.textContent || null, pressed: $("#ruler-btn").getAttribute("aria-pressed"),
        from: window.shellForTests.viewer.three.ruler?.from || null };
    });
    const rotNow = () => look(page, () => JSON.stringify(window.shellForTests.viewer.three.S.rot));
    const c3 = await look(page, () => { const b = $("#v3-gl").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    const rot0 = await rotNow();
    await page.click("#ruler-btn");
    // how often the stack's own picture has been drawn, as the page's WebGL was asked to
    await viewDrawn(page);
    await look(page, () => {
      const gl = WebGL2RenderingContext.prototype, draw = gl.drawArrays;
      window.stackDrawn = 0;
      gl.drawArrays = function (...a) { window.stackDrawn++; return draw.apply(this, a); };
    });
    const stackDrawn = async () => { await viewDrawn(page); return look(page, () => window.stackDrawn); };
    await page.mouse.move(c3[0] - 40, c3[1]); await page.mouse.down();
    await page.mouse.move(c3[0] + 20, c3[1], { steps: 4 }); await page.mouse.move(c3[0] + 40, c3[1], { steps: 4 });
    const live = await rulerNow(), drawnInDrag = await stackDrawn();
    const topZ = await look(page, () => { const v = window.shellForTests.viewer.three, S = v.S, Zs = v.meta.shape[0]; return v.half[2] * (1 - (2 * S.z0) / Zs); });
    check(live.orb && Math.abs(live.orb.r - 80) < 8 && /rgb\(255, 255, 255\)|url\(/.test(live.orb.fill) && live.line && /^\d+(\.\d+)? µm$/.test(live.text || ""),
      `dragging the 3D ruler shows an orb of the reach, its radius the drag, with the distance in µm: ${JSON.stringify(live)}`);
    check(live.from && Math.abs(live.from[2] - topZ) < 1e-6, `the ruler's first point lies on the top slice shown: ${JSON.stringify(live.from)} vs z ${topZ}`);
    // the same drag read on the stack's middle depth, in its pixels of 1 µm: the top slice, a little nearer, reads a little less
    const midUm = await look(page, ([x0, x1, y]) => { const v = window.shellForTests.viewer.three, a = v.toImage({ clientX: x0, clientY: y }), b = v.toImage({ clientX: x1, clientY: y });
      return Math.hypot(b[0] - a[0], b[1] - a[1]); }, [c3[0] - 40, c3[0] + 40, c3[1]]);
    check(Math.abs(parseFloat(live.text) / midUm - 1) < 0.06, `the 3D ruler's distance is the stack's: ${live.text} for ${midUm.toFixed(1)} µm at middle depth`);
    await page.mouse.up();
    const down = await rulerNow();
    check(!down.orb && down.line && down.text === live.text && down.pressed === "true" && await rotNow() === rot0,
      `on release the ruler alone stays, and the drag did not turn the view: ${JSON.stringify(down)}`);
    await look(page, () => { const v = window.shellForTests.viewer.three; v.S.rot = v.facing(0.5, -0.4); v.redraw(); });
    const turnedR = await rulerNow(), drawnTurned = await stackDrawn();
    check(drawnInDrag === 0 && drawnTurned === 1, `the ruler's drag draws over the stack's picture, which is drawn again only as the view turns: ${drawnInDrag} times in the drag, ${drawnTurned} by the turn`);
    check(turnedR.line && turnedR.text === down.text, `the ruler stays with its distance as the view turns: ${JSON.stringify(turnedR)}`);
    await page.click("#ruler-btn");
    const gone = await rulerNow();
    check(!gone.line && !gone.text && gone.pressed === "false", `pressing the Ruler again takes it away: ${JSON.stringify(gone)}`);
    // Escape mid-drag (req/shell/drag/escape) takes the orb and the ruler away, the ruler still armed, and the release
    // after it neither measures nor turns the view
    await page.click("#v3-reset");
    const rotE = await rotNow();
    await page.click("#ruler-btn");
    await page.mouse.move(c3[0] - 40, c3[1]); await page.mouse.down(); await page.mouse.move(c3[0] + 40, c3[1], { steps: 4 });
    await page.keyboard.press("Escape");
    const esc = await rulerNow();
    await page.mouse.move(c3[0] + 80, c3[1] + 30, { steps: 4 }); await page.mouse.up();
    const escUp = await rulerNow();
    check(!esc.orb && !esc.line && !escUp.orb && !escUp.line && escUp.pressed === "true" && await rotNow() === rotE,
      `Escape mid-drag takes the orb and the ruler away, the ruler still armed, the view unturned: ${JSON.stringify([esc, escUp])}`);
    await page.click("#ruler-btn");
    await page.click("#v3-reset");
    // a study's own canvas over the stack, in its camera, its drags taking every press: an armed ruler measures on it,
    // neither the study's drag nor the view's turn hears the press, and the ruler shows above that canvas
    await look(page, () => {
      const v = window.shellForTests.viewer.three, el = document.createElement("canvas");
      el.id = "test-study-cv"; window.studyGrabs = 0;
      v.place(el); v.controls(el, () => { window.studyGrabs++; return { move() {}, up() {} }; });
    });
    const rotS = await rotNow();
    await page.click("#ruler-btn");
    await page.mouse.move(c3[0] - 40, c3[1]); await page.mouse.down(); await page.mouse.move(c3[0] + 40, c3[1], { steps: 4 }); await page.mouse.up();
    const onStudy = { ...(await rulerNow()), grabs: await look(page, () => window.studyGrabs), turned: await rotNow() !== rotS,
      above: await look(page, ([x, y]) => {
        const svg = $("#v3-ruler"); svg.style.pointerEvents = "auto";
        const hit = document.elementFromPoint(x, y); svg.style.pointerEvents = "";
        return !!hit?.closest("#v3-ruler");
      }, c3) };
    check(onStudy.line && onStudy.text && !onStudy.grabs && !onStudy.turned && onStudy.above,
      `over a study's canvas the armed ruler measures, the study's drag and the view's turn never hear it, the ruler above: ${JSON.stringify(onStudy)}`);
    await page.mouse.move(c3[0] - 40, c3[1] + 30); await page.mouse.down(); await page.mouse.move(c3[0], c3[1] + 30, { steps: 4 }); await page.mouse.up();
    check(await look(page, () => window.studyGrabs) === 1, "with the ruler down, the study's canvas takes its drags again");
    await page.click("#ruler-btn");
    await look(page, () => window.shellForTests.viewer.three.place(null));
    await page.click("#v3-reset");
    const slicesRow = await look(page, () => { const r = $("#channels .v3-slices"); return r && !!r.querySelector("#v3-z0") && !!r.querySelector("#v3-z1") && !!r.querySelector("#v3-zs"); });
    check(slicesRow, "the slices shown and their spacing are a row in the image box, under the channels' rows");
    // req/shell/viewer-3d: Colour by depth is each channel's, an icon tick on its own row beside its colour picker, with
    // no row under it; ticked, its colour picker is a palette picker, and two channels by depth take two palettes. The
    // study ticks CD31's from the start.
    if (await look(page, () => $("#image-box").classList.contains("folded"))) { await page.click("#image-box"); check(await look(page, () => !$("#image-box").classList.contains("folded")), "a click on the folded Image box opens it"); }
    // the spacing's field fills its box, its text centred in it with nothing cut, its arrows legible
    const spin = await look(page, () => {
      const box = $(".v3-spin").getBoundingClientRect(), f = $("#v3-zs").getBoundingClientRect(), up = getComputedStyle($("#v3-zs-up"), "::before");
      return { box: box.height, field: f.height, off: Math.abs((f.top + f.bottom) / 2 - (box.top + box.bottom) / 2), arrow: parseFloat(up.width) };
    });
    check(spin.field <= spin.box && spin.off <= 1 && spin.arrow >= 7, `the spacing's text sits in the middle of its box, uncut, beside legible arrows: ${JSON.stringify(spin)}`);
    const depthRows = () => look(page, () => [...document.querySelectorAll("#channels > .channel:not(.v3-slices)")].map((r) => {
      const tick = r.querySelector(".v3-tick"), pal = r.querySelector(".v3-palette");
      return { name: r.querySelector("label").textContent, tick: tick ? tick.checked : null, under: !!r.nextElementSibling?.matches(".v3-depth-row"),
        picker: pal ? pal.dataset.palette : r.querySelector("input[type=color]") ? "colour" : null, label: tick?.closest(".channel")?.textContent.includes("Colour by depth") };
    }));
    const dep0 = await depthRows();
    check(dep0.every((d) => !d.under && !d.label), `each channel's depth tick is on its own row, an icon with no words, no row under it: ${JSON.stringify(dep0)}`);
    // req/shell/viewer-3d: each row's picker sits at its right edge, its slider filling the room before it; the slices'
    // row carries no count beside its name; a palette picker is framed as the colour picker is
    const lay = await look(page, () => {
      const box = $("#channels").getBoundingClientRect().right, rows = [...document.querySelectorAll("#channels > .channel")];
      const pal = $("#channels .v3-palette"), col = $("#channels input[type=color]");
      return { ends: rows.map((r) => Math.round(box - r.querySelector(".v3-palette, input[type=color], .v3-spin").getBoundingClientRect().right)),
        count: /\bof\b/.test($("#channels .v3-slices .ch-name").textContent),
        frame: [pal && getComputedStyle(pal).borderTopWidth, col && getComputedStyle(col).borderTopWidth] };
    });
    check(lay.ends.every((e) => Math.abs(e) <= 1) && !lay.count && lay.frame[0] === lay.frame[1],
      `pickers anchored right, no slice count, the palette framed as the colour picker: ${JSON.stringify(lay)}`);
    check(dep0.length === 2 && dep0[0].tick === true && !["colour", null].includes(dep0[0].picker) && dep0[1].tick === false && dep0[1].picker === "colour",
      `CD31 opens coloured by depth, its colour picker a palette picker, and DAPI in its colour, each with its own tick: ${JSON.stringify(dep0)}`);
    await page.check("#depth-1");
    const dep1 = await depthRows();
    check(dep1[1].tick && !["colour", null, dep1[0].picker].includes(dep1[1].picker), `ticking DAPI gives it a palette of its own, not CD31's: ${JSON.stringify(dep1)}`);
    const painted = await picture();
    await page.uncheck("#depth-0");
    const plain = await picture(), dep2 = await depthRows();
    check(dep2[0].picker === "colour" && (Math.abs(painted.r - plain.r) > 1 || Math.abs(painted.g - plain.g) > 1 || Math.abs(painted.b - plain.b) > 1),
      `unticking CD31 draws it in its colour again, its picker a colour picker: ${JSON.stringify([dep2, painted, plain])}`);
    await page.check("#depth-0");
    const palWas = (await depthRows())[0].picker, pic0 = await picture();
    await page.click("#channels .channel .v3-palette");
    const offer = await look(page, () => [...document.querySelectorAll(".v3-palettes [data-palette]")].map((b) => ({ p: b.dataset.palette, off: b.disabled })));
    const taken = (await depthRows())[1].picker;
    check(offer.find((o) => o.p === taken)?.off && offer.filter((o) => o.off).length === 1, `CD31's picker offers every palette but DAPI's, ${taken}: ${JSON.stringify(offer)}`);
    const palNew = offer.find((o) => !o.off && o.p !== palWas).p;
    await page.click(`.v3-palettes [data-palette="${palNew}"]`);
    const pic1 = await picture(), palNow = (await depthRows())[0].picker;
    check(palNow === palNew && (Math.abs(pic1.r - pic0.r) > 0.3 || Math.abs(pic1.g - pic0.g) > 0.3 || Math.abs(pic1.b - pic0.b) > 0.3),
      `the palette picker chooses CD31's palette and repaints it: ${palWas} → ${palNow}, ${JSON.stringify([pic0, pic1])}`);
    await page.click("#channels .channel .v3-palette"); await page.click(`.v3-palettes [data-palette="${palWas}"]`);
    await page.uncheck("#depth-1");
    const rows = await look(page, () => [...document.querySelectorAll("#channels > .channel:not(.v3-slices)")].map((r) => r.querySelector("label").textContent));
    check(rows.join() === "CD31,DAPI", `the channel rows are the stack's: ${rows}`);
    await level(0, "black", 0);
    const all = await picture();
    check(all.lit > 500, `the 3D view draws the stack: ${all.lit} lit pixels`);
    if (shot) await page.locator("#view").screenshot({ path: shot });

    await show(0, false);
    const noCd31 = await picture();
    check(noCd31.r < all.r * 0.5, `hiding CD31 takes its red out of the 3D view: red ${all.r.toFixed(1)} → ${noCd31.r.toFixed(1)}`);
    await show(0, true);
    await level(0, "black", 240);
    const dark = await picture();
    check(dark.r < all.r * 0.5, `raising CD31's black point darkens it in 3D: red ${all.r.toFixed(1)} → ${dark.r.toFixed(1)}`);
    await level(0, "black", 0);

    const top = await picture();
    const rot = () => look(page, () => JSON.stringify(window.shellForTests.viewer.three.S.rot));
    const topRot = await rot();
    const gl0 = await page.locator("#v3-gl").boundingBox(), at = [gl0.x + gl0.width / 2, gl0.y + gl0.height / 2];
    await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(at[0] + 50, at[1] + 30, { steps: 5 }); await page.mouse.up();
    const dragged = await rot();
    await page.click("#v3-reset");
    check(dragged !== topRot && await rot() === topRot, "after a drag, Reset view to top puts the view back to looking straight down");
    // the key R presses it, and the button carries its key
    await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(at[0] - 40, at[1] + 50, { steps: 5 }); await page.mouse.up();
    const draggedAgain = await rot();
    await page.keyboard.press("r");
    const rKey = await look(page, () => ({ kbd: $("#v3-reset > kbd.key-on")?.textContent, shortcut: $("#v3-reset").getAttribute("aria-keyshortcuts") }));
    check(draggedAgain !== topRot && await rot() === topRot && rKey.kbd === "R" && rKey.shortcut === "R",
      `the key R resets the view to top as the button does, the button carrying its key: ${JSON.stringify(rKey)}`);
    // and the zoom back to the stack's as it loaded, from zoomed in or out
    const loadedZoom = await page.textContent("#zoom-label");
    const glAt = await page.locator("#v3-gl").boundingBox();
    const zoomers = { in: async () => { for (let k = 0; k < 3; k++) await page.click("#zoom-in"); },
      // WebKit hands the page the wheel only after Playwright's wheel has returned: the zoom it causes is waited for
      out: async () => { await page.mouse.move(glAt.x + glAt.width / 2, glAt.y + glAt.height / 2); await page.mouse.wheel(0, 600);
        await orMissed(page.waitForFunction((z) => $("#zoom-label").textContent !== z, loadedZoom, { timeout: STEP })); } };
    for (const zoom of Object.values(zoomers)) {
      await zoom();
      const zoomed = await page.textContent("#zoom-label");
      await page.click("#v3-reset");
      check(zoomed !== loadedZoom && await page.textContent("#zoom-label") === loadedZoom, `Reset view to top puts the zoom back as the stack loaded: ${zoomed} → ${await page.textContent("#zoom-label")}, loaded ${loadedZoom}`);
    }

    const box = await page.locator("#v3-gl").boundingBox(), mid = [box.x + box.width / 2, box.y + box.height / 2];
    const beforeRoll = await rot();
    await page.mouse.move(...mid); await page.mouse.wheel(300, 0);
    // WebKit hands the page the wheel only after Playwright's wheel has returned: the roll it causes is waited for
    await orMissed(until(page, (was) => JSON.stringify(window.shellForTests.viewer.three.S.rot) !== was, beforeRoll));
    const rolled = await picture(), turned = Math.abs(Math.atan2(Math.sin(rolled.angle - top.angle), Math.cos(rolled.angle - top.angle)));
    check(turned > 0.4 && Math.abs(rolled.reach - top.reach) < top.reach * 0.1 && Math.abs(rolled.lit - top.lit) < top.lit * 0.1,
      `a sideways scroll turns the picture about the line of sight: what is lit turns ${turned.toFixed(2)} rad about the middle, ${top.reach.toFixed(0)} → ${rolled.reach.toFixed(0)} px from it, ${top.lit} → ${rolled.lit} lit pixels`);
    await page.click("#v3-reset");
    await page.mouse.move(...mid); await page.mouse.down();
    await page.mouse.move(mid[0], mid[1] + Math.PI / 0.008, { steps: 20 }); await page.mouse.up();
    const under = await picture();
    check(Math.abs(under.lit - top.lit) < top.lit * 0.15,
      `dragging down by half a turn turns on past looking straight across, to the stack from beneath: ${top.lit} → ${under.lit} lit pixels`);
    await page.click("#v3-reset");

    // Panning: a small icon tile at the bottom of the view, smaller than a view's, a hand while a drag pans and an orbit
    // while it turns, rimmed blue while on; its "shift" in the icon's top right corner; a click toggles it, shift holds
    // it on until let go, back to what the tile holds; and nothing of it is stored
    const stored = () => look(page, () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
    const before = await stored();
    const label = () => look(page, () => {
      const b = $("#v3-pan"), t = b?.querySelector(".key-thumb"), v = $("#v3-stage").getBoundingClientRect(), r = t?.getBoundingClientRect();
      return b && t && { name: b.getAttribute("aria-label"), text: b.textContent.trim(), on: b.getAttribute("aria-pressed") === "true", icon: t.firstElementChild?.dataset.icon,
        rim: getComputedStyle(t).borderTopColor, size: Math.round(r.width), tip: b.dataset.help, shown: b.checkVisibility(),
        corner: (() => { const l = $("#keys-legend").getBoundingClientRect();
          return l.bottom <= v.bottom && v.bottom - l.bottom < 24 && r.left >= v.left && r.left - v.left < 24; })() };
    });
    const drag = async () => {
      const at = () => look(page, () => { const S = window.shellForTests.viewer.three.S; return JSON.stringify([S.rot, S.pivot]); });
      const [rot0, piv0] = JSON.parse(await at());
      await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0] + 60, mid[1] + 40, { steps: 6 }); await page.mouse.up();
      const [rot1, piv1] = JSON.parse(await at());
      return { turned: JSON.stringify(rot0) !== JSON.stringify(rot1), panned: JSON.stringify(piv0) !== JSON.stringify(piv1) };
    };
    const off = await label();
    check(off && off.name === "Panning" && !off.text && off.shown && off.corner && !off.on && off.icon === "turn" && off.size <= 30 && /press shift to pan/i.test(off.tip),
      `a small Panning tile with no words shows at the 3D view's bottom left, off, an orbit icon, its tooltip saying to press Shift: ${JSON.stringify(off)}`);
    const key = await look(page, () => {
      const t = $("#v3-pan .key-thumb").getBoundingClientRect(), k = $("#v3-pan").nextElementSibling, r = k?.getBoundingClientRect();
      return k && { text: k.textContent.trim(), shown: k.checkVisibility(),
        corner: r.left > t.left + t.width / 2 && r.top < t.top + t.height / 2 && r.bottom > t.top && r.left < t.right };
    });
    check(key && key.text === "shift" && key.shown && key.corner, `"shift" sits in the Panning icon's top right corner: ${JSON.stringify(key)}`);
    const helped = await helpTip(page, "#v3-pan");
    const covers = await look(page, () => {
      const t = $("#tip").getBoundingClientRect();
      return [...document.querySelectorAll("#keys-legend .key-tile, #keys-legend button")].filter((k) => k.id !== "v3-pan" && k.checkVisibility()).map((k) => ({ id: k.id, r: k.getBoundingClientRect() }))
        .filter(({ r }) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top).map(({ id }) => id);
    });
    check(helped.text && !covers.length, `the Panning tile's help covers none of the keys beside it: ${JSON.stringify({ helped, covers })}`);
    await page.mouse.move(...mid);
    const d0 = await drag();
    check(d0.turned && !d0.panned, `with panning off a drag turns the view: ${JSON.stringify(d0)}`);
    await page.click("#v3-pan");
    const on = await label();
    check(on.on && on.icon === "pan" && on.rim !== off.rim && /^rgba?\(\s*\d{1,2},\s*\d+,\s*2\d\d(,\s*1)?\)$/.test(on.rim),
      `clicking the tile turns panning on, a hand rimmed blue: ${JSON.stringify([off.icon, off.rim])} → ${JSON.stringify([on.icon, on.rim])}`);
    const d1 = await drag();
    check(d1.panned && !d1.turned, `with panning on a drag pans: ${JSON.stringify(d1)}`);
    await page.keyboard.down("Shift"); await page.keyboard.up("Shift");
    check((await label()).on, "pressing and letting go of shift leaves panning on when it was on");
    await page.click("#v3-pan");
    check(!(await label()).on && (await label()).icon === "turn", "clicking the tile again turns panning off, the orbit back");
    await page.keyboard.down("Shift");
    const held = await label(), d2 = await drag();
    check(held.on && held.icon === "pan" && d2.panned && !d2.turned, `holding shift turns panning on: ${JSON.stringify({ on: held.on, ...d2 })}`);
    await page.keyboard.up("Shift");
    const let_ = await label(), d3 = await drag();
    check(!let_.on && d3.turned && !d3.panned, `letting go of shift returns panning to off: ${JSON.stringify({ on: let_.on, ...d3 })}`);
    const after = await stored(); check(after === before, `the panning state is stored nowhere: ${before} → ${after}`);
    await page.click("#v3-reset");

    await look(page, () => { const s = $("#v3-z1"); s.value = 0; s.dispatchEvent(new Event("input", { bubbles: true })); });
    const slab = await picture();
    check(slab.lit < top.lit * 0.6, `showing only the first slice hides the rest: ${top.lit} → ${slab.lit} lit pixels`);

    // req/shell/viewer-3d: who stated the spacing is the spacing's tooltip, and no text sits over the 3D view
    const said = await look(page, () => ({ tip: $("#v3-zs").dataset.help, over: [...$("#v3-stage").querySelectorAll("p")].filter((e) => e.checkVisibility() && e.textContent.trim()).map((e) => e.textContent) }));
    check(/owner/i.test(said.tip) && !said.over.length, `the spacing's tooltip says who stated it, and no text is over the view: ${JSON.stringify(said)}`);
    // req/shell/viewer-3d: the spacing reads with its unit, "1 µm", and steps up and down from the keys and its arrows
    const zs = () => look(page, () => $("#v3-zs").value);
    const zs0 = await zs();
    await page.focus("#v3-zs"); await page.keyboard.press("ArrowUp"); const zsUp = await zs();
    await page.click("#v3-zs-down"); const zsDown = await zs();
    await page.fill("#v3-zs", "2.5"); await page.keyboard.press("Enter"); const zsTyped = await zs();
    await page.fill("#v3-zs", zs0.replace(" µm", "")); await page.keyboard.press("Enter");
    check(/^\d+(\.\d+)? µm$/.test(zs0) && parseFloat(zsUp) > parseFloat(zs0) && zsDown === zs0 && zsTyped === "2.5 µm" && await zs() === zs0,
      `the spacing reads in µm and steps: ${JSON.stringify([zs0, zsUp, zsDown, zsTyped])}`);

    // req/shell/ground-truth/history: the Edit History window's ring sits over the stack at its middle depth, and not in the flat layer
    const ringed = await look(page, ([x, y]) => {
      const v = window.shellForTests.viewer; v.ring([x - 4, y - 4, x + 4, y + 4]);
      const el = document.querySelector("#v3-stage .v3-ring"), at = v.three.toScreen(x, y);
      return { shown: !el.hidden, left: parseFloat(el.style.left), top: parseFloat(el.style.top), at, flat: !!document.querySelector('#overlay g[data-layer="ring"]') };
    }, [40, 30]);
    check(ringed.shown && !ringed.flat && Math.abs(ringed.left - ringed.at[0]) < 0.5 && Math.abs(ringed.top - ringed.at[1]) < 0.5, `in the 3D view a ring is placed where the stack's middle depth shows the box: ${JSON.stringify(ringed)}`);
    check(await look(page, () => { window.shellForTests.viewer.ring(null); return document.querySelector("#v3-stage .v3-ring").hidden; }), "and ring(null) takes it away");
  } else console.log(`not checked in this ${ENGINE}: the 3D view, which needs the WebGL2 it lacks`);

  // the Image Viewer, at the bare address: the viewer follows the image, and its one step leaves the Image box open
  await device.visits("/web/", { in: page, until: "none" });
  await page.waitForFunction(() => window.$ && $("#title").textContent === "Image Viewer" && $("#status").textContent.startsWith("Ready"));
  const loaded = async (name) => {
    await page.setInputFiles("#file", { name, mimeType: "image/tiff", buffer: (name.endsWith(".png") ? FLAT : STACK).bytes });
    check(await look(page, (name) => window.shellForTests.page.get("image")?.name === name && $("#status").textContent === "Image loaded.", name), `${name} opens`);
    await frames(page);
    return look(page, () => ({ in3d: !!$("#v3-stage")?.checkVisibility(), flat: $("#stage").checkVisibility(), open: !$("#image-box").classList.contains("folded") }));
  };
  if (gl3d) {
    const stack = await loaded("stack.tif");
    check(stack.in3d && !stack.flat, `the Image Viewer opens a stack in 3D: ${JSON.stringify(stack)}`);
    check(stack.open, "the Image Viewer keeps its Image box open once a stack has loaded");

    // req/shell/image/views-2d: 3 held shows the stack in the 2D viewer, its flattened planes in colour; letting go puts
    // the 3D view back as it was
    const turned = await look(page, () => { const t = window.shellForTests.viewer.three; t.S.rot = t.facing(0.6, 0.3); t.redraw(); return JSON.stringify(t.S.rot); });
    const where = () => look(page, () => ({ in3d: !!$("#v3-stage")?.checkVisibility(), flat: $("#stage").checkVisibility(), rot: JSON.stringify(window.shellForTests.viewer.three.S.rot) }));
    await page.keyboard.down("Digit3"); await frames(page);
    const held = await where();
    check(!held.in3d && held.flat, `3 held shows the stack in the 2D viewer: ${JSON.stringify(held)}`);
    await page.keyboard.up("Digit3"); await viewDrawn(page);
    const back = await where();
    check(back.in3d && !back.flat && back.rot === turned, `letting 3 go puts the 3D view back as it was: ${JSON.stringify(back)} vs ${turned}`);

    // req/shell/image/views-2d (2026-12-09): the 2D view flattens only the slices the 3D view's Slices range shows. The
    // climbing tube's deep end, at slice 9, and its shallow start, at slice 1, read in the 2D picture, its brightest colour
    const deep = [80, Math.round(10 + (80 / (W - 1)) * 60)], shallow = [10, Math.round(10 + (10 / (W - 1)) * 60)];
    const flatAt = async () => {
      await page.keyboard.down("Digit3"); await frames(page);
      const red = await look(page, ([d, s]) => {
        const b = $("#base"), px = testCopy(b).getImageData(0, 0, b.width, b.height).data;
        return [d, s].map(([x, y]) => Math.max(...px.slice((y * b.width + x) * 4, (y * b.width + x) * 4 + 3)));
      }, [deep, shallow]);
      await page.keyboard.up("Digit3"); await viewDrawn(page);
      return { deep: red[0], shallow: red[1] };
    };
    const range = (z1) => look(page, (z1) => { const s = $("#v3-z1"); s.value = z1; s.dispatchEvent(new Event("input", { bubbles: true })); }, z1);
    await range(3);
    const narrowed = await flatAt();
    await page.dblclick("#channels .v3-slices .levels");
    const whole = await flatAt();
    check(narrowed.deep < 40 && narrowed.shallow > 100 && whole.deep > 100 && whole.shallow > 100,
      `with the Slices range at 1-4 the 2D view hides the tube's deep end and keeps its start; the whole range shows both: ${JSON.stringify({ narrowed, whole })}`);
    // the space round the stack is the page's own background, as round the 2D viewer's image: the 3D view's canvas
    // leaves its corner clear over the stage's background, which is the 2D viewer's
    const ground = await look(page, () => {
      const gl = $("#v3-gl"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
      const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
      return { corner: g.getImageData(1, 1, 1, 1).data[3], stage: getComputedStyle($("#v3-stage")).backgroundColor,
        flat: getComputedStyle($("#scroller")).backgroundColor };
    });
    check(ground.corner === 0 && ground.stage === ground.flat, `the 3D view's background is the 2D viewer's: ${JSON.stringify(ground)}`);


    // req/shell/image/views-2d (2026-12-08): the two viewers look at one place. Where two image points sit on the view
    // on show, from its middle, in CSS px
    const marks = () => look(page, () => {
      const t = window.shellForTests.viewer.three, pts = [[30, 24], [62, 50]];
      if ($("#v3-stage").checkVisibility()) {
        const r = $("#v3-gl").getBoundingClientRect();
        return pts.map(([x, y]) => { const s = t.toScreen(x, y); return [s[0] - r.width / 2, s[1] - r.height / 2]; });
      }
      const sc = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect(), k = b.width / window.shellForTests.page.get("image").W;
      return pts.map(([x, y]) => [b.left + x * k - sc.left - sc.width / 2, b.top + y * k - sc.top - sc.height / 2]);
    });
    const near = (a, b, px = 1.5) => a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) <= px);
    const state3d = () => look(page, () => { const { rot, pivot, dist, clip } = window.shellForTests.viewer.three.S; return JSON.stringify({ rot, pivot, dist, clip }); });
    // straight down, zoomed in till the image overfills the view (so the 2D view can scroll to any place asked), and off
    // the middle towards the image's top left
    await look(page, ([W, H]) => {
      const t = window.shellForTests.viewer.three, S = t.S, [hx, hy] = t.half, r = $("#v3-gl").getBoundingClientRect();
      Object.assign(S, { rot: t.facing(0, 0), pivot: [0, 0, 0], dist: t.FIT_DIST, clip: null });
      const a = t.toScreen(0, 0), b = t.toScreen(10, 0), perPx = (b[0] - a[0]) / 10, want = Math.min(15, 1.4 * Math.max(r.width / W, r.height / H));
      Object.assign(S, { dist: t.FIT_DIST * perPx / want, pivot: [hx * (2 * 40 / W - 1), hy * (1 - 2 * 34 / H), 0] });
      t.redraw();
    }, [W, H]);
    await viewDrawn(page);
    const above = await marks(), aboveState = await state3d();
    await page.keyboard.down("Digit3"); await frames(page); await frames(page);
    const flatMarks = await marks();
    check(near(flatMarks, above), `3 held shows the 2D view on the same place at the same scale as the 3D view from above: ${JSON.stringify({ flatMarks, above })}`);
    await page.keyboard.up("Digit3"); await viewDrawn(page);
    check(await state3d() === aboveState, "and letting 3 go with the 2D view unmoved puts the 3D view back exactly");

    // tilted, the 2D view's middle is the image point the 3D view turns about
    await look(page, () => { const t = window.shellForTests.viewer.three; t.S.rot = t.facing(1.2, 0.4); t.redraw(); });
    await viewDrawn(page);
    const tiltedState = await state3d();
    await page.keyboard.down("Digit3"); await frames(page); await frames(page);
    const mid = await look(page, () => {
      const sc = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect(), k = b.width / window.shellForTests.page.get("image").W;
      return [(sc.left + sc.width / 2 - b.left) / k, (sc.top + sc.height / 2 - b.top) / k];
    });
    check(Math.abs(mid[0] - 40) < 0.5 && Math.abs(mid[1] - 34) < 0.5, `a tilted 3D view's turning point is the 2D view's middle: ${mid}`);
    // moved in 2D, the 3D view comes back straight down on what the 2D view showed
    await look(page, () => $("#scroller").scrollBy(-60, -40));
    await frames(page);
    const moved = await marks();
    await page.keyboard.up("Digit3"); await viewDrawn(page);
    const after = await marks(), down = await look(page, () => { const t = window.shellForTests.viewer.three; return JSON.stringify(t.S.rot) === JSON.stringify(t.facing(0, 0)); });
    check(down && near(after, moved) && await state3d() !== tiltedState, `letting 3 go after a pan in 2D shows the panned place straight down: ${JSON.stringify({ down, after, moved })}`);
  }
  const png = await loaded("flat.png");
  check(!png.in3d && png.flat, `the Image Viewer opens a flat image in 2D: ${JSON.stringify(png)}`);
  check(!(await page.$("#channels .v3-slices")), "a flat image has no slices' row");
  check(png.open, "the Image Viewer keeps its Image box open once a flat image has loaded");

  // req/shell/study/viewer-choice: a study whose layers draw in 2D alone opens a stack in 2D; req/shell/image/views-2d:
  // 3 switches any stack, one with no model yet as well: TestStudy as it is, drawing in 2D alone
  if (gl3d) {
    const flat = w.device().with(SOFTWARE_3D);
    const was = page;
    page = await flat.opens("teststudy");
    await page.setInputFiles("#file", { name: "stack.tif", mimeType: "image/tiff", buffer: STACK.bytes });
    await orMissed(page.waitForFunction(() => window.shellForTests.page.get("image")?.name === "stack.tif", null, { timeout: STEP }));
    await frames(page);
    const inFlat = await look(page, () => ({ in3d: !!$("#v3-stage")?.checkVisibility(), flat: $("#stage").checkVisibility() }));
    check(!inFlat.in3d && inFlat.flat, `a study drawing in 2D alone opens a stack in 2D: ${JSON.stringify(inFlat)}`);
    await page.keyboard.down("Digit3"); await frames(page);
    const held = await look(page, () => ({ in3d: !!$("#v3-stage")?.checkVisibility(), flat: $("#stage").checkVisibility(), key: !!$("#swap-key")?.checkVisibility() }));
    check(held.in3d && !held.flat && held.key, `and with no model yet, 3 has its tile and shows the stack in 3D while held: ${JSON.stringify(held)}`);
    await page.keyboard.up("Digit3"); await frames(page);
    const back = await look(page, () => ({ in3d: !!$("#v3-stage")?.checkVisibility(), flat: $("#stage").checkVisibility() }));
    check(!back.in3d && back.flat, `and let go, back in 2D: ${JSON.stringify(back)}`);
    await flat.close();
    page = was;
  }

  // a browser without WebGL2: the stack still opens, flattened, its volume there for the study to read
  const bare = w.device(), noGl = await bare.context();
  await noGl.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === "webgl2" ? null : get.call(this, kind, ...rest); };
  });
  noGl.on("weberror", (e) => check(false, "page error, no WebGL2: " + e.error().message));
  const p2 = await bare.drawsTestStudyIn3d().opens("teststudy");
  await openFromDrive(p2, STACK);
  check(await look(p2, () => !!window.shellForTests.page.get("image")), "the stack opens");
  const seen = await look(p2, () => ({ shape: window.shellForTests.viewer.three?.meta?.shape || null, flat: !$("#stage").hidden, switch: !!$("#v3-switch") }));
  check(seen.shape?.length === 3 && seen.flat && !seen.switch, `with no WebGL2 the stack opens flattened, with no 2D/3D switch, its volume there: ${JSON.stringify(seen)}`);
} finally {
  await browser.close(); server.close();
}
