// When the browser draws, said by the driver rather than by a display: a frame is drawn only once no thread of the
// browser runs or waits to, so that all an input set off, each answer from a study's sandbox among it, is in before the
// next frame, on a loaded machine as on a free one. A count of layouts or style recalculations is then of the work,
// never of which frame an answer fell in (req/checks/render-cost).
// How it works: Chromium's begin-frame control (HeadlessExperimental.beginFrame, headless Chromium alone), and the
// browser's processes, listed over CDP (SystemInfo.getProcessInfo), read from /proc (Linux alone).
//   const browser = await launch(pw, { args: HELD_FRAMES });
//   holdFrames(browser);         before any context: each page opened after has its frames drawn whenever the browser
//                                is at rest
//                                is at rest, and each of its mouse's and keyboard's actions, and its click, ends settled
//   await settled(page);         what was set off has ended and been drawn; a no-op where no frames are held
import fs from "node:fs";

export const HELD_FRAMES = ["--enable-begin-frame-control", "--run-all-compositor-stages-before-draw", "--deterministic-mode"];

// how often the browser's threads are looked at, and how many looks running must find them all asleep,
// none having run since the look before: work handed from one thread to another is missed by a look at them one by one
const LOOK_MS = 4, LOOKS = 3;
// how long a rest may look for that; past it, on a machine with more to do than it can, all asleep is enough
const STRICT_MS = 500;
// how many frames running must draw nothing before a settle ends: an answer may ask for its draw a frame or two on, each
// frame between drawing nothing
const STILL = 4;
// the most frames one settle waits through: what still draws then never rests
const MOST = 600;

const held = new WeakMap();
export const settled = (page) => held.get(page)?.settled();

// each action ends with what it set off drawn, so the next never falls between the frames of the one before
const ACTS = { page: ["click"], mouse: ["move", "down", "up", "click", "wheel"], keyboard: ["down", "up", "press"] };
function ending(page) {
  for (const [on, names] of Object.entries(ACTS)) {
    const target = on === "page" ? page : page[on];
    for (const name of names) {
      const act = target[name].bind(target);
      target[name] = async (...a) => { const r = await act(...a); await settled(page); return r; };
    }
  }
}

export function holdFrames(browser) {
  const open = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await open(o);
    ctx.on("page", (page) => { held.set(page, beats(browser, page)); ending(page); });
    return ctx;
  };
}

function beats(browser, page) {
  const sessions = Promise.all([browser.newBrowserCDPSession(), page.context().newCDPSession(page)]);
  const nextLook = () => new Promise((ok) => setTimeout(ok, LOOK_MS)); // waits on purpose (no event): the gap between two looks at the threads
  let system, cdp, processes = [], listed = 0;
  // how long the browser's threads have run so far, null while one runs or waits to
  const ran = (strict) => {
    let sum = 0n;
    for (const id of processes) {
      let tasks;
      try { tasks = fs.readdirSync(`/proc/${id}/task`); } catch { continue; }
      for (const t of tasks) {
        try {
          // the state follows the name, which is in brackets and may hold any character
          const s = fs.readFileSync(`/proc/${id}/task/${t}/stat`, "utf8");
          if ("RD".includes(s[s.lastIndexOf(")") + 2])) return null;
          if (strict) sum += BigInt(fs.readFileSync(`/proc/${id}/task/${t}/schedstat`, "utf8").split(" ")[0]);
        } catch { /* a thread that ended between the two reads */ }
      }
    }
    return sum;
  };
  async function rest() {
    const from = Date.now();
    for (let quiet = 0, last = null; quiet < LOOKS;) {
      if (Date.now() - listed > 500) {
        listed = Date.now();
        processes = (await system.send("SystemInfo.getProcessInfo")).processInfo.map((p) => p.id);
      }
      await nextLook();
      const strict = Date.now() - from < STRICT_MS, now = ran(strict);
      quiet = now === null ? 0 : !strict || now === last ? quiet + 1 : 1;
      last = now;
    }
  }
  // what waits for frames that find nothing left to draw
  let waiting = [];
  (async () => {
    [system, cdp] = await sessions;
    while (!page.isClosed()) {
      await rest();
      const asked = waiting.length;
      const { hasDamage } = await cdp.send("HeadlessExperimental.beginFrame");
      for (const w of waiting.slice(0, asked)) {
        w.still = hasDamage ? 0 : w.still + 1;
        if (w.still < STILL && ++w.frames <= MOST) continue;
        w.ok(); waiting.splice(waiting.indexOf(w), 1);
      }
    }
  })().catch((e) => {
    // closing the page or the browser ends it
    if (!page.isClosed() && browser.isConnected()) { console.error(`the held frames stopped: ${e.message}`); process.exit(1); }
  });
  return { settled: () => new Promise((ok) => { waiting.push({ ok, frames: 0, still: 0 }); }) };
}
