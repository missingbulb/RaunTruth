// When the browser draws, said by the driver rather than by a display: a frame is drawn only once no thread of the
// browser runs or waits to, so that all an input set off, each answer from a study's sandbox among it, is in before the
// next frame, on a loaded machine as on a free one. A count of layouts or style recalculations is then of the work,
// never of which frame an answer fell in (req/checks/render-cost).
// How it works: Chromium's begin-frame control (HeadlessExperimental.beginFrame, headless Chromium alone), and the
// browser's processes, listed over CDP (SystemInfo.getProcessInfo), read from /proc (Linux alone).
//   const browser = await launch(pw, { args: HELD_FRAMES });
//   holdFrames(browser);         before any context: each page opened after has its frames drawn whenever the browser
//                                is at rest
//   await settled(page);         what was set off has ended and been drawn; a no-op where no frames are held
import fs from "node:fs";

export const HELD_FRAMES = ["--enable-begin-frame-control", "--run-all-compositor-stages-before-draw", "--deterministic-mode"];

// how often the browser's threads are looked at, and how many looks running must find them all asleep
const LOOK_MS = 4, LOOKS = 3;
// the most frames one settle waits through: what still draws then never rests
const MOST = 600;

const held = new WeakMap();
export const settled = (page) => held.get(page)?.settled();

export function holdFrames(browser) {
  const open = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await open(o);
    ctx.on("page", (page) => held.set(page, beats(browser, page)));
    return ctx;
  };
}

function beats(browser, page) {
  const sessions = Promise.all([browser.newBrowserCDPSession(), page.context().newCDPSession(page)]);
  const nextLook = () => new Promise((ok) => setTimeout(ok, LOOK_MS)); // waits on purpose (no event): the gap between two looks at the threads
  let system, cdp, processes = [], listed = 0;
  const running = () => processes.some((id) => {
    let tasks;
    try { tasks = fs.readdirSync(`/proc/${id}/task`); } catch { return false; }
    return tasks.some((t) => {
      // the state follows the name, which is in brackets and may hold any character
      try { const s = fs.readFileSync(`/proc/${id}/task/${t}/stat`, "utf8"); return "RD".includes(s[s.lastIndexOf(")") + 2]); } catch { return false; }
    });
  });
  async function rest() {
    for (let quiet = 0; quiet < LOOKS;) {
      if (Date.now() - listed > 500) {
        listed = Date.now();
        processes = (await system.send("SystemInfo.getProcessInfo")).processInfo.map((p) => p.id);
      }
      await nextLook();
      quiet = running() ? 0 : quiet + 1;
    }
  }
  // what waits for a frame that found nothing left to draw
  let waiting = [];
  (async () => {
    [system, cdp] = await sessions;
    while (!page.isClosed()) {
      await rest();
      const asked = waiting.length;
      const { hasDamage } = await cdp.send("HeadlessExperimental.beginFrame");
      for (const w of waiting.slice(0, asked)) if (!hasDamage || ++w.frames > MOST) { w.ok(); waiting.splice(waiting.indexOf(w), 1); }
    }
  })().catch((e) => {
    // closing the page or the browser ends it
    if (!page.isClosed() && browser.isConnected()) { console.error(`the held frames stopped: ${e.message}`); process.exit(1); }
  });
  return { settled: () => new Promise((ok) => { waiting.push({ ok, frames: 0 }); }) };
}
