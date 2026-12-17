// The real world's clock, as the page's motions read it: in Chromium, every CSS transition and animation, view
// transition and scripted animation of a test's page plays PACE times faster than a person's, so no test waits out
// a motion the page plays (req/checks/test-waits). Each still starts, runs and ends, its events as ever; what a test
// checks of a motion is that, never how it looks on the way (page_motions.mjs). Firefox and WebKit play them at a
// person's pace: their drivers offer no such lever.
import { ENGINE } from "../engine.mjs";

export const PACE = 20;

export function fakeMotionPace(ctx) {
  if (ENGINE !== "chromium") return;
  const paced = new WeakSet();
  const pace = async (page) => {
    if (paced.has(page)) return;
    paced.add(page);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Animation.enable");
    await cdp.send("Animation.setPlaybackRate", { playbackRate: PACE });
  };
  const open = ctx.newPage.bind(ctx);
  ctx.newPage = async () => { const page = await open(); await pace(page); return page; };
  // a kept context's own first page, and a page the page itself opens
  for (const page of ctx.pages()) pace(page).catch(() => {});
  ctx.on("page", (page) => { pace(page).catch(() => {}); });
}
