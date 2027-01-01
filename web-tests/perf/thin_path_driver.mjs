// The thinnest whole path of a study run in the sandbox (web/sandbox/), measured: a study's modules handed to a sandboxed
// frame as text and run there; a message and its answer; a stack of 170 MB handed over, and the memory it takes; a layer
// of marks as SVG and a line's end of one dragged; a brush over outlines sent as a mask; a model built as tubes and sent
// as glTF, and a point of it moved; Python with numpy in a worker of the frame's. Each drag both ways: the shell moving its
// own glyph and asking the study once, and the study asked at each move.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/perf/thin_path_driver.mjs [PARTS] [ROUNDS] [SHOTS] [STUDY]
// PARTS: those to run, by commas (messages,stack,marks,mask,tubes,python), or all; SHOTS: a folder for pictures, "" for
// none; STUDY: the module that answers, by its path, the made-up study beside this file unless another is given, so a
// study's own drawing code is measured by a module written for it
// How it works: the page imports the thin path's own shell side (thin_path_shell.js) and calls it, since no study runs in
// the sandbox yet and no control of the page starts one; the 2D drawings go on the page's own viewer through its test
// hook. A drag is the mouse's own, a move every PACE ms. What a move took is counted in the page, from the event's time to
// a task after the frame that shows it, so what the browser then does off the page's thread is not in it. Memory is that
// of every process of the container this runs in, read from its control group while the stack goes over; outside one it
// is said to be unread. No time or size read here fails the run: only what shows, and what is refused, does.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, expecting, frames, image, look, openFromDrive, testWorld, until } from "../world.mjs";
import { ENGINE } from "../engine.mjs";
import { pythonStandIn } from "../python_stand_in.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, "../..");
const [parts = "all", rounds = "1", shots = "", study = path.join(HERE, "thin_path_study.js")] = process.argv.slice(2);
const wanted = (part) => parts === "all" || parts.split(",").includes(part);
const PYODIDE = path.join(REPO, "web-tests/node_modules/pyodide");
const text = (f) => fs.readFileSync(path.join(REPO, f), "utf8");

// as many as a real study's fullest images have, on an image of the usual width; the model's two widths about its usual
// size and its largest
const SIZE = 1200, MARKS = 415, OUTLINES = 150, STACK = 170e6, PINGS = 300, MOVES = 150, PACE = 8, ACROSS = [1380, 1610];

// the study's modules, each by its path from the disk's root: what the entry imports, and what those do
const files = {}, entry = path.resolve(study).slice(1);
const gather = (f) => {
  if (files[f]) return;
  files[f] = fs.readFileSync("/" + f, "utf8");
  for (const [, name] of files[f].matchAll(/^(?:import|export)\b[^"'()]*?["'](\.[^"']+)["']/gm)) gather(path.posix.join(path.posix.dirname(f), name));
};
gather(entry);
const modules = { link: text("web/sandbox/inside/link.js"), files, entry };

// the page's own frame for a study, as its HTML holds it
const FRAME = text("web/index.html").match(/<template id="study-frame">[^]*?<\/template>/)[0];
const w = await testWorld({ serves: {
  "/thin-path": { type: "text/html", body: `<!doctype html><title>thin path</title>${FRAME}` },
  "/pyodide/": { dir: PYODIDE },
  "/web/python_worker.js": pythonStandIn(`postMessage({ type: "ready", info: {} }); onmessage = ({ data: m }) => postMessage({ type: m.type === "open" ? "held" : "result", info: {} });`),
  "/web/vendor/wheels.json": "[]",
} });
w.site.withoutGoogleClient();
const say = (what, value) => console.log(`${ENGINE} ${what}: ${JSON.stringify(value, (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v))}`);

// the study in its frame, on the page; Firefox may warn that the frame was laid out as it loaded
const started = async (page) => {
  let on;
  await expecting(/Layout was forced before the page was fully loaded/, async () => { on = await inFrame(page); }, { maybe: true });
  return on;
};
const inFrame = (page) => look(page, async (modules) => { const T = window.thin = await import("/web-tests/perf/thin_path_shell.js"); window.study = await T.frame(modules); return window.study.element.isConnected; }, modules);
const blank = async () => {
  const page = await w.device().visits("/thin-path", { until: "none" });
  await check(await started(page), "a study's modules, handed over as text, run in the sandboxed frame");
  return page;
};

// what every process of this container holds, in bytes, its files' cached pages left out; null where no control group says
const GROUPS = [["/sys/fs/cgroup/memory/memory.stat", /^total_(?:rss|shmem) (\d+)/gm], ["/sys/fs/cgroup/memory.stat", /^(?:anon|shmem) (\d+)/gm]];
const group = GROUPS.find(([f]) => fs.existsSync(f));
const held = () => (group ? [...fs.readFileSync(group[0], "utf8").matchAll(group[1])].reduce((n, m) => n + +m[1], 0) : null);
async function peakDuring(doing) {
  const before = held();
  let peak = before;
  const timer = setInterval(() => { peak = Math.max(peak, held()); }, 2);
  try { const result = await doing(); return { result, before, peak: Math.max(peak, held()), after: held() }; } finally { clearInterval(timer); }
}

const picture = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, `${ENGINE}-${name}.png`) }); };
const again = async (doing) => { for (let k = 0; k < +rounds; k++) await doing(k); };
const WAYS = [["glyph", false], ["model", false], ["model", true]];
// the mouse pressed on what selector names, dx, dy from its middle, moved along MOVES steps of a path and let go, a step
// every PACE ms at most
async function drags(page, selector, along, [dx, dy] = [0, 0]) {
  const [x, y, under] = await look(page, ([s, dx, dy]) => { const b = document.querySelector(s).getBoundingClientRect(), x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy; return [x, y, document.elementFromPoint(x, y)?.id]; }, [selector, dx, dy]);
  if (!under?.startsWith("thin-")) { await picture(page, "missed"); throw new Error(`the drag would not start on the study's: ${under}`); }
  await page.mouse.move(x, y); await page.mouse.down();
  for (let k = 1; k <= MOVES; k++) { const [u, v] = along(k / MOVES); await Promise.all([page.mouse.move(x + u, y + v), new Promise((ok) => setTimeout(ok, PACE))]); } // waits on purpose (no event): a hand's pace
  await page.mouse.up();
}

if (wanted("messages")) {
  const page = await blank();
  await again(async () => say("a message and its answer, ms", await look(page, (n) => window.thin.messages(window.study, n), PINGS)));
}

if (wanted("stack")) await again(async () => {
  for (const way of ["copied", "moved", "pieces", "planes"]) {
    const page = await blank();
    await look(page, (n) => { window.stack = window.thin.makeStack(n); }, STACK);
    const { result, before, peak, after } = await peakDuring(() => look(page, (way) => window.thin.handStack(window.study, window.stack, way), way));
    say(`a ${STACK / 1e6} MB stack ${way} to the frame`, { ms: result, ...(before === null ? { memory: "unread here" } : { peakCopies: (peak - before) / STACK, afterCopies: (after - before) / STACK }) });
    await page.context().close();
  }
});

// the shell's own page, TestStudy's, a drawn image open in its 2D viewer
const onImage = async () => {
  const page = await w.device().opens("teststudy");
  await openFromDrive(page, image.tiff("slide.tif", { width: SIZE, height: SIZE, bps: 1, value: (_, x, y) => (x * 7 + y * 13) % 60 }));
  await until(page, () => window.shellForTests.page.get("image")?.W > 0 && !document.querySelector("#scroller").hidden);
  await started(page);
  return page;
};
if (wanted("marks")) {
  const page = await onImage(), shown = await look(page, ([count, size]) => window.thin.marksShown(window.study, { count, size }), [MARKS, SIZE]);
  say("a layer of marks: characters, elements, ms answered, checked, drawn", shown);
  await check(shown.marks === MARKS, `every mark the study sent is on the image: ${shown.marks}`);
  await frames(page);
  await again(async () => {
    for (const [way, whole] of WAYS) {
      const lineNow = () => look(page, (id) => document.querySelector(`#overlay [data-id="${id}"] line`).outerHTML, shown.id), was = await lineNow();
      const reading = look(page, ([way, whole]) => window.thin.marksDrag(window.study, way, whole), [way, whole]);
      await frames(page);
      const swung = () => drags(page, "#thin-handle", (t) => [60 * Math.sin(5 * t), 40 * Math.sin(8 * t)]);
      // a whole layer sent again puts back what did not change, which the page tests' own guard says
      await (whole ? expecting(/rebuilt the same/, async () => { await swung(); await reading; }, { maybe: true }) : swung());
      say(`a line's end dragged, ${way}${whole ? ", the whole layer sent" : ""}`, await reading);
      await check(await lineNow() !== was, `the study's line follows the drag (${way})`);
    }
  });
  await picture(page, "marks");
  await page.context().close();
}

// how many pixels of the window are the mask's colour, as the browser drew it
const maskSeen = async (page) => look(page, async (png) => {
  const drawn = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" })), g = new OffscreenCanvas(drawn.width, drawn.height).getContext("2d");
  g.drawImage(drawn, 0, 0);
  const { data } = g.getImageData(0, 0, drawn.width, drawn.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 80 && data[i + 2] > 150) n++;
  return n;
}, (await page.screenshot()).toString("base64"));
if (wanted("mask")) {
  const page = await onImage();
  say("outlines as a mask, and their pixels", await look(page, ([count, size]) => window.thin.maskShown(window.study, { count, size }), [OUTLINES, SIZE]));
  await frames(page);
  await check(await maskSeen(page) > 1000, "the mask is seen over the image");
  await again(async (k) => {
    for (const [i, [way, whole]] of WAYS.entries()) {
      const lit = await look(page, () => window.thin.litNow());
      const reading = look(page, ([way, whole]) => window.thin.maskDrag(window.study, way, whole), [way, whole]);
      await frames(page);
      await drags(page, "#scroller", (t) => [120 * t, 25 * Math.sin(9 * t)], [-60, -60 + 25 * i + 8 * k]);
      say(`the brush, ${way}${whole ? ", the whole image's mask sent" : ""}`, await reading);
      const now = await look(page, () => window.thin.litNow());
      await check(now > lit || k > 0, `the stroke's pixels are in the study's outline (${way}): ${lit}, then ${now}`);
    }
  });
  await picture(page, "mask");
  await page.context().close();
}

if (wanted("tubes")) {
  const page = await blank();
  for (const across of ACROSS) await again(async () => {
    const said = await look(page, (across) => window.thin.tubesSent(window.study, across), across);
    await check(said.glTF && said.nodes === said.segments, "the model comes as one binary glTF, a node for each stretch", said);
    say("a model as glTF: its size, ms to build and send, ms to move a point", said);
  });
}

// what the policy refuses, the browser says aloud
if (wanted("python")) await expecting(/Content.Security.Policy|refused|blocked|insecure|violat|TrustedScript/i, async () => {
  const page = await blank(), numpy = fs.readdirSync(PYODIDE).find((f) => f.startsWith("numpy-"));
  const said = await look(page, async ([worker, numpy]) => {
    const get = async (f, as = "arrayBuffer") => (await fetch(`/pyodide/${f}`))[as]();
    const files = { loader: await get("pyodide.mjs", "text"), asm: await get("pyodide.asm.mjs", "text"), wasm: await get("pyodide.asm.wasm"), stdlib: await get("python_stdlib.zip"),
      lock: await get("pyodide-lock.json", "text"), numpy: await get(numpy), site: `${location.origin}/thin-path` };
    return window.study.ask("python", { worker, files });
  }, [text("web-tests/perf/thin_path_python.js"), numpy]);
  say("Python with numpy in the frame's worker", said);
  await check(said.sum === 45, "numpy runs in a worker of the sandboxed frame, every file handed over as bytes", said);
  await check(Object.keys(said.tried ?? {}).length === 6 && Object.values(said.tried).every((v) => v === "refused"), "each way out Python tries is refused", said.tried);
}, { maybe: true });

await w.end();
