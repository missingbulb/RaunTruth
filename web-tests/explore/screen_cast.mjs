// The page's screen as a session tells its frames, by the DevTools calls it makes for them. Chromium casts each as it is
// drawn. The other engines give no DevTools session: there a cast is the screen as it stands when it starts and when it
// stops, so a step still shows how it began and how it ended.
//   const cdp = await screenCast(page);
import { ENGINE } from "../engine.mjs";

export async function screenCast(page) {
  if (ENGINE === "chromium") return page.context().newCDPSession(page);
  let hear = null;
  const screen = async () => (await page.screenshot({ type: "jpeg", quality: 70 })).toString("base64");
  const calls = {
    "Page.captureScreenshot": async () => ({ data: await screen() }),
    "Page.startScreencast": async () => { hear?.({ data: await screen(), metadata: { timestamp: Date.now() / 1000 } }); },
    "Page.stopScreencast": async () => { hear?.({ data: await screen(), metadata: { timestamp: Date.now() / 1000 } }); },
    "Page.screencastFrameAck": async () => {},
  };
  return { on(event, f) { if (event === "Page.screencastFrame") hear = f; }, off() { hear = null; }, send: (method) => calls[method]() };
}
